import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Raycaster,Vector3} from 'three'
import {advanceWalkSupport,stationStep} from '../web/metro/access/walk-surface.js'
import {escalatorHeight} from '../web/metro/escalator/index.js'
import {kivenlahtiAccess} from '../web/metro/kivenlahti/access.js'
import {back,banks,cars,front,hall,middle,platform} from '../web/metro/kivenlahti/plan.js'
import {alaHall} from '../web/metro/stations/ala.js'
import {signs} from '../web/metro/stations/finishes.js'
import {Batch,stationFrame,type Point,type Station} from '../web/metro/stations/frame.js'

const station:Station={id:'2000111',fi:'Kivenlahti',sv:'Stensvik',entrances:[],platform:[
  [-17240.9603,-24,1538.8287],[-17160.5792,-24,1579.3117],
  [-17153.0047,-24,1564.8229],[-17233.2615,-24,1524.094]]}

test('inclination including comb transitions',()=>{
  for(const {run,rise} of banks){
    const y=(s:number)=>escalatorHeight(s,run,rise)
    const angle=Math.atan(y(run/2+1)-y(run/2))*180/Math.PI
    assert.ok(angle>=29&&angle<=35)
    assert.equal(y(0),0)
    assert.equal(y(run),rise)
  }
})

for(const hz of [15,60])test('Kivenlahti A to both island sides and back at '+hz+' Hz',()=>{
  const high=hz===60,room=kivenlahtiAccess(station,high?'high':'light')
  const {world,walk:{contact}}=room
  const scene=new Group(),frame=stationFrame(station)
  const solid=new Batch(frame.world,undefined,{floor:0}),tiles=new Batch(frame.world),dots=new Batch(frame.world)
  const boards=signs(station,[station])
  alaHall('kivenlahti',{frame,solid,tiles,dots,high,boards,block(){},bench(){}},0xcccccc,room.opening)
  const releases=[solid,tiles,dots].map(batch=>batch.finish(scene))
  scene.updateMatrixWorld(true)
  // Check the screen itself before adding the divider, lifts and stair rails.
  function screen(end:number,v:number,h=1.32){
    const x=end>0?frame.length:0
    const origin=new Vector3(...frame.world([x-end*.5,h,v]))
    const dir=new Vector3(...frame.world([x,h,v])).sub(origin).normalize()
    return new Raycaster(origin,dir,0,.7).intersectObjects(scene.children)[0]
  }
  assert.ok(screen(-1,0))
  assert.ok(screen(1,-8))
  assert.ok(screen(1,6.3))
  assert.ok(screen(1,0,4.2))
  for(const v of [-7.8,-6.8,-5,-3.2,.4,4.6,6.1]){
    assert.ok(!screen(1,v))
    assert.ok(!screen(1,v,4.18))
  }
  for(const v of [-1.65,6.5]){
    const [x,,z]=world(-.05,platform,v)
    assert.equal(contact.floor(world(-.15,platform,v),x,z),undefined)
  }
  scene.add(room.group)
  room.update(0)
  scene.updateMatrixWorld(true)
  const ray=new Raycaster()
  const [x,y,z]=world(33,hall,38)
  const p={x,y,z,bearing:0,pitch:0},at=():Point=>[p.x,p.y,p.z]
  let ticks=0
  function clear(){
    scene.updateMatrixWorld(true)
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
    if(++ticks%Math.ceil(hz)===0)clear()
  }
  function walk(u:number,v:number){
    const [x,,z]=world(u,0,v)
    const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.65)
    for(let i=n;i>0;i--)move(p.x+(x-p.x)/i,p.z+(z-p.z)/i)
    clear()
  }
  function ride(upper:boolean,lane:number){
    const up=lane>=0,{run,y,rise}=banks[upper?1:0]
    const approach=(s:number)=>upper?walk(34.5-lane,2+s):walk(s,-5+lane)
    approach(up?-.6:run+.6)
    approach(up?.01:run-.01)
    for(let i=0;i<60*hz;i++){
      const drift=advanceWalkSupport(contact,p,1/hz)
      if(!drift)break
      assert.equal((upper?drift.z:drift.x)>0,up)
      move(p.x+drift.x/hz,p.z+drift.z/hz)
    }
    assert.equal(p.y,up?y+rise:y)
    approach(up?run+2:-2)
  }
  function island(){
    walk(-4.8,-6.8)
    walk(-4.8,6.8)
  }
  function lift(up:boolean,v:number){
    walk(up?20.6:24.2,v)
    function wait(){
      for(let i=0;i<23*hz;i++){
        advanceWalkSupport(contact,p,1/hz)
        if(i%hz===0)clear()
      }
    }
    if(contact.interaction!(at(),true)?.handled)wait()
    walk(22.4,v)
    assert.equal(contact.interaction!(at(),true)?.handled,true)
    wait()
    assert.equal(p.y,up?hall:platform)
    walk(up?26:-4.8,v)
  }
  for(const v of cars){
    for(const [door,level,side] of [[back,hall,1],[front,platform,-1]]){
      for(const offset of [-.7,-.5,.5,.7]){
        const [x,y,z]=world(door+side*.3,level,v+offset)
        const step=stationStep(contact,{...p,x,y,z},...xz(door+side*.19,v+offset))
        assert.equal(!!step,Math.abs(offset)<.58,`door at ${level}, offset ${offset}`)
      }
    }
    const [x,y,z]=world(23.7,hall,v)
    const [a,,b]=world(23.59,hall,v)
    assert.equal(stationStep(contact,{...p,x,y,z},a,b),undefined)
  }
  assert.equal(contact.floor(world(27,middle,0),...xz(27,0)),middle)
  function xz(u:number,v:number):[number,number]{
    const [x,,z]=world(u,0,v)
    return [x,z]
  }
  for(const lane of [0,1.8]){
    walk(36.3,33)
    ride(true,-1.8)
    walk(28,-2)
    walk(28,-6.8)
    ride(false,-1.8)
    island()
    walk(-4.8,-5+lane)
    ride(false,lane)
    walk(29,-2)
    walk(34.5-lane,-2)
    ride(true,lane)
    walk(33,34)
  }
  for(const v of cars){
    walk(27,32)
    walk(26,v)
    lift(false,v)
    island()
    walk(-4.8,v)
    lift(true,v)
    walk(27,32)
    walk(33,38)
  }
  room.dispose()
  for(const release of releases)release()
})
