import assert from 'node:assert/strict'
import {load,unpack} from './city.mjs'
import {createWalkers} from '../../../web/life/walkers/index.js'
import {cellKey} from '../../../web/town/ground/spatial.js'

type Walker=ReturnType<ReturnType<typeof createWalkers>['update']>[number]
type CameraFocus=Parameters<ReturnType<typeof createWalkers>['update']>[0]['focus']
// This moving-camera fixture deliberately varies only the horizontal focus.
const planarFocus=(x: number,z: number)=>({x,z} as CameraFocus)

const {ground,paths,routes,hash}=load(process.argv[2]||'web/city')
const bundle=unpack(process.argv[3]||'.local/walkers/walkers.rc')
assert.equal(bundle.city,hash)
const make=()=>createWalkers(bundle,ground,routes,paths)
const sim=make()
let across=0,min=Infinity,max=0,crossings=0
for(const {points} of bundle.loops){
  assert.equal(new Set(points.map(p=>p[2])).size,points.length)
  let length=0
  for(let i=0;i<points.length;i++){
    const [x,z,id,way,cross]=points[i],b=points[(i+1)%points.length]
    assert(id&&way)
    length+=Math.hypot(x-b[0],z-b[1])
    crossings+=cross
  }
  if(new Set(points.map(([x,z])=>cellKey(x,z))).size>1)across++
  min=Math.min(min,length);max=Math.max(max,length)
}
assert(min>=185&&max<=1050&&across&&crossings)
console.log({loops:bundle.loops.length,min,max,across,crossings})
const now=30600
const waiting=(a: Walker)=>!a.aboard&&a.id>=510000&&a.id<520000
const times: number[]=[]
for(const key of ['12-0','12-1']){
  const route=routes[key]
  for(const fps of [12,60]){
    const d=paths.platforms.find(p=>p.track===key&&p.name===(key==='12-0'?'Kaisaniemenkatu':'Kaisaniemenpuisto'))
    assert(d)
    const focus=route.pose(d.s)
    const train={key,s:d.s,speed:0,doorSide:d.side,doors:0}
    const opts={clock:now,focus,trams:[train],limit:56}
    sim.update({...opts,clock:now-50})
    const start=sim.update(opts)
    const fresh=make()
    assert.deepEqual(start,fresh.update(opts))
    fresh.dispose()
    let last=new Map<number,Walker>(),biggest=0,steps=0,boarded=0
    for(let i=1;i<=fps*16;i++){
      train.doors=i>fps*2?1:0
      const t=performance.now()
      const people=sim.update({...opts,clock:now+i/fps})
      times.push(performance.now()-t)
      assert(people.length<=56)
      const map=new Map<number,Walker>()
      for(const p of people){
        assert(Number.isFinite(p.x+p.y+p.z+p.yaw+p.speed))
        assert(!map.has(p.id))
        for(const q of map.values())assert(Math.hypot(q.x-p.x,q.z-p.z,q.y-p.y)>=.7199)
        const surface=ground.surface(p.x,p.z,p.y)
        if(p.aboard){
          const q=route.nearest(p.x,p.z,d.s-20,d.s+20)
          assert(q.distance<1.55&&Math.abs(route.pose(q.s).y+.36-p.y)<.15)
        }else assert(!surface.blocked&&Math.abs(surface.y-p.y)<.01)
        const prev=last.get(p.id)
        if(prev){biggest=Math.max(biggest,Math.hypot(p.x-prev.x,p.z-prev.z));steps++}
        map.set(p.id,p)
      }
      last=map
      boarded=start.filter(waiting).length-people.filter(waiting).length
    }
    assert(boarded>=2)
    assert([...last.values()].filter(p=>p.aboard).length>=2)
    assert(biggest<1.8/fps)
    console.log({key,fps,steps,biggest,boarded})
    sim.update({...opts,clock:now+3600})
    train.doors=0
    assert.deepEqual(sim.update(opts),start)
    assert.equal(sim.update({...opts,limit:0}).length,0)
    const walker=start.find(waiting)
    assert(walker)
    assert(sim.update({...opts,walker}).every(a=>Math.hypot(a.x-walker.x,a.z-walker.z)>=.77))
  }
}
times.sort((a,b)=>a-b)
console.log('update ms',times[Math.floor(times.length*.5)],times[Math.floor(times.length*.95)])
sim.dispose()

// Follow one real multi-tile circuit for three minutes with a moving camera.
// Keep the full set of actors on that circuit, excluding other routes to
// isolate continuity from the draw limit.
const circuit=bundle.loops.find(l=>l.hot&&new Set(l.points.map(([x,z])=>cellKey(x,z))).size>=3)
assert(circuit)
const walk=createWalkers({...bundle,loops:[circuit]},ground,routes,{platforms:[]})
const [x,z]=circuit.points[0]
let person=walk.update({clock:now,focus:planarFocus(x,z)})[0]
assert(person)
let travelled=0,transitions=0,culled=0,gap=0
for(let i=1;i<=180*12;i++){
  const focus=planarFocus(person.x+4,person.z+4)
  const p=walk.update({clock:now+i/12,focus}).find(a=>a.id===person.id)
  if(!p){culled++;gap++;continue}
  const step=Math.hypot(person.x-p.x,person.z-p.z)
  assert(step<1.8*(gap+1)/12)
  gap=0
  travelled+=step
  if(cellKey(person.x,person.z)!==cellKey(p.x,p.z))transitions++
  person=p
}
console.log({travelled,transitions,culled})
assert(travelled>175&&transitions&&culled<108)
walk.dispose()

// A curbside car sweeps across a real walker's heading. The actor yields
// before the body reaches the intersection and resumes on the same path.
const traffic=make()
const focus=routes['12-0'].pose(paths.platforms[0].s)
const opts={clock:now,focus,limit:56}
const start=traffic.update(opts)
const actor=start.find(a=>!waiting(a)&&a.pose==='walk')
assert(actor)
const u=-Math.sin(actor.yaw),v=-Math.cos(actor.yaw)
const car={x:actor.x+2*u-8*v,z:actor.z+2*v+8*u,y:actor.y,
  yaw:Math.atan2(-v,u),speed:5,kind:'car'}
const wait=traffic.update({...opts,clock:now+.05,cars:[car]}).find(a=>a.id===actor.id)
assert.equal(wait?.speed,0)
const resume=traffic.update({...opts,clock:now+.1}).find(a=>a.id===actor.id)
assert(resume&&resume.speed>0)
traffic.dispose()
