import './fixtures/halves.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BufferAttribute,BufferGeometry,Mesh,MeshBasicMaterial,REVISION} from 'three'
import {packStationLighting} from '../web/render/packed.js'
import {keepNarrow,type Widening} from '../web/render/gpu/uploads.js'
import {bePage,createCard} from './fixtures/gpu-card.mjs'

/** What src/render/gpu replaces or calls inside Three, and which file of ours does. */
const PRIVATE={
  'display.ts':['_getShadowNodes()','_renderObjects()','_precompilationState','_updateCamera()','_nodes.nodeFrame.update()',
    '_nodes.needsRefresh()','_pipelines.isReady()','_pipelines.get()','_nodes.getOutputNode()','_textures.get()','_textures.updateTexture()',
    'backend.device.destroy()','backend.get()','backend.createNodeBuilder()','backend.createRenderPipeline()','backend.destroyPipeline()'],
  'record.ts':['_currentRenderContext','_currentRenderBundle','_currentRenderObjectFunction','_handleObjectFunction','renderObject()','_renderObjectDirect()',
    '_nodes.updateBefore()','_nodes.updateForRender()','_nodes.updateAfter()','_geometries.updateForRender()','_bindings.updateForRender()',
    '_bindings.updateSharedForRender()','info.update()','backend.get()','backend.beginBundle()','backend.finishBundle()'],
  'forget.ts':['_objects.createRenderObject()','_bindings.get()','_bindings.getForRender()','_pipelines.getForRender()','_pipelines.get()','_pipelines.delete()',
    '_nodes.get()','_nodes.delete()','_geometries.has()','_geometries.get()'],
  'mipmaps.ts':['backend.textureUtils._getPassUtils()'],
  'idle.ts':['_geometries.has()','_textures.has()','_textures.get()'],
  'uploads.ts':['_attributes.get()','_attributes.update()','backend.attributeUtils.createAttribute()','backend.bindingUtils.updateBinding()'],
  'moved.ts':['_renderObjectDirect()','_objects.get()','_currentRenderContext','_currentRenderBundle','_currentSourceMaterial','_nodes.nodeFrame.renderId',
    '_nodes.needsRefresh()','_nodes.getNodeFrameForRender()','_nodes.nodeFrame.updateNode()','_attributes.disposeVersion','_attributes.update()','_textures.get()',
    'backend.draw()','backend.updateBinding()'],
}
const advice='src/render/gpu relies on private parts of Three. After an upgrade read them again, run the checks in docs/webgpu.md, and only then change this test.'

test('Three is pinned to the version whose private parts we know',()=>{
  const {dependencies}=JSON.parse(readFileSync('package.json','utf8')) as {dependencies:Record<string,string>}
  assert.equal(dependencies.three,'0.188.0',advice)
  assert.equal(REVISION,'188',advice)
})

async function start(){
  bePage()
  const card=createCard()
  card.plug()
  const {WebGPURenderer}=await import('three/webgpu'),display=new WebGPURenderer({canvas:card.canvas})
  await display.init()
  return display
}

test('all private parts of Three that we use are there',async()=>{
  const display=await start()
  const missing=Object.entries(PRIVATE).flatMap(([file,names])=>names.filter(name=>{
    const call=name.endsWith('()'),steps=name.replace('()','').split('.')
    let at:unknown=display
    for(const step of steps){
      if(at===null||typeof at!=='object'||!(step in at))return true
      at=(at as Record<string,unknown>)[step]
    }
    return call&&typeof at!=='function'
  }).map(name=>file+' needs '+name))
  assert.deepEqual(missing,[],advice)
})

test('the packed light of a station reaches WebGPU as half floats',async()=>{
  const display=await start(),geometry=new BufferGeometry()
  geometry.setAttribute('color',new BufferAttribute(new Float32Array(3*600).fill(.5),3))
  packStationLighting(new Mesh(geometry,new MeshBasicMaterial()))
  const {attributeUtils}=display.backend as unknown as {attributeUtils:{createAttribute(a:object,use:number):void;_getVertexFormat(a:object):string}},{color}=geometry.attributes
  attributeUtils.createAttribute(color,32)
  assert.equal(color.array.constructor.name,'Float16Array')
  assert.equal(attributeUtils._getVertexFormat(color),'float16x4')
})

test('a browser without half floats keeps the light of a station as it is',()=>{
  const geometry=new BufferGeometry(),light=new BufferAttribute(new Float32Array(3*600).fill(.5),3)
  geometry.setAttribute('color',light)
  const own=globalThis.Float16Array
  Reflect.deleteProperty(globalThis,'Float16Array')
  try{packStationLighting(new Mesh(geometry,new MeshBasicMaterial()))}
  finally{Object.assign(globalThis,{Float16Array:own})}
  assert.equal(geometry.attributes.color,light)
})

test('small whole numbers stay small when they fill four bytes, and the shader still reads whole numbers',async()=>{
  const display=await start(),backend=display.backend as unknown as Widening&{attributeUtils:{_getVertexFormat(a:object):string}},{attributeUtils}=backend
  keepNarrow(backend)
  const sent=(list:BufferAttribute)=>{
    attributeUtils.createAttribute(list,32)
    return [list.array.constructor.name,attributeUtils._getVertexFormat(list),list.normalized]
  }
  assert.deepEqual(sent(new BufferAttribute(new Int16Array(8),4)),['Int16Array','sint16x4',false])
  assert.deepEqual(sent(new BufferAttribute(new Uint16Array(8),4)),['Uint16Array','uint16x4',false])
  // One number for each vertex does not fill four bytes.
  assert.deepEqual(sent(new BufferAttribute(new Uint8Array(8),1)),['Uint32Array','uint32',false])
})
