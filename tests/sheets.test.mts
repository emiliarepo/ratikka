import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {drawnPicture,shrunk} from '../web/render/drawn.js'
import {Sheets,measure} from '../web/render/gpu/sheets.js'
import {chill,isPacked} from '../web/render/cold.js'

/** A card, and an eye that rides along x past a sign three metres wide at the origin. */
function street(width=1024,y=0,shop=false){
  const names={matchMedia:()=>({matches:true}),document:{createElement:()=>({width:300,height:150,getContext:()=>({drawImage(){}})})}}
  for(const [name,value] of Object.entries(names))Object.defineProperty(globalThis,name,{configurable:true,value})
  let now=0
  const full={now:false}
  const map=drawnPicture(width,width,function*(){yield})
  const sign=new T.Mesh(new T.PlaneGeometry(3,3),Object.assign(new T.MeshBasicMaterial(),shop?{sheet:map}:{map})),card=new Set<T.Texture>(),sent:number[]=[]
  sign.position.y=y
  sign.updateMatrixWorld()
  const camera=new T.PerspectiveCamera(60,1,.1,1000),send=()=>{card.add(map);sent.push(shrunk(map).halvings)}
  const sheets=new Sheets({holds:m=>card.has(m),has:m=>card.has(m),renew:send,height:()=>1000,waits:()=>full.now},()=>now)
  const at=(x:number)=>{camera.position.x=x;camera.updateMatrixWorld()}
  return {sheets,card,sent,full,
    first(x:number){at(x);sheets.meet(sign,camera);send()},
    ride(x:number,seconds:number,above=0,speed=0){
      for(let i=0;i<seconds*60;i++){
        at(x-speed*i/60)
        now+=1000/60
        sheets.step(camera,above)
        sheets.drawn([{object:sign,material:sign.material}])
      }
    }}
}

test('a sheet is small from afar, half on the way there, in full close by, and small again some time after',()=>{
  const g=street()
  g.first(200)
  assert.deepEqual(g.sent,[2])
  g.ride(100,5)
  assert.deepEqual(g.sent,[2])
  // The picture shows as many pixels of a sign as the smallest sheet has at 4 x 866 / 341 = 10 m, and as the one of half the size at 5 m.
  g.ride(20,1)
  assert.deepEqual(g.sent,[2,1],'before it shows')
  g.ride(8,1)
  assert.deepEqual(g.sent,[2,1,0])
  g.ride(20,60)
  assert.deepEqual(g.sent,[2,1,0],'not to and fro')
  g.ride(28,15)
  assert.deepEqual(g.sent,[2,1,0,1])
  g.ride(100,5)
  assert.deepEqual(g.sent,[2,1,0,1])
  g.ride(100,10)
  assert.deepEqual(g.sent,[2,1,0,1,2])
})

test('a tram at speed asks for a sheet sooner than somebody who walks',()=>{
  const [tram,walker]=[14,1.4].map(speed=>{
    const g=street()
    g.first(60)
    // Both come as near as 15 m.
    g.ride(15+speed*3,3,0,speed)
    return g.sent
  })
  assert.deepEqual(tram,[2,1,0])
  assert.deepEqual(walker,[2,1])
})

test('one that is near when it is first sent is sent in full, and a little one always',()=>{
  const near=street(),little=street(256)
  near.first(10)
  little.first(300)
  for(const g of [near,little]){
    g.ride(10,20)
    assert.deepEqual(g.sent,[0])
  }
  little.ride(300,20)
  assert.deepEqual(little.sent,[0])
})

test('a hall under the rails stays small for the tram above it, and not for somebody on foot',()=>{
  const g=street(1024,-12)
  g.first(200)
  g.ride(3,20,2.5)
  assert.deepEqual(g.sent,[2])
  g.ride(3,1)
  assert.deepEqual(g.sent,[2,1])
})

test('a sheet that is no longer on the card is forgotten',()=>{
  const g=street()
  g.first(200)
  g.card.clear()
  g.ride(200,1)
  g.sheets.drawn([])
  g.ride(5,0)
  assert.deepEqual(g.sent,[2])
})

test('the names of shops, which their material calls a sheet, are treated alike',()=>{
  const g=street(1024,0,true)
  g.first(200)
  g.ride(20,1)
  assert.deepEqual(g.sent,[2,1])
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

test('a sheet that has no room to be painted yet stays as it is, and comes as soon as there is',()=>{
  const g=street()
  g.first(200)
  g.full.now=true
  g.ride(8,3)
  assert.deepEqual(g.sent,[2])
  g.full.now=false
  g.ride(8,1)
  assert.deepEqual(g.sent,[2,0])
})
