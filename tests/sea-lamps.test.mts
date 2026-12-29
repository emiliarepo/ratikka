import test from 'node:test'
import assert from 'node:assert/strict'
import {byTheWater} from '../web/render/optics/sea-lamps.js'

test('a lamp lights the water in front of it, less from farther inland and not across a peninsula',()=>{
  const open=(x:number)=>x>0&&x<400,eye={x:300,z:0}
  const quay=byTheWater(open,[-5,8,0],eye),inland=byTheWater(open,[-60,8,0],eye)
  assert.ok(quay>.85&&quay<=1)
  assert.ok(inland>0&&inland<quay)
  assert.equal(byTheWater(open,[-95,8,0],eye),0,'houses stand in between')
  assert.equal(byTheWater(open,[10,20,0],eye),1,'on a bridge')
  // The water has to lie towards the eye, not behind the lamp.
  assert.equal(byTheWater(open,[-5,8,0],{x:-300,z:0}),0)
})
