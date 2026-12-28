import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {drawnPicture,shrunk} from '../web/render/drawn.js'
import {Sheets,measure} from '../web/render/gpu/sheets.js'
import type {Steps} from '../web/core/works.js'
import {chill,isPacked} from '../web/render/cold.js'

/** A card, and an eye that rides along x past a sign three metres wide at the origin. */
function street(width=1024,y=0,shop=false,parts:()=>Steps=function*(){yield}){
  const names={matchMedia:()=>({matches:true}),document:{createElement:()=>({width:300,height:150,getContext:()=>({drawImage(){}})})}}
  for(const [name,value] of Object.entries(names))Object.defineProperty(globalThis,name,{configurable:true,value})
  let now=0
  const map=drawnPicture(width,width,parts)
  const sign=new T.Mesh(new T.PlaneGeometry(3,3),Object.assign(new T.MeshBasicMaterial(),shop?{sheet:map}:{map})),card=new Set<T.Texture>(),sent:boolean[]=[]
  sign.position.y=y
  sign.updateMatrixWorld()
  const camera=new T.PerspectiveCamera(60,1,.1,1000),send=()=>{card.add(map);sent.push(shrunk(map).small)}
  const sheets=new Sheets({holds:m=>card.has(m),has:m=>card.has(m),renew:send,height:()=>1000},()=>now)
  const at=(x:number)=>{camera.position.x=x;camera.updateMatrixWorld()}
  return {sheets,card,sent,
    first(x:number){at(x);sheets.meet(sign,camera);send()},
    ride(x:number,seconds:number,above=0,covered=false){
      at(x)
      for(let i=0;i<seconds*60;i++){now+=1000/60;sheets.step(camera,above,()=>covered);sheets.drawn([{object:sign,material:sign.material}])}
    }}
}

test('a sheet is small from afar, in full on the way there, and small again some time after',()=>{
  const g=street()
  g.first(200)
  assert.deepEqual(g.sent,[true])
  g.ride(100,5)
  assert.deepEqual(g.sent,[true])
  // At this distance the picture shows as many pixels of a sign as the small sheet has: 4 x 866 / 341 = 10 m.
  g.ride(20,1)
  assert.deepEqual(g.sent,[true,false],'before it shows')
  g.ride(30,60)
  assert.deepEqual(g.sent,[true,false],'not to and fro')
  g.ride(100,5)
  assert.deepEqual(g.sent,[true,false])
  g.ride(100,10)
  assert.deepEqual(g.sent,[true,false,true])
})

test('one that is near when it is first sent is sent in full, and a little one always',()=>{
  const near=street(),little=street(256)
  near.first(10)
  little.first(300)
  for(const g of [near,little]){
    g.ride(10,20)
    assert.deepEqual(g.sent,[false])
  }
  little.ride(300,20)
  assert.deepEqual(little.sent,[false])
})

test('a hall under the rails stays small for the tram above it, and not for somebody on foot',()=>{
  const g=street(1024,-12)
  g.first(200)
  g.ride(3,20,2.5)
  assert.deepEqual(g.sent,[true])
  g.ride(3,1)
  assert.deepEqual(g.sent,[true,false])
})

test('what the street covers stays small for a tram beside it, and is full for somebody who walks up to it',()=>{
  const g=street(1024,-3)
  g.first(200)
  g.ride(8,20,2.5)
  assert.deepEqual(g.sent,[true,false],'a sign in the open is wanted in full')
  const hall=street(1024,-3)
  hall.first(200)
  hall.ride(8,20,2.5,true)
  assert.deepEqual(hall.sent,[true])
  hall.ride(8,1)
  assert.deepEqual(hall.sent,[true,false])
})

test('a painter that waits gets one frame for each part',()=>{
  let done=0
  const g=street(1024,0,false,function*(){for(let i=0;i<20;i++){done++;yield 'wait'}})
  g.first(200)
  g.ride(20,.25)
  assert.ok(done>0&&done<15)
  assert.deepEqual(g.sent,[true])
  g.ride(20,1)
  assert.deepEqual([done,g.sent],[20,[true,false]])
})

test('a sheet that is no longer on the card is forgotten',()=>{
  const g=street()
  g.first(200)
  g.card.clear()
  g.ride(200,1)
  g.sheets.drawn([])
  g.ride(5,0)
  assert.deepEqual(g.sent,[true])
})

test('the names of shops, which their material calls a sheet, are treated alike',()=>{
  const g=street(1024,0,true)
  g.first(200)
  g.ride(20,1)
  assert.deepEqual(g.sent,[true,false])
})

test('shapes that rest packed are measured all the same, and go on resting',()=>{
  const plain=new T.PlaneGeometry(120,30,80,20).translate(-40,7,3),packed=plain.clone()
  const lists=[packed.attributes.position,packed.attributes.uv,packed.index!].map(list=>list as T.BufferAttribute)
  for(const list of lists)chill(list,list===packed.index)
  assert.ok(lists.some(isPacked))
  const resting=lists.map(isPacked),cubes=measure(plain,1024,512)
  assert.ok(cubes.length>50)
  assert.ok(cubes.every(({min,max,sharp})=>min.x<max.x&&max.x-min.x<9&&Math.abs(sharp-1024/120)<20))
  assert.deepEqual(measure(packed,1024,512),cubes)
  assert.deepEqual(measure(plain.toNonIndexed(),1024,512),cubes)
  assert.deepEqual(lists.map(isPacked),resting)
})

test('a shape with two pictures is measured once for each, not at every look',()=>{
  const {sheets,first}=street(),shape=new T.PlaneGeometry(3,3),card=[0,1].map(()=>drawnPicture(1024,1024,function*(){yield}))
  first(200)
  const wall=new T.Mesh(shape,card.map(map=>new T.MeshBasicMaterial({map}))),camera=new T.PerspectiveCamera(60,1,.1,1000)
  camera.position.x=100
  camera.updateMatrixWorld()
  let reads=0
  const {uv}=shape.attributes
  Object.defineProperty(shape.attributes,'uv',{get(){reads++;return uv}})
  sheets.meet(wall,camera)
  const once=reads
  assert.ok(once)
  for(let i=0;i<20;i++)sheets.meet(wall,camera)
  assert.equal(reads,once)
})
