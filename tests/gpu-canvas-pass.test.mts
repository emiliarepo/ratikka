import assert from 'node:assert/strict'
import {test} from 'node:test'
import {vec4} from 'three/tsl'
import {BoxGeometry,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene} from 'three'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {Display} from '../web/render/gpu/display.js'
import {Pass} from '../web/render/gpu/passes.js'

bePage()

test('the last pass neither loads the old canvas nor keeps a depth for it',async()=>{
  const card=createCard()
  card.plug()
  const device=await (await navigator.gpu.requestAdapter())!.requestDevice(),passes:GPURenderPassDescriptor[]=[]
  const open=device.createCommandEncoder.bind(device)
  device.createCommandEncoder=how=>{
    const encoder=open(how),begin=encoder.beginRenderPass.bind(encoder)
    // Three uses one descriptor for every picture.
    encoder.beginRenderPass=pass=>{
      passes.push({...pass,colorAttachments:[...pass.colorAttachments].map(c=>c&&{...c}),depthStencilAttachment:pass.depthStencilAttachment&&{...pass.depthStencilAttachment}})
      return begin(pass)
    }
    return encoder
  }
  const display=new Display(card.canvas,device)
  await display.init()
  display.adjust(false)
  display.setSize(320,180,false)
  const scene=new Scene(),camera=new PerspectiveCamera(),film=new Pass('Film',vec4(1))
  scene.add(new Mesh(new BoxGeometry(),new MeshBasicMaterial()))
  camera.position.z=5
  const last=(draw:()=>void)=>{
    passes.length=0
    display.beginFrame()
    draw()
    const {colorAttachments,depthStencilAttachment}=passes.at(-1)!
    assert.equal([...colorAttachments][0]?.loadOp,'clear')
    assert.equal(depthStencilAttachment,undefined)
    assert.ok(display.depth,'The city keeps its depth')
    return passes
  }
  // Three's own last step, and the one of the film.
  const [city]=last(()=>{display.render(scene,camera)})
  assert.equal(city.depthStencilAttachment?.depthLoadOp,'clear')
  last(()=>{film.finish(display)})
  last(()=>{display.render(scene,camera)})
  assert.deepEqual(display.faults,[])
})
