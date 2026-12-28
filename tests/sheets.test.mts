import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {drawnPicture,shrunk} from '../web/render/drawn.js'
import {Sheets} from '../web/render/gpu/sheets.js'

/** A card, and an eye that rides along x past a sign three metres wide at the origin. */
function street(width=1024,y=0,shop=false){
  const names={matchMedia:()=>({matches:true}),document:{createElement:()=>({width:300,height:150,getContext:()=>({drawImage(){}})})}}
  for(const [name,value] of Object.entries(names))Object.defineProperty(globalThis,name,{configurable:true,value})
  let now=0
  const map=drawnPicture(width,width,function*(){yield})
  const sign=new T.Mesh(new T.PlaneGeometry(3,3),Object.assign(new T.MeshBasicMaterial(),shop?{sheet:map}:{map})),card=new Set<T.Texture>(),sent:boolean[]=[]
  sign.position.y=y
  sign.updateMatrixWorld()
  const camera=new T.PerspectiveCamera(60,1,.1,1000),send=()=>{card.add(map);sent.push(shrunk(map).small)}
  const sheets=new Sheets({holds:m=>card.has(m),has:m=>card.has(m),renew:send,height:()=>1000},()=>now)
  const at=(x:number)=>{camera.position.x=x;camera.updateMatrixWorld()}
  return {sheets,card,sent,
    first(x:number){at(x);sheets.meet(sign,camera);send()},
    ride(x:number,seconds:number,above=0){
      at(x)
      for(let i=0;i<seconds*60;i++){now+=1000/60;sheets.step(camera,above);sheets.drawn([{object:sign,material:sign.material}])}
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
