import assert from 'node:assert/strict'
import test from 'node:test'
import {askForDevice} from '../web/render/gpu/device.js'

const never=()=>new Promise<never>(()=>{})
const later=<T,>(value:T,ms:number)=>new Promise<T>(resolve=>setTimeout(resolve,ms,value))
function browser(requestAdapter:()=>Promise<unknown>){return {requestAdapter} as unknown as Pick<GPU,'requestAdapter'>}
function machine(){
  const seen={asked:undefined as unknown,destroyed:0}
  const device={destroy(){seen.destroyed++}}
  return {seen,device,adapter:{features:new Set(['shader-f16','timestamp-query']),requestDevice:(wish:unknown)=>{seen.asked=wish;return Promise.resolve(device)}}}
}

test('a device comes with all its adapter can do',async()=>{
  const {seen,device,adapter}=machine()
  const answer=await askForDevice(browser(()=>Promise.resolve(adapter)))
  assert.equal(answer.device,device)
  assert.deepEqual(seen.asked,{requiredFeatures:['shader-f16','timestamp-query']})
  await later(0,300)
  assert.equal(seen.destroyed,0)
})

test('silence ends in words that say who was silent',async()=>{
  const {adapter}=machine()
  const [first,second]=await Promise.all([askForDevice(browser(never),{},20),
    askForDevice(browser(()=>Promise.resolve({...adapter,requestDevice:never})),{},20)])
  assert.match(first.why??'',/^no adapter after/)
  assert.match(second.why??'',/^no device after/)
})

test('a refusal is answered at once',async()=>{
  assert.equal((await askForDevice(undefined)).why,'the browser has no WebGPU')
  assert.equal((await askForDevice(browser(()=>Promise.resolve(null)))).why,'no adapter')
  assert.match((await askForDevice(browser(()=>Promise.reject(Error('blocked'))))).why??'',/adapter refused.*blocked/)
})

test('a device that comes too late is given back, and a late adapter makes none',async()=>{
  const slow=machine(),idle=machine()
  const {requestDevice}=slow.adapter
  slow.adapter.requestDevice=async wish=>later(await requestDevice(wish),600) as never
  const answers=await Promise.all([askForDevice(browser(()=>Promise.resolve(slow.adapter)),{},20),
    askForDevice(browser(()=>later(idle.adapter,600)),{},20)])
  assert(answers.every(({device})=>!device))
  await later(0,700)
  assert.equal(slow.seen.destroyed,1)
  assert.equal(idle.seen.asked,undefined)
})
