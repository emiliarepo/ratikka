import test from 'node:test'
import assert from 'node:assert/strict'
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
