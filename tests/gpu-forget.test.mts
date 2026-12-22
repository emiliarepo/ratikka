import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,MeshBasicMaterial,type BufferGeometry,type Material} from 'three'
import {forgetWithShape,type Records} from '../web/render/gpu/forget.js'

/** Three's books, as far as they count who still uses a shader. */
function setup(){
  const own=()=>{
    const kept=new WeakMap<object,Record<string,unknown>>()
    return {get(of:object){let o=kept.get(of);if(!o)kept.set(of,o={});return o},delete(of:object){kept.delete(of)}}
  }
  const pipelines=own(),nodes=own(),alive=new Set<object>(),gone:object[]=[]
  const shader={usedTimes:0,vertexProgram:{usedTimes:0},fragmentProgram:{usedTimes:0}},state={usedTimes:0}
  const release=(of:object)=>{
    if(pipelines.get(of).pipeline)for(const used of [shader,shader.vertexProgram,shader.fragmentProgram])used.usedTimes--
    pipelines.delete(of)
  }
  const objects={createRenderObject(geometry:BufferGeometry,material:Material,drawn:boolean){
    const record={geometry,material,_sourceMaterial:null,_bindings:null,initialCacheKey:1,onGeometryDispose(){},
      dispose(){alive.delete(record);release(record);if(nodes.get(record).nodeBuilderState)state.usedTimes--;nodes.delete(record)}}
    alive.add(record)
    if(drawn){
      pipelines.get(record).pipeline=shader
      nodes.get(record).nodeBuilderState=state
      for(const used of [shader,shader.vertexProgram,shader.fragmentProgram,state])used.usedTimes++
    }
    return record
  }}
  const books={_objects:objects,_pipelines:{get:pipelines.get,delete:release},
    _nodes:{get:nodes.get,delete(of:object){if(nodes.get(of).nodeBuilderState)state.usedTimes--;nodes.delete(of)}}}
  forgetWithShape(books as unknown as Records,record=>gone.push(record))
  return {objects,alive,gone,shader,state}
}

test('a tile that goes takes its record along, and leaves its shader for the next tile',()=>{
  const {objects,alive,gone,shader,state}=setup(),material=new MeshBasicMaterial()
  for(let tile=0;tile<20;tile++){
    const geometry=new BoxGeometry()
    objects.createRenderObject(geometry,material,true)
    geometry.dispose()
  }
  assert.equal(alive.size,0)
  assert.equal(gone.length,20)
  assert.equal(shader.usedTimes,1)
  material.dispose()
  assert.equal(shader.usedTimes,0)
  assert.equal(state.usedTimes,0)
})

test('a shape that was never drawn goes without a shader',()=>{
  const {objects,alive,shader}=setup(),geometry=new BoxGeometry()
  objects.createRenderObject(geometry,new MeshBasicMaterial(),false)
  geometry.dispose()
  assert.equal(alive.size,0)
  assert.equal(shader.usedTimes,0)
})
