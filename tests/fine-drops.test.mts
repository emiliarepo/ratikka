import test from 'node:test'
import assert from 'node:assert/strict'
import {float} from 'three/tsl'
import {plainly} from '../web/render/optics/cinema.js'
import {valueOf} from './tsl-value.mjs'

test('a drop that is smaller than a point of the picture leaves no speck, and a larger one stays whole',()=>{
  const shown=(size:number)=>valueOf(plainly(float(size),float(.002)))[0]
  assert.equal(shown(.0005),0)
  assert.ok(shown(.0012)<.12,'about one point wide')
  assert.equal(shown(.0035),1)
  assert.equal(valueOf(plainly(float(.1),float(0)))[0],1,'seen from very close')
})
