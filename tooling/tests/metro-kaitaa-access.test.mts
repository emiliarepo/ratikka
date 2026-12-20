import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Raycaster,Vector3} from 'three'
import {StreetPortals} from '../web/metro/access/street-portal.js'
import {advanceWalkSupport,stationStep} from '../web/metro/access/walk-surface.js'
import {kaitaaAccess,kaitaaRoom} from '../web/metro/kaitaa/access.js'
import {cars,hall,platform} from '../web/metro/kaitaa/plan.js'
import {Batch,stationFrame,type Point,type Station} from '../web/metro/stations/frame.js'
import {pesInterior} from '../web/metro/stations/finnoo-kaitaa.js'
import {signs} from '../web/metro/stations/finishes.js'

// Packed Kivenlahti service-week fixture, northeast edge at indices 1 and 2.
const station:Station={id:'2000108',fi:'Kaitaa',sv:'Kaitans',entrances:[],platform:[
  [-14215.1875,-14.7,2270.9795],[-14151.8951,-14.7,2206.9946],
  [-14162.704,-14.7,2196.3905],[-14225.9411,-14.7,2260.43]]}

for(const hz of [15,60])test('Kaitaa A and both boarding sides at '+hz+' Hz',()=>{
  const room=kaitaaAccess(station,'light'),{world,walk:{contact}}=room
  const scene=new Group(),frame=stationFrame(station)
  const solid=new Batch(frame.world),tiles=new Batch(frame.world),dots=new Batch(frame.world)
  const art=new Batch(frame.world)
  pesInterior('kaitaa',{frame,solid,tiles,dots,boards:signs(station,[station]),block(){},bench(){}},
    0xcccccc,art,room.opening)
  const releases=[solid,tiles,dots,art].map(b=>b.finish(scene))
  scene.add(room.group)
  room.update(0)
  scene.updateMatrixWorld(true)
  const ray=new Raycaster()
  const door=room.portal('kaitaa-test')
  const streets=new StreetPortals([door],new Set([station.id]),new Set([door.surfaceKey]))
  const [x,y,z]=door.streetStart!
  assert.equal(y,10.233)
  assert.equal(door.threshold.point[1],10.433)
  assert.equal(platform,station.platform[1][1])
  assert.ok(Math.hypot(x+14132.846,z-2162.292)<.01)
  assert.ok(Math.abs(streets.surface(x,z,y)!.y-y)<1e-6)
  assert.equal(streets.surface(x,z,platform),undefined)
  const [a,,b]=door.threshold.point
  assert.ok(Math.hypot(a+14137.661,b-2164.509)<.01)
  assert.equal(door.contact,contact)
  let inside=false
  const p={x,y,z,bearing:0,pitch:0},at=():Point=>[p.x,p.y,p.z]
  let ticks=0
  function clear(){
    for(const [a,b,c] of [[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]){
      ray.set(new Vector3(p.x,p.y+(b?.16:1.32),p.z),new Vector3(a,b,c))
      ray.far=b?1.88:.26
      const hit=ray.intersectObject(scene,true)[0]
      assert.ok(!hit,JSON.stringify({p,a,b,c,hit:hit?.point}))
    }
  }
  function move(x:number,z:number){
    const from=at()
    const street=inside?undefined:streets.pavement(from,x,z)
    const q=inside?stationStep(contact,p,x,z):typeof street==='number'?[x,street,z]:undefined
    assert.ok(q,JSON.stringify({p,x,z}))
    ;[p.x,p.y,p.z]=q
    const hit=streets.crossing(from,p,!inside,station.id)
    if(hit){
      assert.equal(hit,door)
      inside=!inside
    }
    if(++ticks%Math.ceil(hz/4)===0){
      clear()
      if(!inside||hit){
        ray.set(new Vector3(p.x,p.y+1.6,p.z),new Vector3(0,-1,0))
        ray.far=1.62
        const ground=ray.intersectObject(scene,true)[0]
        assert.ok(ground&&Math.abs(ground.distance-1.6)<.02)
      }
    }
  }
  function walk(u:number,v:number){walkTo(world(u,0,v))}
  function walkTo([x,,z]:Point){
    const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.65)
    for(let i=n;i>0;i--)move(p.x+(x-p.x)/i,p.z+(z-p.z)/i)
    clear()
  }
  function ride(up:boolean){
    const v=up?1.75:-.05
    walk(up?-19.6:27,v)
    walk(up?-19.19:26.49,v)
    let steepest=0
    for(let i=0;i<90*hz;i++){
      const drift=advanceWalkSupport(contact,p,1/hz)
      if(!drift)break
      assert.ok(room.walk.contains(at()))
      assert.equal(drift.x>0,up)
      const y=p.y
      move(p.x+drift.x/hz,p.z+drift.z/hz)
      steepest=Math.max(steepest,Math.atan2(Math.abs(p.y-y)*hz,Math.hypot(drift.x,drift.z))*180/Math.PI)
    }
    assert.ok(Math.abs(steepest-30)<.1,`Kaitaa incline ${steepest}°`)
    assert.equal(p.y,up?hall:platform)
    walk(up?30:-20,v)
  }
  function island(){
    walk(-5.41,-5.36)
    walk(-5.26,4.97)
  }
  function lift(up:boolean,v:number){
    walk(up?9.35:12.85,v)
    function wait(){
      for(let i=0;i<14*hz;i++){
        advanceWalkSupport(contact,p,1/hz)
        if(i%hz===0)clear()
      }
    }
    if(contact.interaction!(at(),true)?.handled)wait()
    walk(11.1,v)
    assert.equal(contact.interaction!(at(),true)?.handled,true)
    wait()
    assert.equal(p.y,up?hall:platform)
    walk(up?14:-5.33,v)
  }
  for(const v of cars){
    const [x,,z]=world(12.2,hall,v)
    assert.equal(stationStep(contact,{...p,x:world(12.3,hall,v)[0],z:world(12.3,hall,v)[2]},x,z),undefined,
      'a car waiting at M leaves its upper landing shut')
  }
  for(const l of [-2,2]){
    const [a,,b]=room.streetPoint(.04,l)
    assert.equal(streets.pavement(room.streetPoint(.14,l),a,b),false)
    assert.equal(contact.floor(room.streetPoint(-.14,l),a,b),undefined)
  }
  walkTo(room.streetPoint(-.6))
  assert.ok(inside)
  walk(35,-12)
  walk(31.94,-5.25)
  walk(30,-.05)
  ride(false)
  walk(-20,-5.36)
  island()
  walk(-20,4.97)
  walk(-20,1.75)
  ride(true)
  walk(31.94,-5.25)
  for(const v of cars){
    walk(19,-3.85)
    walk(14,v)
    lift(false,v)
    island()
    walk(-5.33,v)
    lift(true,v)
    walk(19,-3.85)
    walk(31.94,-5.25)
  }
  walk(35,-12)
  walkTo(room.streetPoint(-.6))
  assert.ok(inside)
  walkTo(door.streetStart!)
  assert.equal(inside,false)
  assert.ok(Math.abs(p.y-y)<1e-6)
  const blocked=(u:number,y:number,v:number)=>{
    const [x,,z]=world(u,y,v)
    assert.equal(contact.floor(world(u-.1,y,v),x,z),undefined)
  }
  assert.ok(room.walk.contains(world(-15,platform,.85)))
  blocked(-15,platform,.85)
  blocked(-.1,platform,.85)
  for(const v of [-1.5,0,1.75,3]){
    const [x,,z]=world(-9,platform,v)
    assert.equal(contact.floor(world(-9,platform,v-.1),x,z),platform)
    ray.set(new Vector3(x,platform+.16,z),new Vector3(0,1,0))
    ray.far=1.88
    assert.equal(ray.intersectObject(scene,true).length,0)
  }
  blocked(5,hall,-3)
  blocked(29,hall,.85)
  blocked(36,hall,-9)
  blocked(14,platform,-3)
  blocked(14,platform,.85)
  const end=frame.world([1,1.5,0])
  ray.set(new Vector3(...end),new Vector3(...frame.world([0,1.5,0])).sub(new Vector3(...end)).normalize())
  ray.far=1.1
  assert.ok(ray.intersectObject(scene,true).length,'southwest remains closed')
  assert.deepEqual(station.entrances,[])
  room.dispose()
  for(const release of releases)release()
})

test('Kaitaa loopback closes the outer A doors without registering a street crossing',()=>{
  const room=kaitaaRoom([station],'light')
  const reference=kaitaaAccess(station,'light')
  const {contact}=room.walk
  for(const lateral of [-1,0,1]){
    const from=reference.streetPoint(-.4,lateral)
    const [x,,z]=reference.streetPoint(-.2,lateral)
    assert.ok(room.walk.contains(from))
    assert.match(contact.interaction!(from)?.hint??'',/Street closed/)
    assert.equal(contact.floor(from,x,z),undefined)
    assert.equal(reference.walk.contact.floor(from,x,z),hall)
  }
  assert.equal(room.crossing(),undefined)
  assert.equal(room.streetSight(),false)
  const [x,,z]=station.platform[1]
  room.update({x,z},0)
  assert.ok(room.group.visible)
  room.update({x:x+500,z},1)
  assert.ok(!room.group.visible)
  room.dispose()
  reference.dispose()
})
