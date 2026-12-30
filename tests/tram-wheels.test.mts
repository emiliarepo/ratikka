import test from 'node:test'
import assert from 'node:assert/strict'
import {wheel} from '../web/vehicles/wheel.js'
import {HEAD} from '../web/core/rail.js'

test('a wheel stands on the head of its rail and its flange hangs in the groove',()=>{
  for(const side of [-1,1])for(const low of [false,true])for(const r of [.2,.302,.36]){
    const discs:{from:number;to:number;bottom:number}[]=[]
    wheel({rod:(_,a,b,radius)=>discs.push({from:a[0]*side,to:b[0]*side,bottom:a[1]-radius})},side,r,1.5,low)
    const under=(x:number)=>Math.min(...discs.filter(d=>d.from<=x&&d.to>=x).map(d=>d.bottom))
    for(const x of [HEAD.inner,HEAD.outer])assert.ok(Math.abs(under(x)-HEAD.y)<1e-6,`the tread ends at ${under(x)}, the head at ${HEAD.y}`)
    assert.ok(under(HEAD.inner-.025)<HEAD.y-.01,'the flange is below the head')
  }
})
