import {test} from 'node:test'
import assert from 'node:assert/strict'
import {receivingPrefix} from '../web/life/traffic/receiving.js'
import {overlaps} from '../web/life/traffic/index.js'

const prefix={
  entrant:1,occupant:2,deniedBy:2,exitForecastFrom:1,neighbors:[1],
  distanceToTailClear:4.7,horizon:36,independentLimit:9,sameLevel:true,
  clearAt:(_d:number)=>true
}
test('a cycle leaving the ring gets only the receiving prefix and its stopping buffer',()=>{
  let furthest=0
  assert.equal(receivingPrefix({...prefix,clearAt(d){furthest=d;return true}}),7)
  assert.equal(furthest,7)
})
test('unrelated admission, third-party arrival, another deck, or tighter room keeps the normal grant',()=>{
  for(const unsafe of [
    {deniedBy:3},{exitForecastFrom:3},{neighbors:[1,3]},{neighbors:[3]},
    {sameLevel:false},{independentLimit:6},{horizon:6}
  ])assert.equal(receivingPrefix({...prefix,...unsafe}),undefined,JSON.stringify(unsafe))
})
test('the ring exit prefix cannot cross any rail or a stopped physical body',()=>{
  assert.equal(receivingPrefix({...prefix,clearAt:d=>d<1.25}),undefined,'track at a sub-metre sample')
  const body=(x:number)=>({x,y:0,z:0,tx:1,tz:0,h:1,w:.38})
  assert.equal(receivingPrefix({...prefix,clearAt:d=>!overlaps(body(d),body(5.5),.45)}),undefined)
  assert.equal(receivingPrefix({...prefix,clearAt:d=>d>0}),undefined,'already overlapping at the starting pose')
  assert.equal(receivingPrefix({...prefix,clearAt:d=>!overlaps(body(d),body(16),.45)}),7)
})
