import test from 'node:test'
import assert from 'node:assert/strict'
import {dying,lull} from '../web/render/calm.js'

const at=(high:number,hard:number)=>{dying(high,hard);return lull.value}
test('the sea falls still on a fair evening and by no other sun or wind',()=>{
  assert.equal(at(.7,.27),0)
  assert.equal(at(.05,.27),1)
  assert.equal(at(-.2,.3),1)
  // Rain, a storm and an overcast autumn day bring their own wind.
  for(const wind of [.68,.86,1.9])assert.equal(at(.05,wind),0)
  // It dies down slowly, without a step.
  let last=at(.4,.3)
  for(let high=.4;high>0;high-=.01){const now=at(high,.3);assert.ok(now>=last&&now-last<.08);last=now}
})
