import test from 'node:test'
import assert from 'node:assert/strict'
import {FRONT,halves,hitch,PIN,REAR} from '../web/life/traffic/hitch.js'

const on=(at:(s:number)=>[number,number,number])=>hitch(...[FRONT,PIN,REAR].map(s=>{const [x,y,z]=at(s);return {x,y,z}}) as [never,never,never])
const close=(a:number,b:number,by=1e-9)=>assert.ok(Math.abs(a-b)<=by,a+' is not '+b)

test('a lorry with a trailer is straight on a straight road, uphill too',()=>{
  const a=on(s=>[3,10+s*.05,-s])
  close(a.x,3);close(a.y,10);close(a.z,0);close(a.yaw,0);close(a.bend,0);close(a.pitch,Math.atan(.05))
  const [front,back]=halves(a)
  // Nose at 8.2 m, tail just as far behind, and no gap between the two.
  close(front.z-front.h,-8.2);close(back.z+back.h,8.2,.03)
  assert.ok(front.z+front.h>back.z-back.h)
})
test('the tractor turns into a bend before the trailer',()=>{
  // Round to the right, 14 m from the middle.
  const a=on(s=>[14-14*Math.cos(s/14),0,-14*Math.sin(s/14)])
  close(a.bend,-((FRONT+PIN)/2-(PIN+REAR)/2)/14,1e-6)
  const [front]=halves(a),pin=[14-14*Math.cos(PIN/14),-14*Math.sin(PIN/14)]
  // The pin stays where the two bodies meet.
  close(front.x-front.tx*1.2,pin[0]);close(front.z-front.tz*1.2,pin[1])
})
