import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Raycaster,Vector3} from 'three'
import {advanceWalkSupport,stationStep} from '../web/metro/access/walk-surface.js'
import {espoonlahtiAccess,espoonlahtiRoom} from '../web/metro/espoonlahti/access.js'
import {cars,centre,foot,hall,head,platform,square,transfer} from '../web/metro/espoonlahti/plan.js'
import {alaHall} from '../web/metro/stations/ala.js'
import {signs} from '../web/metro/stations/finishes.js'
import {Batch,stationFrame,type Point,type Station} from '../web/metro/stations/frame.js'

const station:Station={id:'2000110',fi:'Espoonlahti',sv:'Esboviken',entrances:[],platform:[
  [-16215.983,-13.5,2205.8809],[-16154.5337,-13.5,2271.6379],
  [-16143.1609,-13.5,2261.158],[-16203.8311,-13.5,2194.6815]]}

for(const hz of [15,60])for(const west of [true,false])test('Espoonlahti '+(west?'C–F':'A–B')+' '+hz+' Hz',()=>{
  const high=hz===60,room=espoonlahtiAccess(station,high?'high':'light')
  const {walk:{contact}}=room,group=new Group(),frame=stationFrame(station)
  const solid=new Batch(frame.world),tiles=new Batch(frame.world),dots=new Batch(frame.world)
  alaHall('espoonlahti',{frame,solid,tiles,dots,high,boards:signs(station,[station]),block(){},bench(){}},
    0xcccccc,room.opening)
  const releases=[solid,tiles,dots].map(batch=>batch.finish(group))
  group.add(room.group)
  const {world,lift}=west?room.west:room.east
  const [x,y,z]=world(-.4,platform,0),p={x,y,z,bearing:0,pitch:0}
  const at=():Point=>[p.x,p.y,p.z]
  room.update(3)
  group.updateMatrixWorld(true)
  const ray=new Raycaster()
  function clear(){
    assert.ok(room.walk.contains(at()))
    for(const [a,b,c] of [[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]){
      ray.set(new Vector3(p.x,p.y+(b?.16:1.32),p.z),new Vector3(a,b,c))
      ray.far=b?1.88:.26
      const hit=ray.intersectObject(group,true)[0]
      assert.ok(!hit,JSON.stringify({p,hit:hit?.point}))
    }
  }
  for(const w of [-5.1,-3.8,-2,0,1.9,4.1,5.5]){
    const origin=new Vector3(...world(-.6,platform+1.6,w))
    ray.set(origin,new Vector3(...world(.6,platform+1.6,w)).sub(origin).normalize())
    ray.far=1.2
    const blocked=w< -4.8||w>5.2
    assert.equal(ray.intersectObject(group,true).length>0,blocked)
    const [x,,z]=world(.1,platform,w)
    assert.equal(contact.floor(at(),x,z),blocked?undefined:platform)
  }
  let ticks=0
  function move(x:number,z:number){
    const q=stationStep(contact,p,x,z)
    assert.ok(q,JSON.stringify({p,x,z}))
    ;[p.x,p.y,p.z]=q
    if(++ticks%hz===0)clear()
  }
  function walk(u:number,w:number){
    const [x,,z]=world(u,0,w)
    const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.65)
    for(let i=n;i>0;i--)move(p.x+(x-p.x)/i,p.z+(z-p.z)/i)
    clear()
  }
  function ride(lane:number){
    const up=lane>=0,w=centre+(west?lane:-lane)
    walk(up?2:head+2,w)
    walk(up?foot+.01:head-.01,w)
    let angle=0
    for(let i=0;i<100*hz;i++){
      const drift=advanceWalkSupport(contact,p,1/hz)
      if(!drift)break
      const y=p.y
      move(p.x+drift.x/hz,p.z+drift.z/hz)
      angle=Math.max(angle,Math.atan2(Math.abs(p.y-y)*hz,Math.hypot(drift.x,drift.z))*180/Math.PI)
    }
    assert.ok(Math.abs(angle-30)<.01,String(angle))
    assert.equal(p.y,up?hall:platform)
    walk(up?head+2:2,w)
  }
  function car(up:boolean,w:number,local=false){
    const approach=(d:number)=>local?walk(transfer.u,transfer.w-d):walk(lift+d,w)
    function wait(){
      for(let i=0;i<16*hz;i++){
        advanceWalkSupport(contact,p,1/hz)
        if(i%hz===0){
          group.updateMatrixWorld(true)
          clear()
        }
      }
      group.updateMatrixWorld(true)
      clear()
    }
    approach(up?-1.8:1.8)
    if(contact.interaction!(at(),true)?.handled)wait()
    approach(0)
    assert.equal(contact.interaction!(at(),true)?.handled,true)
    wait()
    assert.equal(p.y,local?(up?square:hall):(up?hall:platform))
    approach(up?1.8:-1.8)
  }
  for(const w of cars){
    const [x,,z]=world(lift+1.1,hall,w)
    const [a,,b]=world(lift+1.2,hall,w)
    assert.equal(stationStep(contact,{...p,x:a,y:hall,z:b},x,z),undefined)
  }
  walk(2,0)
  for(const lane of [0,1.8]){
    ride(lane)
    ride(-1.8)
  }
  for(const w of cars){
    walk(2,w)
    car(true,w)
    walk(56,w)
    if(west){
      walk(56,-4)
      walk(68,-25)
      car(true,0,true)
      walk(68,-33)
      assert.match(contact.interaction!(at())?.hint??'',/change for Metro M/)
      const [x,,z]=world(68,square,-34.1)
      assert.equal(contact.floor(at(),x,z),undefined)
      car(false,0,true)
      walk(68,-25)
      walk(56,-4)
      walk(56,w)
    }
    car(false,w)
    walk(2,w)
    walk(-.4,w)
    walk(2,w)
  }
  for(const release of releases)release()
  room.dispose()
})

