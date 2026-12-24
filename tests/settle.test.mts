import test from 'node:test'
import assert from 'node:assert/strict'
import {createSettle} from '../web/render/settle.js'

test('the last picture stays while a new vehicle is made ready, and only then',async()=>{
  let done=()=>{},asked=0
  const settle=createSettle(()=>{asked++;return new Promise<void>(resolve=>{done=resolve})})
  const train={},tram={}
  assert.equal(settle.look(true,train,false),false,'the loading picture is up')
  assert.equal(settle.look(false,train,false),false)
  assert.equal(settle.look(false,train,true),true,'the first look inside')
  assert.equal(settle.look(false,train,true),true)
  assert.equal(asked,1)
  done()
  await new Promise(resolve=>setTimeout(resolve))
  assert.equal(settle.busy,false)
  assert.equal(settle.look(false,train,true),false)
  assert.equal(settle.look(false,tram,false),true,'another vehicle')
  assert.equal(asked,2)
})

test('a vehicle that cannot be made ready does not stop the game',async()=>{
  const {warn}=console
  console.warn=()=>{}
  try{
    const settle=createSettle(()=>Promise.reject(Error('gone')))
    assert.equal(settle.look(false,{}),true)
    await new Promise(resolve=>setTimeout(resolve))
    assert.equal(settle.busy,false)
  }finally{console.warn=warn}
})
