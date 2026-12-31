import test from 'node:test'
import assert from 'node:assert/strict'
import {CustomBlending,OneFactor,ZeroFactor,type Material} from 'three'
import {startGraphics} from '../web/render/levels.js'
import {WireRibbons} from '../web/town/track/wires/index.js'

// A page makes the paint of its wires once, so this has a file of its own.
test('on High a wire leaves neither a depth nor a mark, or the light pass would print dots along it',()=>{
  startGraphics(4)
  const ribbon=new WireRibbons()
  ribbon.wire([0,6,0],[0,6,30],.006,0x222222)
  const {depthWrite,transparent,blending,blendSrcAlpha,blendDstAlpha}=ribbon.finish('contact wire')!.material as Material
  assert.deepEqual([depthWrite,transparent,blending,blendSrcAlpha,blendDstAlpha],[false,true,CustomBlending,ZeroFactor,OneFactor])
})
