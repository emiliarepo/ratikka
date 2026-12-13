import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createTraffic,overlaps} from '../../web/traffic/index.js'
import {Route,ground,paths,out,cityHash} from './city.mjs'

const rc=readFileSync(out+'traffic.rc')
const data=JSON.parse(gunzipSync(rc))
assert.equal(data.city,cityHash,'Rebuild against the active city')
const graph=JSON.parse(readFileSync(out+'graph.json'))
assert.equal(data.osm,graph.osm)
console.log('bytes',rc.length,'OSM',data.osm,'city',cityHash)
const key=e=>[e.w,e.a,e.b].join('/')
for(const [kind,edges] of Object.entries(data.modes)){
  const input=graph.modes[kind],lookup=new Map(input.map(e=>[key(e),e]))
  let links=0
  for(const e of edges){
    const src=lookup.get(key(e))
    assert.ok(src&&e.next.length)
    for(const [j,p] of e.next){
      assert.ok(src.next.some(i=>key(input[i])===key(edges[j])))
      assert.equal(e.b,edges[j].a)
      assert.deepEqual(p[0],e.p.at(-1))
      assert.deepEqual(p.at(-1),edges[j].p[0])
      links++
    }
  }
  console.log(kind,edges.length,'sections',links,'connections')
}
const flat={surface:()=>({y:0})},focus={x:100,y:0,z:0}
// A crossing on the long straight of a closed test circuit.
const test={version:1,modes:{car:[{w:1,v:9,p:[[0,0,0],[400,0,0]],
  next:[[0,[[400,0,0],[405,0,5],[405,0,80],[0,0,80],[-5,0,5],[0,0,0]]]]}]}}
const sim=createTraffic(test,flat,{})
const lead=sim.update({dt:0,focus}).find(a=>a.x<140)
assert.ok(lead)
assert.equal(lead.yaw,-Math.PI/2)
assert.equal(lead.kind,'car')
assert.equal(lead.type,'car')
assert.deepEqual(sim.update({dt:0,focus:{x:9999,z:-9999}}),[])
assert.deepEqual(sim.update({dt:0,focus,limit:0}),[])
assert.ok(sim.update({dt:0,clock:86400,focus}).some(p=>p.id===lead.id&&p.x===lead.x))
const blocked=createTraffic(test,{surface:()=>({y:0,blocked:true})},{})
assert.deepEqual(blocked.update({dt:.1,focus}),[])
const raised=createTraffic(test,{surface:()=>({y:.18})},{})
assert.equal(raised.update({dt:0,focus})[0].y,.18)
assert.throws(()=>sim.update({dt:-1,focus}),RangeError)
const tram={x:lead.x+30,y:0,z:0,tx:0,tz:1,speed:0}
const run=trams=>sim.update({dt:10,focus,trams}).find(a=>a.id===lead.id)
const stopped=run([tram])
assert.ok(stopped.x>lead.x&&stopped.x<tram.x-4&&stopped.speed===0)
assert.ok(run([]).x>tram.x)
const footprint=a=>({...a,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),
  h:{bus:5.93,car:2.36,cycle:.95}[a.kind],w:{bus:1.26,car:.93,cycle:.34}[a.kind]})
// A queue starts moving just as another tram approaches a double track.
// Wait outside the swept area, then clear both tracks with the same actor.
for(const kind of ['car','cycle']){
  const circuit={version:1,modes:{[kind]:test.modes.car}}
  const track=x=>({points:[[x,0,-10],[x,0,0],[x,0,10]]})
  const first=createTraffic(circuit,flat,{a:track(100)}).update({dt:0,focus})[0]
  const x=first.x+30
  const queue=createTraffic(circuit,flat,{a:track(x),b:track(x+5)})
  const advance=(dt,z,speed)=>queue.update({dt,focus:{x,z:0},trams:[{...tram,x,z,speed}]}).find(a=>a.id===first.id)
  assert.equal(advance(10,0,0).speed,0)
  for(let i=0;i<80;i++){
    const p=advance(.1,-76+i*1.2,12)
    assert.ok(p.x+footprint(p).h<x-1.75,kind+' entered without room to clear')
  }
  assert.ok(advance(8,120,12).x>x+10)
}
for(const name of ['12-0','12-1']){
  const route=new Route(name,paths.routes[name],paths.bridges)
  const opts={focus:route.pose(300),limit:100}
  const create=()=>createTraffic(data,ground,paths.routes)
  const a=create(),b=create()
  for(let i=0;i<60;i++)a.update({...opts,dt:1/60})
  for(let i=0;i<10;i++)b.update({...opts,dt:.1})
  assert.deepEqual(a.update({...opts,dt:0}),b.update({...opts,dt:0}))
  for(const fps of [10,15,60])checkJourney(name,route,create,fps)
}
function checkJourney(name,route,create,fps){
  const sim=create(),seen=new Set(),times=[]
  let prev=new Map(),vehicles=0,railHits=0,contacts=0,moving=0
  const speed=12,dt=1/fps
  for(let i=0;i<=route.length/speed*fps;i++){
    const focus=route.pose(i*dt*speed),tram={...focus,speed,h:17,w:1.35}
    const start=performance.now()
    const rows=sim.update({dt,focus,trams:[tram],clock:i*dt,limit:64})
    times.push(performance.now()-start)
    const boxes=[]
    for(const p of rows){
      const last=prev.get(p.id),box=footprint(p)
      if(last)assert.ok(Math.hypot(p.x-last.x,p.z-last.z)<=12*dt+.001,'position discontinuity')
      assert.ok(Number.isFinite(p.yaw)&&Number.isFinite(p.y))
      if(overlaps(box,tram))railHits++
      for(const q of boxes)if(overlaps(q,box))contacts++
      boxes.push(box)
      seen.add(p.id)
      vehicles++
      if(p.speed>.1)moving++
    }
    const current=new Map(rows.map(p=>[p.id,p]))
    for(const p of prev.values()){
      if(p.d<85**2)assert(current.has(p.id),'lost nearby '+p.kind+' '+p.id+' on '+name+' at '+i)
    }
    prev=current
  }
  times.sort((a,b)=>a-b)
  console.log(name,{fps,seen:seen.size,vehicles,moving,railHits,contacts,
    meanMs:times.reduce((a,b)=>a+b)/times.length,p95Ms:times[Math.floor(times.length*.95)]})
  assert.ok(seen.size>50)
  assert.equal(contacts,0,'NPC footprint overlap')
  assert.equal(railHits,0,'tram footprint overlap')
}
