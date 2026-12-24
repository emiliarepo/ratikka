import assert from 'node:assert/strict'
import test from 'node:test'
import {fetchCity} from '../web/town/ground/files.js'
import {patiently} from '../web/core/patient.js'

/** Fails with `error` as often as told, and remembers how long the caller waited. */
function flaky(times:number,error:Error){
  const waits:number[]=[]
  let calls=0
  return {waits,get calls(){return calls},
    get:async()=>{if(calls++<times)throw error;return 'city'},wait:async(ms:number)=>{waits.push(ms)}}
}

test('a file is fetched again after the connection dropped, with longer and longer breaks',async()=>{
  const line=flaky(2,new TypeError('Load failed'))
  assert.equal(await patiently(line.get,line.wait),'city')
  assert.deepEqual([line.calls,line.waits],[3,[500,1000]])
})

test('without any connection the error comes out in the end',async()=>{
  const line=flaky(Infinity,new TypeError('Load failed'))
  await assert.rejects(patiently(line.get,line.wait),/Load failed/)
  assert.equal(line.calls,6)
  assert.equal(line.waits.reduce((a,b)=>a+b,0),15500)
})

test('a missing file and a cancelled request are not asked for again',async()=>{
  for(const error of [Error('Missing city.json (404)'),new DOMException('Aborted','AbortError')]){
    const line=flaky(1,error)
    await assert.rejects(patiently(line.get,line.wait),error)
    assert.equal(line.calls,1)
  }
})

test('a city file that breaks off half way is read again from its start',async t=>{
  let calls=0
  t.mock.method(globalThis,'fetch',async()=>calls++?new Response('{"cells":[]}'):new Response(new ReadableStream({
    pull(controller){controller.error(new TypeError('network error'))}})))
  t.mock.method(console,'warn',()=>{})
  assert.deepEqual(await fetchCity(new URL('https://example.test/city.json')),{cells:[]})
  assert.equal(calls,2)
})
