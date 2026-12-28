import test from 'node:test'
import assert from 'node:assert/strict'
import {collect} from '../web/render/collect.js'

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
