import test from 'node:test'
import assert from 'node:assert/strict'
import {openLamps} from '../web/stations/rail/platform-fittings.js'
import {StationBatch,glowing} from '../web/stations/rail/station-batch.js'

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
