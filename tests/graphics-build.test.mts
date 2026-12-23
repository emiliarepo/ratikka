import assert from 'node:assert/strict'
import {test} from 'node:test'
import {graphicsBuild,graphicsSwitch} from '../web/ui/graphics-build.js'

test('Only the beta offers a second build',()=>{
  // Released, desktop and local pages have no tag.
  assert.equal(graphicsBuild(),undefined)
  assert.equal(graphicsSwitch(),'')
})
test('Each build leads to the other',()=>{
  assert.match(graphicsSwitch('usual'),/href="\.\.\/webgpu\/">Try the new graphics \(WebGPU\)</)
  assert.match(graphicsSwitch('webgpu'),/href="\.\.\/play\/">Go back to the usual graphics</)
})
