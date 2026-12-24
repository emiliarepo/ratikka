import test from 'node:test'
import assert from 'node:assert/strict'
import {lightMap} from '../web/render/gpu/passes.js'

test('the depth of a light map belongs to its target, which sets its size and its one sample',()=>{
  // Three gives a depth picture that no target owns the four samples of the canvas,
  // and leaves the size of one that belongs elsewhere alone.
  const map=lightMap({reversedDepthBuffer:true})
  assert.equal(Reflect.get(map.depthTexture,'renderTarget'),map)
  assert.equal(map.samples,0)
})
