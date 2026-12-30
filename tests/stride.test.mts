import test from 'node:test'
import assert from 'node:assert/strict'
import {FixedClock} from '../web/travel/drive.js'
import {runSpeed,stepWalker,walkSpeed,type Walker,type WalkInput,type WalkGround} from '../web/core/stride.js'

const floor:WalkGround<Walker>={move(p,x,z){p.x+=x;p.z+=z;return true}}
function simulate(hz:number,inputs:readonly WalkInput[],ground=floor){
  const clock=new FixedClock(),p={x:0,z:0,bearing:0},v={x:0,z:0}
  let meters=0
  for(const input of inputs){
    for(let i=0;i<hz;i++)clock.add(1/hz,dt=>{meters+=stepWalker(p,v,input,dt,ground)})
  }
  return {p,v,meters}
}
test('walk, turn, run, reverse, coast to rest at 15–144 Hz',()=>{
  for(const turn of [-1.72,1.72]){
    const sequence=[{forward:1,turn},{right:1,forward:1,run:true,turn},{forward:-1},{}]
    const reference=simulate(120,sequence)
    assert.deepEqual(reference.v,{x:0,z:0})
    assert.ok(Math.abs(reference.p.bearing-2*turn)<1e-10)
    for(const hz of [15,24,30,50,60,90,120,144])assert.deepEqual(simulate(hz,sequence),reference)
  }
})
test('diagonal travel is normalized and the stick retains analog speed',()=>{
  const length=(forward:number,right:number)=>simulate(60,[{forward,right}]).meters
  assert.ok(Math.abs(length(1,1)-length(1,0))<1e-10)
  assert.ok(Math.abs(length(.5,0)*2-length(1,0))<.02)
})
test('slide parallel to a wall and count distance actually travelled',()=>{
  const wall:WalkGround<Walker>={move(p,x,z){return !x&&floor.move(p,x,z)}}
  const {p,meters}=simulate(15,[{forward:1,right:1}],wall)
  assert.equal(p.x,0)
  assert.ok(p.z< -.45*walkSpeed)
  assert.equal(meters,-p.z)
})

test('one-tick tap moves immediately, stops precisely and reverses within three ticks',()=>{
  const p={x:0,z:0,bearing:0},v={x:0,z:0}
  const tick=(forward:number)=>stepWalker(p,v,{forward},1/120,floor)
  assert.ok(tick(1)>.001*walkSpeed)
  for(let i=0;i<60;i++)tick(0)
  assert.ok(-p.z>.0027*walkSpeed&&-p.z<.0073*walkSpeed)
  assert.equal(v.z,0)
  for(let i=0;i<120;i++)tick(1)
  const release=p.z
  for(let i=0;i<60;i++)tick(0)
  assert.ok(release-p.z<.095)
  for(let i=0;i<120;i++)tick(1)
  for(let i=0;i<3;i++)tick(-1)
  assert.ok(v.z>0)
})

test('nine tenths of the speed come within 130 ms, and nobody creeps to a halt',()=>{
  for(const run of [false,true]){
    const p={x:0,z:0,bearing:0},v={x:0,z:0},full=run?runSpeed:walkSpeed
    let ticks=0
    while(-v.z<full*.9){stepWalker(p,v,{forward:1,run},1/120,floor);ticks++}
    assert.ok(ticks<=16,`${ticks} ticks`)
    for(let i=0;i<120;i++)stepWalker(p,v,{forward:1,run},1/120,floor)
    for(ticks=0;v.z;ticks++)stepWalker(p,v,{},1/120,floor)
    assert.ok(ticks<=22,`${ticks} ticks to rest`)
  }
})
