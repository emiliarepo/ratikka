import {test} from 'node:test'
import assert from 'node:assert/strict'
import {queueMobileStartup} from '../web/render/mobile-startup.js'

test('mobile bulk startup serializes fetch/decode and yields a paint between assets',async()=>{
  const events:string[]=[]
  let release!:()=>void
  const first=new Promise<void>(r=>{release=r})
  const enqueue=queueMobileStartup(true,async()=>{events.push('paint')})
  const a=enqueue(async()=>{events.push('a');await first;return 12})
  const b=enqueue(async()=>{events.push('b');return 15})
  await Promise.resolve()
  assert.deepEqual(events,['a'])
  release()
  assert.deepEqual(await Promise.all([a,b]),[12,15])
  assert.deepEqual(events.slice(0,3),['a','paint','b'])
})

test('a failed asset is rejected without blocking later work',async()=>{
  const enqueue=queueMobileStartup(true,async()=>{})
  const a=enqueue(async()=>{throw Error('missing asset')})
  const b=enqueue(async()=>true)
  await assert.rejects(a,/missing asset/)
  assert.equal(await b,true)
})

test('desktop starts both downloads synchronously without yielding',async()=>{
  let opened=0
  const enqueue=queueMobileStartup(false,async()=>{assert.fail('desktop should not wait for a paint')})
  const read=async()=>++opened
  const a=enqueue(read),b=enqueue(read)
  assert.equal(opened,2)
  assert.deepEqual(await Promise.all([a,b]),[1,2])
})
