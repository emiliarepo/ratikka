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
// The northbound bus and southbound car must actually pass each other on
// the Koirasaaret bend. Track both identities through the whole encounter.
if(paths.routes['11-1']){
  const traffic=createTraffic(data,ground,paths.routes),focus={x:3844,z:789}
  let pair,cleared=false
  for(let i=0;i<400&&!cleared;i++){
    const rows=traffic.update({dt:.1,focus,limit:Infinity})
    if(!pair){
      const bus=rows.find(a=>a.kind==='bus'&&a.d<20**2&&a.z>796&&footprint(a).tz<0)
      const car=rows.find(a=>a.kind==='car'&&a.d<20**2&&a.z<786&&footprint(a).tz>0)
      if(!bus||!car)continue
      pair=[bus.id,car.id]
    }
    const [bus,car]=pair.map(id=>rows.find(a=>a.id===id))
    assert.ok(bus&&car,'lost an actor on the Koirasaaret bend')
    assert.ok(!overlaps(footprint(bus),footprint(car),.2),'Koirasaaret passing clearance')
    cleared=bus.z<778&&car.z>801
  }
  assert.ok(cleared,'opposing traffic did not clear the Koirasaaret bend')
}

// Compare a moving observation to the fleet actually available along this
// route. A frozen scan also catches a sparse seed even on a busy journey.
function corridorCount(route,sim){
  const ids=new Set()
  for(let s=0;s<route.length;s+=200){
    for(const a of sim.update({dt:0,focus:route.pose(s),limit:Infinity}))ids.add(a.id)
  }
  return ids.size
}
for(const name of Object.keys(paths.routes)){
  const route=new Route(name,paths.routes[name],paths.bridges)
  const opts={focus:route.pose(300),limit:100}
  const create=()=>createTraffic(data,ground,paths.routes)
  const a=create(),b=create()
  for(let i=0;i<60;i++)a.update({...opts,dt:1/60})
  for(let i=0;i<10;i++)b.update({...opts,dt:.1})
  assert.deepEqual(a.update({...opts,dt:0}),b.update({...opts,dt:0}))
  const seeded=corridorCount(route,create())
  assert.ok(seeded>50,name+' sparse initial fleet: '+seeded)
  for(const fps of [10,15,60])checkJourney(name,route,create,fps,seeded)
}
function checkJourney(name,route,create,fps,seeded){
  const sim=create(),seen=new Set(),times=[]
  const thirds=new Set()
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
      thirds.add(Math.min(2,Math.floor(3*i*dt*speed/route.length)))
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
  console.log(name,{fps,seeded,seen:seen.size,vehicles,moving,railHits,contacts,
    meanMs:times.reduce((a,b)=>a+b)/times.length,p95Ms:times[Math.floor(times.length*.95)]})
  assert.ok(seen.size*2>=seeded,name+' saw fewer than half the initial corridor count')
  assert.equal(thirds.size,3,name+' missing traffic in part of the journey')
  assert.equal(contacts,0,'NPC footprint overlap')
  assert.equal(railHits,0,'tram footprint overlap')
}
