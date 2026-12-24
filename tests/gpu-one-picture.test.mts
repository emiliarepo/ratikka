import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene} from 'three'
import {bePage,createCard} from './fixtures/gpu-card.mjs'

test('a shape in the mirror and in the picture of a phone keeps its one shader',async()=>{
  bePage()
  const card=createCard()
  card.plug()
  const {Display}=await import('../web/render/gpu/display.js'),{scenePicture}=await import('../web/render/gpu/passes.js')
  const adapter=await (navigator as unknown as {gpu:GPU}).gpu.requestAdapter(),display=new Display(card.canvas,await adapter!.requestDevice())
  await display.init()
  display.adjust(true)
  const {backend}=display as unknown as {backend:{createRenderPipeline(...how:unknown[]):void}},{createRenderPipeline}=backend
  let shaders=0
  backend.createRenderPipeline=(...how)=>{shaders++;createRenderPipeline.apply(backend,how)}
  const scene=new Scene(),camera=new PerspectiveCamera(),bridge=new Mesh(new BoxGeometry(),new MeshBasicMaterial()),mirror=scenePicture(64,64)
  camera.position.z=5
  scene.add(bridge)
  const draw=()=>{
    display.beginFrame()
    display.setRenderTarget(mirror)
    display.render(scene,camera)
    display.setRenderTarget(null)
    display.render(scene,camera)
  }
  draw()
  const first=shaders
  draw();draw()
  assert.ok(first>0)
  assert.equal(shaders,first,'Three throws the shader of one picture away for the other')
})
