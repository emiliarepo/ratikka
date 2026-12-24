import assert from 'node:assert/strict'
import test from 'node:test'
import {Mesh,MeshPhongMaterial,ShaderLib,UniformsUtils,type BufferGeometry,type Material,type Object3D} from 'three'
import {createTram} from '../web/vehicles/artic/index.js'
import {createX34} from '../web/vehicles/x34/index.js'
import {createValmet} from '../web/vehicles/valmet/index.js'
import {createTram as createSparakoff} from '../web/vehicles/sparakoff/index.js'
import {createTrain} from '../web/vehicles/commuter/index.js'
import {SALOON} from '../web/vehicles/commuter/finish.js'
import {PANE} from '../web/vehicles/saloon/glass.js'

const noop=()=>{}
Object.defineProperty(globalThis,'document',{configurable:true,value:{
  createElement:()=>({getContext:()=>new Proxy({createLinearGradient:()=>({addColorStop:noop})},{
    get:(target,key)=>Reflect.get(target,key)??noop,
  })}),
}})

const meshes=(root:Object3D)=>{
  const out:Mesh<BufferGeometry,Material>[]=[]
  root.traverse(o=>{if(o instanceof Mesh)out.push(o)})
  return out
}
const codes=(root:Object3D)=>meshes(root).flatMap(m=>Array.from(m.geometry.attributes.surfaceId?.array??[]))
/** The fragment shader as the game changes it. */
function shaderOf(material:Material){
  const {vertexShader,fragmentShader,uniforms}=ShaderLib.phong
  const shader={vertexShader,fragmentShader,uniforms:UniformsUtils.clone(uniforms)} as unknown as Parameters<Material['onBeforeCompile']>[0]
  material.onBeforeCompile(shader,undefined as never)
  return shader
}
const trams={
  x54:(detail:'low'|'high')=>createTram({detail}),
  x34:(detail:'low'|'high')=>createX34({detail,number:410}),
  valmet:(detail:'low'|'high')=>createValmet({detail,number:80}),
}

for(const [name,make] of Object.entries(trams))test(`the light ${name} shows a lit saloon in its windows, at no extra draw`,()=>{
  const near=make('high'),light=make('low')
  try{
    const panes=codes(light.group).filter(c=>c===PANE).length
    assert.ok(panes>=100,`${panes} corners of glass`)
    assert.equal(codes(near.group).filter(c=>c===PANE).length,0,'real glass is see-through')
    // The panes stay in the paint, so the light model has no mesh of glass.
    assert.equal(meshes(light.group).filter(m=>m.name==='glass').length,0)
    const paint=meshes(light.group).find(m=>m.name==='paint')!.material
    const shader=shaderOf(paint)
    assert.match(shader.fragmentShader,/vSurface > 5\.5[\s\S]*saloon\(/)
    // The lamps come on with the night, by the same value as those of the near model.
    light.update({night:1})
    near.update({night:1})
    const other=shaderOf(meshes(near.group).find(m=>m.name==='paint')!.material)
    assert.ok(Number(shader.uniforms.daylight.value)<.1)
    assert.equal(shader.uniforms.daylight.value,other.uniforms.daylight.value)
    // One program serves both models, so none is compiled when a tram comes near.
    assert.equal(shader.fragmentShader,other.fragmentShader)
  }finally{
    near.dispose()
    light.dispose()
  }
})

test('the light pub tram shows its lamps too',()=>{
  const car=createSparakoff({detail:'low'})
  const glass=meshes(car.group).find(m=>m.name==='glass')?.material
  assert.ok(glass instanceof MeshPhongMaterial)
  const shader=shaderOf(glass)
  assert.match(shader.fragmentShader,/saloon\(/)
  car.update({night:1})
  assert.equal(shader.uniforms.pubNight.value,1)
  car.dispose()
})

for(const stock of ['sm5','sm7'] as const)for(const detail of [0,1])test(`the door windows of the ${stock} are lit like those beside them, detail ${detail}`,()=>{
  const train=createTrain({stock,detail})
  const glazed=meshes(train.group).filter(m=>Array.from(m.geometry.attributes.finishId?.array??[]).includes(SALOON))
  // The body has the windows of the saloon, and the leaves of the doors those of the doors.
  assert.ok(glazed.length>1,`${glazed.length} parts with lit windows`)
  train.dispose()
})
