import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import type {Tile} from '../web/town/ground/spatial.js'
import {Batch,linePose} from '../web/render/mesh.js'
import {leonkatu,parkedBike} from '../web/town/places/leonkatu/index.js'

test('Leonkatu street details reuse the near street batches',()=>{
  let count=0
  for(const [i,k] of [[8,-11],[9,-11],[9,-10],[9,-12]]){
    const tile:Tile={version:1,i,k,edgePixels:null,buildings:[],plants:[],props:[],key:i+'_'+k,x:i*192,z:k*192,dim:194,factor:1,
      h:new Int16Array(193**2).fill(320),ground:new Uint8Array(194**2),
      blocked:new Uint8Array(4657),walls:[]}
    const props=new Batch(),paint=new Batch(),root=new Group()
    leonkatu(tile,1,root,props,paint)
    assert.equal(paint.i.length,0)
    leonkatu(tile,0,root,props,paint)
    assert.ok(paint.p.every(Number.isFinite))
    for(let n=1;n<paint.p.length;n+=3)assert.ok(paint.p[n]>3.2&&paint.p[n]<3.24)
    count+=paint.i.length/3
  }
  assert.ok(count>500&&count<1600)
})

test('one parked bike per mapped stand row at full detail',()=>{
  const props=new Batch(),p=linePose(1885,3.2,-1780,.2)
  for(const id of ['n5918571991','w996936990-row-0','w996936990-row-2'])parkedBike(p,props,id)
  assert.equal(props.i.length,0)
  parkedBike(p,props,'w996936990-row-1')
  assert.ok(props.p.every(Number.isFinite))
  assert.ok(props.i.length>0&&props.i.length/3<550)
})
