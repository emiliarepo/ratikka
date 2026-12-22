import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Flight,type FlightGround,type FlightInput} from '../web/ui/photo/flight.js'

function launch(dir=1){
  const ground:FlightGround={meta:{sea:.2,bounds:[-900,-900,900,900]},tiles:new Map(),surface:()=>({y:-10})}
  return new Flight({x:0,y:0,z:0,tx:dir,tz:0},ground,66)
}
function run(b:Flight,hz:number,seconds:number,input:FlightInput={}){
  for(let i=0;i<hz*seconds;i++)b.step(1/hz,input)
  return [b.x,b.y,b.z,b.pitch,b.yaw,b.fov]
}
for(const dir of [-1,1])test('15 and 60 Hz agree in direction '+dir,()=>{
  function journey(hz:number){
    const b=launch(dir)
    b.circle()
    const result=run(b,hz,2,{right:.4,forward:.25})
    b.hover()
    b.look(.92,-.4)
    b.cruise=true
    result.push(...run(b,hz,3,{lift:.45,run:true,turn:.3}))
    b.hover()
    assert.deepEqual(run(b,hz,1).slice(0,3),result.slice(-6,-3))
    result.push(...run(b,hz,1,{forward:1,slow:true}))
    return result
  }
  assert.deepEqual(journey(15),journey(60))
})
test('sea, slope, unknown cells and city bounds',()=>{
  const b=launch()
  run(b,15,3,{lift:-1,run:true})
  assert.equal(b.y,1.4)
  b.ground.surface=x=>({y:x+40,missing:x>4})
  run(b,15,2,{forward:1,run:true})
  assert.ok(b.x<=4&&b.x>3&&b.y>=b.x+41)
  b.ground.surface=()=>({y:1})
  b.place(9999,-9999,500)
  assert.deepEqual([b.x,b.y,b.z],[899,400,-899])
})
test('low flight stops at a mapped wall and can climb over it',()=>{
  const b=launch()
  b.ground.tiles=new Map([['0_0',{buildings:[{top:29,rings:[[[[0,-5],[10,-5],[10,5],[0,5]]]]}]}]])
  run(b,60,3,{forward:1})
  assert.ok(b.x<0&&b.x>-.2)
  run(b,60,1,{lift:1})
  run(b,60,.5,{forward:1})
  assert.ok(b.x>0&&b.x<10)
  run(b,60,2,{lift:-1})
  assert.equal(b.y,30)
})
test('braking cancels cruise, precision and boost remain independent of gaze',()=>{
  const b=launch()
  b.cruise=true
  b.look(0,5)
  b.step(1,{slow:true},true)
  assert.ok(Math.abs(b.x+32.6)<1e-8)
  b.step(1,{forward:-1,run:true},true)
  assert.equal(b.cruise,false)
  assert.ok(Math.abs(b.x+96.6)<1e-8)
  assert.equal(b.y,20)
})
