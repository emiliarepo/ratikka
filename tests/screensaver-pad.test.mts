import assert from 'node:assert/strict'
import test from 'node:test'
import {createPadPress} from '../web/screensaver/pad.js'

test('a gamepad button counts once, and not when it was held before',()=>{
  let on:number[]=[0]
  const press=createPadPress(()=>[null,{buttons:Array.from({length:16},(_,i)=>({pressed:on.includes(i),touched:false,value:0}))}])
  const next=(...down:number[])=>{on=down;return press()}
  assert.equal(next(0),undefined)
  assert.equal(next(0),undefined)
  assert.equal(next(),undefined)
  assert.equal(next(0),'accept')
  assert.equal(next(0),undefined)
  assert.equal(next(15),'next')
  assert.equal(next(15,14),'previous')
  assert.equal(next(1),'other')
})
