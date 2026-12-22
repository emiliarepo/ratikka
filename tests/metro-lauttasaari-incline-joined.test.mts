import assert from 'node:assert/strict'
import {test} from 'node:test'
import {displaceCarrier,type StationContact} from '../web/stations/parts/access/walk-surface.js'
import {joinStationContact} from '../web/stations/parts/access/street-portal.js'


test('new carrier accepts finite real tick displacement without moving an ordinary or vertical-only contact',()=>{
  const ordinary:StationContact={floor:()=>4.69,obstructed:()=>false,advanceSupport:()=>6.19}
  const p={x:3,y:4.69,z:5,bearing:1.3,pitch:.12},before={...p}
  assert.equal(joinStationContact(ordinary,ordinary).advanceCarrier,undefined)
  displaceCarrier(ordinary,p,1/60)
  assert.deepEqual(p,before)
  assert.equal(ordinary.advanceSupport!([3,4.69,5],1/60),6.19)
  let calls=0
  const carrier:StationContact={...ordinary,advanceCarrier(){calls++;return [.01,-.02,.007]}}
  for(const dt of [0,-1,NaN,Infinity])displaceCarrier(carrier,p,dt)
  assert.equal(calls,0)
  for(const advanceCarrier of [()=>[NaN,0,0] as [number,number,number],()=>[5,-20,0] as [number,number,number]]){
    displaceCarrier({...carrier,advanceCarrier},p,1/60)
    assert.deepEqual(p,before)
  }
  displaceCarrier(joinStationContact(ordinary,carrier),p,1/60)
  assert.deepEqual(p,{...before,x:before.x+.01,y:before.y-.02,z:before.z+.007})
})
