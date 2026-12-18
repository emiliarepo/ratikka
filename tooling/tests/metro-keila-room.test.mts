import test from 'node:test'
import assert from 'node:assert/strict'
import {keilaniemiDoors,keilaniemiGroup} from '../web/metro/access/native-keilaniemi.js'
import {bindNativeStreetDoors} from '../web/metro/access/native-activation.js'
import {radians,slide} from '../web/metro/keilaniemi/geometry.js'
import {approach,geometry,geometryDir,walkingRoom} from './fixtures/metro-geometry.mjs'
import type {Plan} from '../web/metro/access/passage.js'

const tiles=['-34_-3','-34_-4']
test('Keilaniemi A/B/F/G share two halls with physical lift and stair routes to the island',{skip:!geometryDir},async()=>{
  const fixture=geometry(tiles)
  const {ground,data}=fixture
  const original=globalThis.document
  const pixels=(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)})
  const ctx=new Proxy({measureText:()=>({width:200}),createImageData:pixels,
    getImageData:(_x:number,_y:number,w:number,h:number)=>pixels(w,h)},
    {get:(o,k)=>Reflect.has(o,k)?Reflect.get(o,k):()=>{}})
  globalThis.document={createElement:()=>({getContext:()=>ctx})} as unknown as Document
  const doors=(()=>{try{return keilaniemiGroup.build('light',data.stations,{vuorikatuCover:false})}
    finally{globalThis.document=original}})()
  bindNativeStreetDoors(keilaniemiDoors,doors)
  for(const key of tiles)ground.tiles.set(key,await doors[0].fitTile!(ground.tiles.get(key)!))
  const start=walkingRoom(fixture,doors)
  const cross=new Map<string,(Plan|number)[]>()
  for(const door of doors){
    const north='BG'.includes(door.label)
    const station=data.stations.find(s=>s.id===door.station)!
    const [x,,z]=station.entrances.find(e=>e.id===door.entrance)!.landing
    const m=(s:number,d=0)=>slide([x,z],radians(north?22.5:202.5),s,north?-d:d)
    const inside=(s:number,d=0)=>approach(door.threshold,-s,-d)
    const side='FG'.includes(door.label)
    for(const lift of [false,true]){
      const walk=start(door,lift?.43:-.43,lift?1:0)
      const route:(Plan|number)[]=side?
        [inside(1.65),...(lift?[inside(1.65,2.65),inside(3.4,2.65),11,inside(3.4,2.65),inside(18.5,2.65)]:[inside(18.5)]),
          inside(19,1),m(53),m(47,1.5)]:
        [inside(1.7,-.3),inside(6),m(18,16),...(lift?[m(20,15.3),m(23,15.3),11,m(23,15.3),m(36,15.3),m(47,15.3)]:
          [m(19,20),m(40,20),m(47,20)]),m(47,6)]
      if(!lift)cross.set(door.label,route)
      walk.walk(route)
      assert.equal(walk.person.y,north?-2.2:-1.1)
      const lower:(Plan|number)[]=lift?[m(47,6.1),m(44,6.1),m(41,6.1),22,m(41,6.1),m(5.5,6.1),m(5.5,1.5)]:
        [m(45,1.5),m(5.5,1.5)]
      walk.walk([...lower,m(4,.3),m(-2,.3)])
      assert.equal(walk.person.y,station.platform[0][1])
      walk.walk([m(4,.3),...lower.reverse(),...route.slice().reverse(),approach(door.threshold,1.6,lift?-.4:.4)])
      assert.deepEqual(walk.crossings,['in '+door.label,'out '+door.label])
    }
  }
  for(const door of doors){
    const partner=doors.find(d=>d.label===({A:'F',F:'A',B:'G',G:'B'} as Record<string,string>)[door.label])!
    const walk=start(door,-.32)
    const out=cross.get(partner.label)!.slice().reverse()
    walk.walk([...cross.get(door.label)!,...out,approach(partner.threshold,1.6,.32)])
    assert.deepEqual(walk.crossings,['in '+door.label,'out '+partner.label])
  }
  const walk=start(doors[0],.35)
  const m=(s:number,d:number)=>slide([-6488.611,-591.374],radians(202.5),s,d)
  walk.walk([...cross.get('A')!,m(45,1.5),m(5.5,1.5),m(5.5,6.1),m(39.3,6.1)])
  const before=walk.at()
  walk.lift(22)
  assert.equal(walk.person.y,before[1])
  walk.walk([m(41,6.1),22,m(44,6.1)])
  assert.equal(walk.person.y,-1.1)
  doors[0].dispose()
})
