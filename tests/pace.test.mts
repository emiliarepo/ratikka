import test from 'node:test'
import assert from 'node:assert/strict'
import {createPace} from '../web/core/pace.js'

test('a stretch reads as rate, longest wait and page time, then starts over',()=>{
  const pace=createPace()
  assert.equal(pace.read(),'')
  for(let i=0;i<9;i++)pace.frame(100,4)
  pace.frame(600,24)
  assert.equal(pace.read(),'7 fps, longest wait 600 ms, page 6.0 ms a frame and 24 at most')
  assert.equal(pace.read(),'')
})
