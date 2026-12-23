import test from 'node:test'
import assert from 'node:assert/strict'
import {calm} from '../web/core/calm.js'

/** Runs `calm` over pictures this many milliseconds apart and tells when it settles. */
async function settles(gaps:(at:number)=>number){
  let step:((now:number)=>void)|undefined,done=false,now=1000
  const wait=calm({},go=>{step=go}).then(()=>{done=true})
  for(let i=0;i<5000&&!done;i++){
    const go=step
    step=undefined
    go?.(now)
    await Promise.resolve()
    now+=gaps(now-1000)
  }
  await wait
  return now-1000
}

test('steady pictures wait only for the first seconds of the menu',async()=>{
  const at=await settles(()=>33)
  assert.ok(at>=4000&&at<4200,String(at))
})

test('a long picture starts the wait for steady ones again',async()=>{
  const at=await settles(t=>t>3500&&t<4000?600:33)
  assert.ok(at>=5500&&at<6500,String(at))
})

test('a device that is never steady goes on in the end',async()=>{
  const at=await settles(()=>300)
  assert.ok(at>=20000&&at<21000,String(at))
})
