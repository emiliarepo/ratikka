import test from 'node:test'
import assert from 'node:assert/strict'
import {aaltoFactory,aaltoDoors} from '../web/metro/access/native-aalto.js'
import {bindNativeStreetDoors} from '../web/metro/access/native-activation.js'
import {passage} from '../web/metro/passage/layout.js'
import {fitAaltoSouthPassage} from '../web/metro/aalto/south-approach.js'
import {AALTO} from '../web/metro/aalto/layout.js'
import type {Plan} from '../web/metro/access/passage.js'
import {approach,geometry,geometryDir,walkingRoom} from './fixtures/metro-geometry.mjs'

test('A Bloc, southeast and Tietotie connect to the island in both directions, including empty lift calls',
  {skip:!geometryDir},async()=>{
    const world=geometry(['-35_-9','-37_-9','-36_-9','-37_-10','-36_-10'])
    const {ground,data}=world,station=data.stations.find(s=>s.id===AALTO)!
    const doors=aaltoFactory.build('light',data.stations,{vuorikatuCover:false})
    bindNativeStreetDoors(aaltoDoors,doors)
    assert.equal(doors[0].contact,doors[1].contact)
    for(const [key,t] of ground.tiles)ground.tiles.set(key,await doors[2].fitTile!(t))
    const start=walkingRoom(world,doors)
    const route=(i:number)=>{
      const {entrance,threshold:{point:[x,y,z],outward}}=doors[i]
      return passage(station,{entrance,x,y,z,bearing:outward},0)
    }
    const a=route(0),b=route(2),south=fitAaltoSouthPassage(a).route
    for(const [i,r] of [a,south,b,b].entries()){
      const door=doors[Math.min(2,i)],walker=start(door,.28,i%2?1:0,1.3)
      const at=(s:number,d=0):Plan=>{const {x,z}=r.sample(s,d);return [x,z]}
      const paths=(lift:boolean,reverse:boolean,call=false)=>{
        const goals:(Plan|number)[]=[approach(door.threshold,1.3,reverse?-.25:.28),at(.8,reverse?.22:-.25)]
        if(i===1)goals.push(at(10))
        for(const [j,f] of r.flights.entries()){
          const inclined=i>=2&&!j,end=f.s+f.run
          const offset=i>=2?(j?3.28:i===2?4.72:6.78):j?-3.28:3.28
          const d=lift?offset:reverse?.9:-.9
          if(i>=2)goals.push(at(j?137:25))
          goals.push(at(f.s-1),at(f.s-.8,d))
          if(lift){
            const duration=inclined?42:16
            goals.push(at(f.s+1,d),duration,at(f.s+(inclined?f.run-1:1),d))
            if(call)goals.push(duration,at(inclined?end+.8:f.s+2.7,d))
            goals.push(at(end+.8,d))
          }else goals.push(at(end+.65,d))
          goals.push(at(end+1))
        }
        goals.push(at(r.length))
        return reverse?goals.reverse():goals.slice(1)
      }
      walker.walk(paths(false,false))
      assert.equal(walker.at()[1],-16.5)
      walker.walk(paths(true,true,true))
      assert.deepEqual(walker.crossings,['in '+door.label,'out '+door.label])
      const returnTrip=start(door,-.23,i%2?0:1,1.3)
      returnTrip.walk(paths(true,false))
      assert.equal(returnTrip.at()[1],-16.5)
      returnTrip.walk(paths(false,true))
      assert.deepEqual(returnTrip.crossings,walker.crossings)
      const reset=start(door,.24,0,1.3)
      reset.walk(paths(false,false))
      reset.walk(paths(true,true))
    }
    doors[0].dispose();doors[2].dispose()
  })
