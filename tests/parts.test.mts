import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createParts} from '../web/core/parts.js'

test('the parts of a step add up in the order they came, and start over once told',async()=>{
  let now=0
  const parts=createParts(()=>now)
  assert.equal(parts.told(),'')
  assert.equal(parts.of('tiles',()=>{now+=40;return 7}),7)
  parts.of('roads',()=>{now+=5.4})
  parts.of('tiles',()=>{now+=2})
  await parts.wait('memory',Promise.resolve().then(()=>{now+=300}))
  assert.throws(()=>parts.of('roads',()=>{now+=1;throw Error('no')}),/no/)
  assert.equal(parts.told(),' · tiles 42, roads 6, memory 300 ms')
  assert.equal(parts.told(),'')
})
