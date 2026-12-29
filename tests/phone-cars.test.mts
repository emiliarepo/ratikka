import test from 'node:test'
import assert from 'node:assert/strict'
import type {Object3D} from 'three'

// What a phone pays for a car: thousands of triangles, kB of meshes, of textures and of shaders, and how many fragment
// shaders. A phone that runs out of memory loses the whole picture, so these only ever go down.
type Cost=readonly [triangles:number,meshes:number,textures:number,shaders:number,programs:number]
// The street sees no driver's cab.
type Costs=Record<string,Cost>
const inside:Costs={
  x54:[119.8,5083,4596,141,10],x34:[71.8,3588,4596,139,10],valmet:[61.8,3132,5296,139,10],sparakoff:[46.5,2672,8070,77,10],
  M300:[159.4,8625,3774,145,10],M200:[160.2,8579,3861,145,10],M100:[175.1,8804,3206,145,10],
  sm2:[91.7,6454,6080,102,9],sm4:[96.9,6901,6431,102,9],sm5:[119.8,8797,7814,102,9],sm7:[125.9,10079,7104,102,9]}
const outside:Costs={
  x54:[82.4,4402,2672,120,8],x34:[53.1,2907,2672,118,8],valmet:[51.6,2759,4272,122,9],sparakoff:[33.5,2191,6146,56,8],
  M300:[117.7,7849,2750,126,9],M200:[129.3,7997,2837,126,9],M100:[125.6,7885,2182,126,9]}
const afar:Costs={
  x54:[16.6,1047,1136,79,5],x34:[10.4,697,1136,79,5],valmet:[6.5,400,1136,80,6],sparakoff:[3.1,219,2050,34,6],
  M300:[28,2005,2564,33,5],M200:[13.6,972,1762,33,5],M100:[13.4,960,1762,33,5],
  sm2:[6,628,2052,20,3],sm4:[7.1,741,2052,20,3],sm5:[10.6,1091,2052,20,3],sm7:[8.3,847,2052,20,3]}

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

type Cars=Record<string,(far:boolean)=>Object3D>
const detail=(far:boolean)=>far?'low':'high'
const cars:Cars={x54:far=>createTram({detail:detail(far)}).group,x34:far=>createX34({detail:detail(far)}).group,
  valmet:far=>createValmet({line:'2',detail:detail(far)}).group,sparakoff:far=>pub.createTram({detail:detail(far)}).group}
for(const stock of ['M300','M200','M100'] as const)cars[stock]=far=>createMetroTrain({stock,detail:far?'far':'near'}).group
for(const stock of Object.keys(trains) as (keyof typeof trains)[])cars[stock]=far=>{
  const train=runningTrain({line:'R',destination:'Helsinki',number:3,detail:detail(far)},stock)
  // A train has its rooms only once somebody has been inside.
  if(!far)train.inside(true)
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
  let textures=0,shaders=0,programs=0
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
    programs+=Number(how.code.includes('@fragment'))
    return createShaderModule.call(device,how)
  }
  const scene=new Scene(),eye=new PerspectiveCamera(60,1,.1,500)
  eye.position.set(14,4,18)
  eye.lookAt(0,2,0)
  scene.add(car,new HemisphereLight(),new DirectionalLight())
  display.render(scene,eye)
  display.dispose()
  globalThis.document=canvases
  return [textures/1024,shaders/1024,programs]
}

assert.ok(initialLevel.compact)
for(const [where,most] of Object.entries({inside,outside,afar}))for(const [name,limit] of Object.entries(most))test(`a phone draws no more of the ${name} from ${where} than it did`,async()=>{
  const car=cars[name](where==='afar')
  enter(where==='inside'?car:null)
  const cost=[...meshes(car),...await drawn(car)]
  for(const [i,what] of ['thousand triangles','kB of meshes','kB of textures','kB of shaders','fragment shaders'].entries())
    assert.ok(cost[i]<=limit[i],`${name}: ${cost[i].toFixed(1)} ${what}, at most ${limit[i]}. All: ${cost.map(n=>n.toFixed(1)).join()}`)
})
