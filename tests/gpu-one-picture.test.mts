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

test('the two looks release their pictures and return the normal ride to its own target',async()=>{
  bePage()
  const card=createCard()
  card.plug()
  const {Display}=await import('../web/render/gpu/display.js')
  const {skyUniforms}=await import('../web/render/weather.js')
  const {createLook}=await import('../web/screensaver/ride/look.js')
  const adapter=await (navigator as unknown as {gpu:GPU}).gpu.requestAdapter(),display=new Display(card.canvas,await adapter!.requestDevice())
  await display.init()
  display.adjust()
  const scene=new Scene(),camera=new PerspectiveCamera()
  camera.position.z=5
  scene.add(new Mesh(new BoxGeometry(),new MeshBasicMaterial()))
  const draw=()=>{display.beginFrame();display.render(scene,camera)}
  draw()
  const baseline=display.info.memory.textures
  for(const name of ['miniature','retro'] as const){
    const u=skyUniforms()
    u.night.value=u.dusk.value=u.rain.value=1
    const lights=Array.from({length:24},(_,i)=>[0,1,-i,10,64,1,.8,.6] as const)
    const lens=createLook({display,camera,city:{active:new Map([['street',{lights}]])},sky:{u}},name)
    assert.throws(()=>lens.draw(()=>{throw Error('interrupted')}),/interrupted/)
    assert.equal(display.getRenderTarget(),null)
    lens.draw(draw)
    const active=display.info.memory.textures
    assert.ok(active>baseline)
    for(let i=0;i<8;i++)lens.draw(draw)
    assert.equal(display.info.memory.textures,active)
    lens.dispose()
    draw()
    assert.equal(display.getRenderTarget(),null)
    assert.equal(display.info.memory.textures,baseline)
  }
  display.dispose()
})
