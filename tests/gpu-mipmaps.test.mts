import test from 'node:test'
import assert from 'node:assert/strict'
import {DataTexture,LinearMipmapLinearFilter} from 'three'
import {bePage,createCard} from './fixtures/gpu-card.mjs'

test('the smaller copies of a picture are drawn, without a render bundle for each',async()=>{
  bePage()
  const card=createCard()
  card.plug()
  const {Display}=await import('../web/render/gpu/display.js')
  const adapter=await (navigator as unknown as {gpu:GPU}).gpu.requestAdapter(),display=new Display(card.canvas,await adapter!.requestDevice())
  await display.init()
  display.adjust()
  const picture=new DataTexture(new Uint8Array(8*8*4),8,8)
  Object.assign(picture,{generateMipmaps:true,minFilter:LinearMipmapLinearFilter,needsUpdate:true})
  const copies=()=>card.take().filter(note=>note.includes('draw 3,1,0,0')).length,recorded=card.recordings()
  copies()
  display.initTexture(picture)
  assert.equal(copies(),3,'4, 2 and 1 pixels wide')
  picture.needsUpdate=true
  display.initTexture(picture)
  assert.equal(copies(),3,'and again with new contents')
  assert.equal(card.recordings(),recorded)
})
