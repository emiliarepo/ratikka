import test from 'node:test'
import assert from 'node:assert/strict'
import {closedShops} from '../web/view/weather.js'

test('shops close through the evening and open again in the morning',()=>{
  for(const hour of [9,12,17.9])assert.equal(closedShops(hour),0)
  for(const hour of [22,23.99,24,26,3,6.9])assert.ok(Math.abs(closedShops(hour)-.8)<1e-9)
  let last=0
  for(let hour=18;hour<=22;hour+=.25){const now=closedShops(hour);assert.ok(now>=last);last=now}
})
