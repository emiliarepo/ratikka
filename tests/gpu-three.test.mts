import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {REVISION} from 'three'
import {bePage,createCard} from './fixtures/gpu-card.mjs'

/** What src/render/gpu replaces or calls inside Three, and which file of ours does. */
const PRIVATE={
  'display.ts':['_getShadowNodes()','_renderObjects()','_beginPreCompile()','_finishPreCompile()','_updateCamera()','_nodes.nodeFrame.update()',
    '_nodes.needsRefresh()','_nodes.getOutputNode()','_nodes.getForRenderAsync()','_textures.get()','_textures.updateTexture()',
    'backend.device.destroy()','backend.createNodeBuilder()','backend.createRenderPipeline()','backend.destroyPipeline()'],
  'record.ts':['_currentRenderContext','_currentRenderBundle','_currentRenderObjectFunction','_handleObjectFunction','renderObject()','_renderObjectDirect()',
    '_nodes.updateBefore()','_nodes.updateForRender()','_nodes.updateAfter()','_geometries.updateForRender()','_bindings.updateForRender()',
    '_bindings.updateSharedForRender()','info.update()','backend.get()','backend.beginBundle()','backend.finishBundle()'],
  'forget.ts':['_objects.createRenderObject()','_bindings.get()','_bindings.getForRender()','_pipelines.getForRender()','_pipelines.get()','_pipelines.delete()',
    '_nodes.get()','_nodes.delete()'],
  'uploads.ts':['_attributes.get()','_attributes.update()'],
}
const advice='src/render/gpu relies on private parts of Three. After an upgrade read them again, run the checks in docs/webgpu.md, and only then change this test.'

test('Three is pinned to the version whose private parts we know',()=>{
  const {dependencies}=JSON.parse(readFileSync('package.json','utf8')) as {dependencies:Record<string,string>}
  assert.equal(dependencies.three,'0.187.0',advice)
  assert.equal(REVISION,'187',advice)
})

test('all private parts of Three that we use are there',async()=>{
  bePage()
  const card=createCard()
  card.plug()
  const {WebGPURenderer}=await import('three/webgpu'),display=new WebGPURenderer({canvas:card.canvas})
  await display.init()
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
