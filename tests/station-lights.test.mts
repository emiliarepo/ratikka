import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,MeshLambertMaterial} from 'three'
import {pasilaUnderpass} from '../web/stations/rail/pasila-underpass.js'
import {openLamps} from '../web/stations/rail/platform-fittings.js'
import {StationBatch,glowing} from '../web/stations/rail/station-batch.js'
import {lampField} from '../web/stations/rail/platform-light.js'

test('a glowing tube lights the floor and stays out of the painted mesh',()=>{
  const station=new StationBatch()
  station.beam([0,4,0],[0,4,48],.1,.05,glowing)
  assert.equal(station.i.length,0)
  assert(station.glow.i.length>0)
  assert.equal(station.lamps.length,6)
  assert(station.lamps.every(([x,y,,reach])=>x===0&&y<4&&reach>y))
  station.beam([0,4,0],[0,4,48],.1,.05,0xffffff)
  assert(station.i.length>0)
  assert.equal(station.lamps.length,6)
})

test('tubes side by side share their lamps, but floors above each other do not',()=>{
  const station=new StationBatch()
  station.beam([0,4,0],[0,4,8],.1,.05,glowing)
  station.beam([2,4,0],[2,4,8],.1,.05,glowing)
  assert.equal(station.lamps.length,1)
  station.beam([0,9,0],[0,9,8],.1,.05,glowing)
  assert.equal(station.lamps.length,2)
})

test('lamp posts light the open ends of a platform, off its stairs and roof',()=>{
  const station=new StationBatch(),deck=(x:number,z:number)=>Math.abs(x)<=5&&z>=-60&&z<=100?{y:1}:null
  openLamps({name:'Testi',axis:[[0,1,0],[0,1,40]]},deck,[[0,1,-14]],station)
  const along=station.lamps.map(l=>l[2]).sort((a,b)=>a-b)
  assert(along.every(z=>z<=-11||z>=51),'none under the roof')
  assert(along.every(z=>Math.abs(z+14)>=5),'none on the stair')
  assert(along[0]<-39&&along[along.length-1]>79,'they reach both ends')
  assert(along.slice(1).every((z,i)=>z-along[i]>=20))
  assert(station.solid.meets(0,along[0],1)&&!station.solid.meets(2,along[0],1))
})

test('canopy light falls off along the platform and stops above the underpass',()=>{
  const {map}=lampField([[.5,4,.5,9.5,42,1,.9,.74]],0)
  const {data,width}=map.image
  assert(data)
  const centre=(16*width+16)*4
  assert(data[centre+2]>data[centre+2+4*4])
  assert(data[centre+2+4*4]>0)
  assert.equal(data[centre],0)
  assert.equal(data[centre+2+10*4],0)
  map.dispose()
})

test('the Pasila prints receive platform light and only the bicycle strokes cover the lane',t=>{
  const drawing=new Proxy({},{get:()=>()=>{}})
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>drawing})}})
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else Reflect.deleteProperty(globalThis,'document')})
  const root=new Group()
  const work=pasilaUnderpass([{u:0,tracks:'9–10'}],root,new StationBatch(),{x:0,y:0,z:0,tx:1,tz:0},(x,z,y)=>[x,y,z])
  let step=work.next()
  while(!step.done)step=work.next()
  const print=root.getObjectByName('Alikulun opasteet')
  assert.ok(print instanceof Mesh&&print.material instanceof MeshLambertMaterial)
  assert.equal(print.material.userData.platformLight,true)
  assert.ok(print.material.alphaTest>0)
  step.value.dispose()
})
