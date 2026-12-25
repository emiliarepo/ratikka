import test from 'node:test'
import assert from 'node:assert/strict'
import {askEarly} from '../web/core/early.js'

test('files are asked for at once, and each answer goes to its first reader',async()=>{
  const calls:string[]=[]
  let broken=true
  const source={roles:['a','b','c'],size:3,checked:async(name:string)=>{
    calls.push(name)
    if(name==='b'&&broken){broken=false;throw Error('lost')}
    return new Uint8Array([calls.length]).buffer
  }}
  const early=askEarly(source,['a','b','none'])
  assert.deepEqual([calls,early.size],[['a','b'],3])
  assert.equal(new Uint8Array(await early.checked('a'))[0],1)
  assert.deepEqual(calls,['a','b'])
  assert.equal(new Uint8Array(await early.checked('b'))[0],3)
  await early.checked('a')
  await early.checked('c')
  assert.deepEqual(calls,['a','b','b','a','c'])
})
