import test from 'node:test'
import assert from 'node:assert/strict'

const noop=()=>{},brush:object=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(own,key)=>Reflect.get(own,key)??noop,set:()=>true})
const page={createElement:()=>({getContext:()=>brush,width:64,height:64})}
Object.defineProperty(globalThis,'document',{configurable:true,writable:true,value:page})
Object.defineProperty(globalThis,'matchMedia',{configurable:true,writable:true,value:()=>({matches:false,addEventListener:noop})})
const {DirectionalLight,Mesh,PerspectiveCamera,PlaneGeometry,MeshLambertMaterial,Scene}=await import('three')
const {WebGPURenderer}=await import('three/webgpu')
const {bePage,createCard}=await import('./fixtures/gpu-card.mjs')
const {createFlora}=await import('../web/town/flora/index.js'),{skyUniforms}=await import('../web/render/weather.js')

test('no shader of a tree, near or far, asks for more than the sixteen inputs of a vertex',async()=>{
  const flora=createFlora(skyUniforms()),scene=new Scene(),eye=new PerspectiveCamera(60,1,.1,500),sun=new DirectionalLight()
  for(const level of [0,2] as const)for(const blend of [false,true,'small'] as const)scene.add(flora.makeTile([[0,0,-10,9,'birch',3]],level,blend))
  sun.castShadow=true
  sun.position.set(5,20,5)
  const ground=new Mesh(new PlaneGeometry(50,50),new MeshLambertMaterial())
  ground.receiveShadow=true
  scene.add(sun,ground)
  bePage()
  const card=createCard()
  card.plug()
  const device=await (await navigator.gpu.requestAdapter())!.requestDevice(),{createShaderModule}=device
  const asked:number[]=[]
  device.createShaderModule=how=>{
    const start=how.code.indexOf('fn main('),inputs=how.code.slice(start,how.code.indexOf('->',start))
    if(how.code.includes('@vertex'))asked.push(1+Math.max(-1,...[...inputs.matchAll(/@location\(\s*(\d+)\s*\)/g)].map(found=>Number(found[1]))))
    return createShaderModule.call(device,how)
  }
  const display=new WebGPURenderer({canvas:card.canvas,device})
  await display.init()
  display.shadowMap.enabled=true
  display.setSize(8,8,false)
  display.render(scene,eye)
  display.dispose()
  assert.ok(asked.length>5&&Math.max(...asked)>8,'the trees and their shadows are drawn')
  assert.ok(Math.max(...asked)<=16,`a vertex asks for ${Math.max(...asked)} inputs`)
})
