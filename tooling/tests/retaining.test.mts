import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {createQuays} from '../web/quays/index.js'

// Runs south with the higher ground east of it, then turns.
const wall=[1,[10,20,3.6,7.12, 10,30,3.6,7.12, 14,36,3.8,7.3]]
const mesh=(tile:unknown,level=0)=>{
  const kit=createQuays(),root=kit.makeTile(tile,level)
  const found=root?.getObjectByName('Waterfront masonry')
  assert(found instanceof T.Mesh&&found.geometry instanceof T.BufferGeometry)
  return found.geometry
}

test('a retaining wall is one closed body in front of its line',()=>{
  const g=mesh({retaining:[wall]}),{position:p,quay}=g.attributes
  const straight=Array.from({length:p.count},(_,i)=>i).filter(i=>p.getZ(i)<20.01)
  const x=straight.map(i=>p.getX(i)),y=straight.map(i=>p.getY(i))
  assert(Math.abs(Math.min(...x)-9.64)<1e-4&&Math.abs(Math.max(...x)-10.3)<1e-4)
  assert(Math.abs(Math.max(...y)-7.12)<1e-4&&Math.abs(Math.min(...y)-3.6)<1e-4)
  // One finish for the face, and the coping on top.
  assert.deepEqual([...new Set(Array.from({length:quay.count},(_,i)=>quay.getZ(i)))].sort(),[1,2])
  g.computeVertexNormals()
  for(let i=0;i<p.count;i++)assert(Number.isFinite(p.getX(i)+g.attributes.normal.getX(i)))
})

test('a distant wall keeps its face and top with fewer triangles',()=>{
  const near=mesh({retaining:[wall]}),far=mesh({retaining:[wall]},2)
  assert(far.index&&near.index)
  assert.equal(far.index.count,2*2*6)
  assert(far.index.count<near.index.count/2)
})

test('a tile without walls or quays draws nothing, and a bad row is refused',()=>{
  const kit=createQuays()
  assert.equal(kit.makeTile({},0),null)
  assert.equal(kit.makeTile({quays:[],retaining:[]},0),null)
  assert.throws(()=>kit.makeTile({retaining:[[0,[1,2,3]]]},0))
})
