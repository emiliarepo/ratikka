import test from 'node:test'
import assert from 'node:assert/strict'
import {LinearFilter,LinearMipmapLinearFilter} from 'three'
import {blankDrawing} from '../web/render/gpu/nodes.js'

test('A drawing is smoothed even when its shader is built before it is painted',()=>{
  const {magFilter,minFilter,version}=blankDrawing()
  assert.deepEqual([magFilter,minFilter],[LinearFilter,LinearMipmapLinearFilter])
  assert.ok(version>0,'Three uploads it')
})
