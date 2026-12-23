import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createSite} from '../web/life/traffic/flow/site.js'
import type {Ground} from '../web/town/ground/spatial.js'

test('traffic does not count the road under parked cars as free',()=>{
  const dim=194,tile={x:0,z:0,factor:1,dim,ground:new Uint8Array(dim*dim).fill(7),
    props:[['parked_car',50,5,100,0,1,'bay:1.0:0'],['parked_car',90,5,100,Math.PI/2,1,'bay:2.0:0'],['bin',70,5,100,0,1,'b'],['parked_car',120,5,100,0,1,'offroute-car:w1:12']]}
  const ground={tiles:new Map([['0_0',tile]])} as unknown as Ground
  const site=createSite(ground,{step:1000,h:[0,0,0,0]},[0,0,1000])
  const free=(x:number,z:number)=>site.paving(x,z)===7
  assert.ok(!free(50,100)&&!free(52.5,100.5),'under a car and in front of it')
  assert.ok(free(50,101.5)&&free(54,100),'beside it and beyond')
  assert.ok(!free(90,102.5)&&free(92.5,100),'a car across the kerb')
  assert.ok(free(70,100),'a bin takes no road')
  assert.ok(free(120,100),'a guessed car, which can stand in the lane itself')
  assert.equal(site.paving(500,100),undefined)
})
