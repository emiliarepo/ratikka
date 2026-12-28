import test from 'node:test'
import assert from 'node:assert/strict'
import {collect,keepTidy} from '../web/render/collect.js'

test('waiting for a collection ends in time, whether the browser collects or not',async()=>{
  let time=0,waits=0
  const wait=async(ms:number)=>{time+=ms;waits++}
  assert.equal(await collect(1000,wait,()=>time),false,'nothing is collected while the page does not rest')
  assert.ok(waits>0&&time<1200)
})

test('a browser that gives no such block is left alone',async()=>{
  const whole=globalThis.ArrayBuffer
  let waits=0
  const construct=Object.getOwnPropertyDescriptor(ArrayBuffer.prototype,'byteLength')!
  Object.defineProperty(ArrayBuffer.prototype,'byteLength',{configurable:true,get(){return 0}})
  try{assert.equal(await collect(1000,async()=>{waits++}),false)}
  finally{Object.defineProperty(whole.prototype,'byteLength',construct)}
  assert.equal(waits,0)
})

test('a phone keeps asking at the pace of the moment, but not while nobody looks',()=>{
  const turns:[()=>void,number][]=[]
  let pace=700,hidden=false,asked=0
  const whole=Object.getOwnPropertyDescriptor(ArrayBuffer.prototype,'byteLength')!
  Object.defineProperty(ArrayBuffer.prototype,'byteLength',{configurable:true,get(){asked++;return 0}})
  try{
    keepTidy(()=>pace,(work,ms)=>{turns.push([work,ms])},()=>hidden)
    turns.shift()![0]()
    assert.equal(asked,1)
    pace=4000;hidden=true
    turns.shift()![0]()
    assert.equal(asked,1)
    assert.equal(turns[0][1],4000)
  }finally{Object.defineProperty(ArrayBuffer.prototype,'byteLength',whole)}
})
