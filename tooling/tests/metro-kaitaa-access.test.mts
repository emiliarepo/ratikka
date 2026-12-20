import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Raycaster,Vector3} from 'three'
import {advanceWalkSupport,stationStep} from '../web/metro/access/walk-surface.js'
import {kaitaaAccess} from '../web/metro/kaitaa/access.js'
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
  const [x,y,z]=world(39.6,hall,-12)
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
    const q=stationStep(contact,p,x,z)
    assert.ok(q,JSON.stringify({p,x,z}))
    ;[p.x,p.y,p.z]=q
    if(++ticks%Math.ceil(hz/4)===0)clear()
  }
  function walk(u:number,v:number){
    const [x,,z]=world(u,0,v)
    const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.65)
    for(let i=n;i>0;i--)move(p.x+(x-p.x)/i,p.z+(z-p.z)/i)
    clear()
  }
  function ride(up:boolean){
    const v=up?1.75:-.05
    walk(up?-.4:27,v)
    walk(up?.01:26.49,v)
    for(let i=0;i<80*hz;i++){
      const drift=advanceWalkSupport(contact,p,1/hz)
      if(!drift)break
      assert.equal(drift.x>0,up)
      move(p.x+drift.x/hz,p.z+drift.z/hz)
    }
    assert.equal(p.y,up?hall:platform)
    walk(up?30:-5.33,v)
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
  walk(35,-12)
  walk(31.94,-5.25)
  walk(30,-.05)
  ride(false)
  island()
  walk(-5.33,1.75)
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
  walk(39.6,-12)
  assert.equal(p.y,hall)
  const blocked=(u:number,y:number,v:number)=>{
    const [x,,z]=world(u,y,v)
    assert.equal(contact.floor(world(u-.1,y,v),x,z),undefined)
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
