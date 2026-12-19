import test from 'node:test'
import {Mesh,Raycaster,Vector3} from 'three'
import assert from 'node:assert/strict'
import {aaltoFactory,aaltoDoors} from '../web/metro/access/native-aalto.js'
import {bindNativeStreetDoors} from '../web/metro/access/native-activation.js'
import {passage} from '../web/metro/passage/layout.js'
import {fitAaltoSouthPassage} from '../web/metro/aalto/south-approach.js'
import {AALTO} from '../web/metro/aalto/layout.js'
import type {Plan} from '../web/metro/access/passage.js'
import {approach,geometry,geometryDir,platformModels,walkingRoom} from './fixtures/metro-geometry.mjs'

test('The campus roof replaces the surveyed solid with glass leaning over the hall',{skip:!geometryDir},async()=>{
  const {ground,data}=geometry(['-35_-9'])
  const doors=aaltoFactory.build('light',data.stations,{vuorikatuCover:false})
  try{
    const tile=ground.tiles.get('-35_-9')!
    const replacement=doors[0].replaces
    assert.ok(replacement&&replacement.includes('bhsy103336794Y'))
    assert.ok(replacement.every(id=>tile.buildings.some(b=>b.id===id)))
    const rise=(height:number,inside:boolean)=>{
      const centre=new Vector3(-6696.5,height,-1631.08)
      const inward=new Vector3(-.392,0,-.92).normalize().multiplyScalar(inside?-1:1)
      const ray=new Raycaster(centre.clone().addScaledVector(inward,-4),inward,0,8)
      const hit=ray.intersectObject(doors[0].group).at(0)
      assert.ok(hit&&hit.object instanceof Mesh&&hit.object.material.transparent)
      return hit.point
    }
    const low=rise(9.38,false),high=rise(12.81,false)
    assert.ok(high.distanceTo(rise(12.81,true))<.01)
    assert.ok(low.z-high.z>1.3&&low.z-high.z<1.8)
    const before=tile.h.slice(),after=await doors[0].fitTile!(tile)
    assert.deepEqual(tile.h,before)
    const kerb=-6696-tile.x+193*(-1631-tile.z)
    assert.ok(before[kerb]>915&&after.h[kerb]<840)
    assert.equal(after.walls,tile.walls)
  }finally{doors[0].dispose();doors[2].dispose()}
})

test('A Bloc, southeast and Tietotie connect to the island in both directions, including empty lift calls',
  {skip:!geometryDir},async()=>{
    const world=geometry(['-35_-9','-37_-9','-36_-9','-37_-10','-36_-10'])
    const {ground,data}=world,station=data.stations.find(s=>s.id===AALTO)!
    const doors=aaltoFactory.build('light',data.stations,{vuorikatuCover:false})
    bindNativeStreetDoors(aaltoDoors,doors)
    assert.equal(doors[0].contact,doors[1].contact)
    for(const door of [doors[0],doors[2]])
      for(const [key,t] of ground.tiles)ground.tiles.set(key,await door.fitTile!(t))
    const island=platformModels([station],'light',false,data.stations,new Map(),true,undefined,true)
    const start=walkingRoom(world,doors,undefined,island.obstacles)
    const route=(i:number)=>{
      const {entrance,threshold:{point:[x,y,z],outward}}=doors[i]
      return passage(station,{entrance,x,y,z,bearing:outward},0)
    }
    const a=route(0),b=route(2),south=fitAaltoSouthPassage(a).route
    const thru=new Map<number,{in:(Plan|number)[];out:(Plan|number)[]}>()
    for(const [i,r] of [a,south,b,b].entries()){
      const door=doors[Math.min(2,i)],walker=start(door,.28,i%2?1:0,1.3)
      const at=(s:number,d=0):Plan=>{const {x,z}=r.sample(s,d);return [x,z]}
      const paths=(lift:boolean,reverse:boolean,stop?:'call'|'machines')=>{
        const goals:(Plan|number)[]=[approach(door.threshold,1.3,reverse?-.25:.28),at(.8,reverse?.22:-.25)]
        if(i===1)goals.push(at(10))
        for(const [j,f] of r.flights.entries()){
          const inclined=i>=2&&!j,end=f.s+f.run
          const offset=i>=2?(j?(i===2?2.95:5.25):i===2?4.72:6.78):i===0?-3.21:-5.51
          const d=lift?offset:(i>=2&&j?-1.88:0)+(reverse?.9:-.9)
          if(i>=2)goals.push(at(j?137:25))
          goals.push(at(f.s-1),at(f.s-.8,d))
          if(lift){
            const duration=inclined?42:16
            goals.push(at(f.s+1,d),duration,at(f.s+(inclined?f.run-1:1),d))
            if(stop==='call')goals.push(duration,at(inclined?end+.8:f.s+2.7,d))
            if(!inclined)goals.push(at(end-.85,d+(i%2?.27:-.28)))
            goals.push(at(end+.8,d))
          }else goals.push(at(end+.65,d))
          goals.push(at(end+1))
          if(stop==='machines'&&j===0){
            const corner=at(end+1.5,4.85)
            goals.push(corner,at(end-2.49,5.93),corner,at(end+1),[-6694.03,-1638.65],
              [-6693.11,-1633.94],[-6688.51,-1635.9],at(end-3.95,-8.51),at(end-7,-7.53),[-6688.51,-1635.9],[-6699.55,-1631.2],[-6693.11,-1633.94],at(end+2.7))
          }
        }
        goals.push(at(r.length))
        return reverse?goals.reverse():goals.slice(1)
      }
      if(i===0||i===2)thru.set(i,{in:paths(false,false),out:paths(false,true)})
      walker.walk(paths(false,false))
      assert.equal(walker.at()[1],-16.5)
      walker.walk(paths(true,true,'call'))
      assert.deepEqual(walker.crossings,['in '+door.label,'out '+door.label])
      const returnTrip=start(door,-.23,i%2?0:1,1.3)
      returnTrip.walk(paths(true,false))
      assert.equal(returnTrip.at()[1],-16.5)
      returnTrip.walk(paths(false,true))
      assert.deepEqual(returnTrip.crossings,walker.crossings)
      const reset=start(door,.24,0,1.3)
      reset.walk(paths(false,false,i===0?'machines':undefined))
      reset.walk(paths(true,true))
    }
    for(const direction of [0,1] as const){
      const i=direction*2
      const walker=start(doors[i],.28,direction,1.3)
      const stops:Plan[]=[[-6760,-1633],[-6811,-1637]]
      walker.walk(thru.get(i)!.in)
      walker.walk(i?stops.reverse():stops)
      walker.walk(thru.get(2-i)!.out)
      assert.deepEqual(walker.crossings,['in '+doors[i].label,'out '+doors[2-i].label])
    }
    const across=start(doors[2],.22,0,1.3)
    const readers:Plan=[-6931.34,-1734.89],window:Plan=[-6927.23,-1742.18],turn:Plan=[-6925.85,-1738.90]
    const outerLift:Plan=[-6926.56,-1736.63],steps:Plan=[-6921.61,-1739.37],corner:Plan=[-6923.23,-1743.18]
    across.walk([readers,window,outerLift,steps,corner,turn,readers,approach(doors[2].threshold,1.3,-.18)])
    assert.deepEqual(across.crossings,['in B','out B'])
    doors[0].dispose();doors[2].dispose();island.dispose()
  })
