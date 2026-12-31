import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,PerspectiveCamera} from 'three'
import {watchSea} from '../web/render/unseen-sea.js'

test('the mirror of the sea rests only after some pictures without any water, and wakes at the first point of it',()=>{
  const sea=new Mesh(),eye=new PerspectiveCamera(),other=new PerspectiveCamera()
  let hidden:boolean|undefined,own=0
  sea.onBeforeRender=()=>{own++}
  const watch=watchSea(sea,{api:'WebGPU',isOccluded:()=>hidden},eye)
  const draw=(camera:PerspectiveCamera,times=1)=>{for(let i=0;i<times;i++)(sea.onBeforeRender as unknown as (...all:unknown[])=>void)(null,null,camera)}
  // No answer has come yet.
  draw(eye,20)
  assert.equal(watch.hidden,false)
  hidden=true
  draw(eye,5)
  assert.equal(watch.hidden,false)
  draw(eye)
  assert.equal(watch.hidden,true)
  // What a pane or a shadow map sees says nothing.
  hidden=false
  draw(other,3)
  assert.equal(watch.hidden,true)
  draw(eye)
  assert.equal(watch.hidden,false)
  hidden=true
  draw(eye,6)
  watch.forget()
  assert.equal(watch.hidden,false)
  assert.equal(own,36)
})
test('while a shader is built ahead nobody asks whether the sea is hidden',()=>{
  const sea=new Mesh(),eye=new PerspectiveCamera(),display={api:'WebGPU',preparing:true,isOccluded(){throw TypeError('no camera yet')}}
  watchSea(sea,display,eye)
  assert.doesNotThrow(()=>{(sea.onBeforeRender as unknown as (...all:unknown[])=>void)(null,null,eye)})
})
test('without WebGPU the sea is always taken for visible',()=>{
  const sea=new Mesh(),before=sea.onBeforeRender,watch=watchSea(sea,{api:'WebGL 2',isOccluded:()=>true},new PerspectiveCamera())
  assert.equal(sea.onBeforeRender,before)
  assert.equal(watch.hidden,false)
})