test('Espoonlahti loopback connects both platform ends without a street crossing',()=>{
  const room=espoonlahtiRoom([station],'light')
  const {world,length}=stationFrame(station)
  for(const end of [0,length]){
    const direction=end===0?-1:1
    const inside=world([end-direction*.3,0,-1.9])
    const [x,,z]=world([end+direction*.3,0,-1.9])
    assert.ok(room.walk.contains(inside))
    assert.equal(room.walk.contact.floor(inside,x,z),platform)
  }
  assert.equal(room.crossing(),undefined)
  assert.equal(room.streetSight(),false)
  room.dispose()
})

for(const hz of [15,60])test('Lippulaiva · east hall to C and back at '+hz+' Hz',()=>{
  const room=espoonlahtiAccess(station,'light')
  const {east,west,walk:{contact,contains}}=room
  const [x,y,z]=east.world(56,hall,3)
  const p={x,y,z,bearing:0,pitch:0}
  const at=():Point=>[p.x,p.y,p.z]
  const hint=()=>contact.interaction!(at())?.hint??''
  function walk([x,,z]:Point){
    const steps=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.65)
    for(let i=steps;i>0;i--){
      const next=stationStep(contact,p,p.x+(x-p.x)/i,p.z+(z-p.z)/i)
      assert.ok(next,JSON.stringify(p))
      assert.ok(contains(next))
      assert.equal(next[1],hall)
      ;[p.x,p.y,p.z]=next
    }
  }
  const frame=stationFrame(station)
  const mid=frame.world([frame.length/2,hall-platform,10.5])
  const route=[east.world(56,hall,3),east.world(56,hall,-10.5),mid,
    west.world(59.75,hall,-10.5),west.world(68,hall,-25)]
  for(const point of route)walk(point)
  assert.match(hint(),/C .*lift to 2/i)
  walk(west.world(68,hall,-27))
  assert.match(hint(),/enter the cabin/)
  for(const point of route.reverse())walk(point)
  assert.match(hint(),/west hall/)
  for(const offset of [7.9,13.1]){
    const [x,,z]=frame.world([frame.length/2,0,offset])
    assert.equal(contact.floor(mid,x,z),undefined)
  }
  assert.equal(contact.floor([mid[0],platform,mid[2]],mid[0],mid[2]),undefined)
  room.dispose()
})
