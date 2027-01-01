import assert from 'node:assert/strict'
import {test} from 'node:test'
import {sameOrder,type Books} from '../web/render/gpu/same-order.js'

const block=(...of:[name:string,id:number,type?:string][])=>({bindings:[{isNodeUniformsGroup:true,uniforms:of.map(([name,id,type='vec3'])=>({nodeUniform:{name,type,node:{id}}}))}]})
const names=(group:ReturnType<typeof block>)=>group.bindings[0].uniforms.map(u=>u.nodeUniform.name)
/** Sorts by age and keeps the first block of each kind, as Three does. */
const three=()=>{
  const kept=new Map<string,ReturnType<typeof block>>()
  const books={getSharedBindGroup(group:ReturnType<typeof block>){
    const {uniforms}=group.bindings[0],key=uniforms.sort((a,b)=>a.nodeUniform.node.id-b.nodeUniform.node.id).map(u=>u.nodeUniform.node.id).join()
    if(!kept.has(key))kept.set(key,group)
    kept.get(key)!.bindings[0].uniforms.sort((a,b)=>a.nodeUniform.node.id-b.nodeUniform.node.id)
    return kept.get(key)!
  }}
  sameOrder(books as unknown as Books)
  return books
}

test('a shader lists its numbers alike, whichever of the camera was asked for first',()=>{
  const one=block(['nodeUniform4',7],['cameraPosition',90],['cameraViewMatrix',91],['nodeUniform2',3]),other=block(['cameraPosition',95],['nodeUniform4',7],['nodeUniform2',3],['cameraViewMatrix',60])
  three().getSharedBindGroup(one)
  three().getSharedBindGroup(other)
  assert.deepEqual(names(one),['nodeUniform2','nodeUniform4','cameraPosition','cameraViewMatrix'])
  assert.deepEqual(names(other),names(one))
})

test('numbers of different kinds keep their order, whichever was made first',()=>{
  const one=block(['nodeUniform1',7,'vec2'],['nodeUniform2',8,'float']),other=block(['nodeUniform1',9,'vec2'],['nodeUniform2',8,'float'])
  three().getSharedBindGroup(one)
  three().getSharedBindGroup(other)
  assert.deepEqual(names(one),['nodeUniform2','nodeUniform1'])
  assert.deepEqual(names(other),names(one))
})

test('a block that two shaders share keeps the order in which its buffer was laid out',()=>{
  const books=three(),first=block(['cameraPosition',5],['nodeUniform0',9]),second=block(['nodeUniform0',9],['cameraPosition',5])
  assert.equal(books.getSharedBindGroup(first),first)
  assert.equal(books.getSharedBindGroup(second),first)
  assert.deepEqual(names(first),['nodeUniform0','cameraPosition'])
  assert.deepEqual(names(second),names(first))
})
