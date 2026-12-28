import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'

// Three's own sums, taken before ours stand in for them.
const box=T.Box3.prototype.setFromBufferAttribute
const {computeBoundingSphere:sphere,computeVertexNormals:normals}=T.BufferGeometry.prototype
await import('../web/render/measures.js')

let seed=7
const random=()=>(seed=Math.imul(seed,1103515245)+12345&0x7fffffff)/0x7fffffff
// Whole numbers give flat and empty triangles, and zeros of both signs.
const numbers=(n:number,scale:number,whole=false)=>Float32Array.from({length:n},()=>{
  const v=(random()-.5)*scale
  return whole?Math.round(v):v
})
const shape=(list:T.BufferAttribute|T.InterleavedBufferAttribute,index?:number[])=>{
  const g=new T.BufferGeometry()
  g.setAttribute('position',list)
  if(index)g.setIndex(index)
  return g
}
const corners=(n:number,of:number)=>Array.from({length:n},()=>Math.floor(random()*of))
const cases:[string,()=>T.BufferGeometry][]=[
  ['triangles of their own',()=>shape(new T.BufferAttribute(numbers(2700,300),3))],
  ['shared corners',()=>shape(new T.BufferAttribute(numbers(900,300),3),corners(3000,300))],
  ['flat and empty triangles',()=>shape(new T.BufferAttribute(numbers(900,4,true),3),corners(3000,300))],
  ['flat triangles of their own',()=>shape(new T.BufferAttribute(numbers(2700,4,true),3))],
  ['no corners',()=>shape(new T.BufferAttribute(new Float32Array(),3))],
  ['small whole numbers',()=>shape(new T.BufferAttribute(Int16Array.from(numbers(900,60000,true)),3,true),corners(600,300))],
  ['one list for several things',()=>shape(new T.InterleavedBufferAttribute(new T.InterleavedBuffer(numbers(1500,90),5),3,1),corners(600,300))],
]
const bits=(...n:number[])=>Array.from(new BigUint64Array(Float64Array.from(n).buffer))

for(const [name,make] of cases)test('measures '+name+' as Three does',()=>{
  const ours=make(),theirs=ours.clone()
  ours.computeVertexNormals()
  normals.call(theirs)
  const a=ours.attributes.normal.array,b=theirs.attributes.normal.array
  assert.deepEqual(new Uint8Array(a.buffer),new Uint8Array(b.buffer))
  ours.computeBoundingSphere()
  sphere.call(theirs)
  const s=ours.boundingSphere,t=theirs.boundingSphere
  assert.ok(s&&t)
  assert.deepEqual(bits(...s.center,s.radius),bits(...t.center,t.radius))
  ours.computeBoundingBox()
  const own=ours.boundingBox,their=new T.Box3()
  const list=theirs.attributes.position
  Reflect.apply(box,their,[list])
  assert.ok(own)
  assert.deepEqual(bits(...own.min,...own.max),bits(...their.min,...their.max))
})
