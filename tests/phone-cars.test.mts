import test from 'node:test'
import assert from 'node:assert/strict'
import type {Object3D} from 'three'

// What a phone pays for a car that it rides in: thousands of triangles, and kB of meshes, of textures and of shaders.
// A phone that runs out of memory loses the whole picture, so these only ever go down.
type Costs=Record<string,readonly [number,number,number,number]>
const inside:Costs={
  x54:[124.1,5141,4596,173],x34:[72.1,3595,4596,171],valmet:[61.8,3132,5296,171],sparakoff:[46.5,2672,8070,111],
  M300:[159.4,8625,3774,183],M200:[160.2,8579,3861,183],M100:[175.1,8804,3206,183],
  sm2:[91.7,6454,6080,125],sm4:[96.9,6901,6431,125],sm5:[119.8,8797,7814,125],sm7:[125.9,10079,7104,125]}
// The street sees no driver's cab.
const outside:Costs={
  x54:[86.3,4453,2672,151],x34:[53.1,2907,2672,149],valmet:[51.6,2759,4272,153],sparakoff:[33.5,2191,6146,89],
  M300:[117.7,7849,2750,164],M200:[129.3,7997,2837,164],M100:[125.6,7885,2182,164]}

const noop=()=>{},brush:object=new Proxy({createLinearGradient:()=>({addColorStop:noop}),measureText:()=>({width:1})},{get:(own,key)=>Reflect.get(own,key)??noop,set:()=>true})
Object.defineProperty(globalThis,'document',{configurable:true,writable:true,value:{createElement:()=>({getContext:()=>brush,width:0,height:0})}})
Object.defineProperty(globalThis,'matchMedia',{configurable:true,writable:true,value:(about:string)=>({matches:about.includes('coarse'),addEventListener:noop})})
const canvases=globalThis.document
const {DirectionalLight,HemisphereLight,Mesh,PerspectiveCamera,Scene}=await import('three')
const {WebGPURenderer}=await import('three/webgpu')
const {bePage,createCard}=await import('./fixtures/gpu-card.mjs')
const {initialLevel}=await import('../web/render/levels.js')
const {createTram}=await import('../web/vehicles/artic/index.js'),{createX34}=await import('../web/vehicles/x34/index.js')
const {createValmet}=await import('../web/vehicles/valmet/index.js'),pub=await import('../web/vehicles/sparakoff/index.js')
const {createMetroTrain}=await import('../web/vehicles/m300/index.js'),{runningTrain}=await import('../web/vehicles/commuter/service.js')
const {trains}=await import('../web/vehicles/train-type.js'),{enter}=await import('../web/vehicles/desk/driver.js')

const cars:Record<string,()=>Object3D>={x54:()=>createTram().group,x34:()=>createX34().group,valmet:()=>createValmet({line:'2'}).group,sparakoff:()=>pub.createTram().group}
for(const stock of ['M300','M200','M100'] as const)cars[stock]=()=>createMetroTrain({stock}).group
for(const stock of Object.keys(trains) as (keyof typeof trains)[])cars[stock]=()=>{
  const train=runningTrain({line:'R',destination:'Helsinki',number:3,detail:'high'},stock)
  // A train has its rooms only once somebody has been inside.
  train.inside(true)
  return train.group
}

function meshes(car:Object3D){
  const lists=new Set<ArrayBufferView>()
  let triangles=0
  car.traverseVisible(o=>{
    if(!(o instanceof Mesh))return
    const {index,attributes,drawRange}=o.geometry
    for(const list of [index,...Object.values(attributes)])if(list)lists.add('data' in list?list.data.array:list.array)
    if(o.layers.mask)triangles+=Math.min(index?.count??attributes.position.count,drawRange.count)/3
  })
  return [triangles/1000,[...lists].reduce((sum,{byteLength})=>sum+byteLength,0)/1024]
}
async function drawn(car:Object3D){
  bePage()
  const card=createCard()
  card.plug()
  const device=await (await navigator.gpu.requestAdapter())!.requestDevice(),{createTexture,createShaderModule}=device
  let textures=0,shaders=0
  const display=new WebGPURenderer({canvas:card.canvas,device})
  await display.init()
  display.setSize(8,8,false)
  device.createTexture=how=>{
    const {width,height=1,depthOrArrayLayers=1}=how.size as GPUExtent3DDict,texel=how.format.includes('32float')?16:how.format.includes('16float')?8:4
    textures+=width*height*depthOrArrayLayers*texel
    return createTexture.call(device,how)
  }
  device.createShaderModule=how=>{
    shaders+=how.code.length
    return createShaderModule.call(device,how)
  }
  const scene=new Scene(),eye=new PerspectiveCamera(60,1,.1,500)
  eye.position.set(14,4,18)
  eye.lookAt(0,2,0)
  scene.add(car,new HemisphereLight(),new DirectionalLight())
  display.render(scene,eye)
  display.dispose()
  globalThis.document=canvases
  return [textures/1024,shaders/1024]
}

assert.ok(initialLevel.compact)
for(const [where,most] of Object.entries({inside,outside}))for(const [name,limit] of Object.entries(most))test(`a phone draws no more of the ${name} from ${where} than it did`,async()=>{
  const car=cars[name]()
  enter(where==='inside'?car:null)
  const cost=[...meshes(car),...await drawn(car)]
  for(const [i,what] of ['thousand triangles','kB of meshes','kB of textures','kB of shaders'].entries())
    assert.ok(cost[i]<=limit[i],`${name}: ${cost[i].toFixed(1)} ${what}, at most ${limit[i]}. All: ${cost.map(n=>n.toFixed(1)).join()}`)
})
