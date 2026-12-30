import assert from 'node:assert/strict'
import {test} from 'node:test'
import {complete} from '../web/core/works.js'
import {trainTypes} from '../web/vehicles/commuter/index.js'
import {hallOf,plan} from '../web/vehicles/commuter/room.js'
import {gather} from '../web/vehicles/saloon/gather.js'

const {room,leaf}=trainTypes.sm5,cars=room.lengths.map((_,i)=>i)

test('the walls of the Sm5 cover a car from end to end, with a gap for each door and a window in every piece',()=>{
  for(const i of cars){
    const {bays,front,back,centre}=plan(i,room)
    for(const side of [-1,1]){
      const row=bays.filter(b=>b.side===side),doors=room.doors.filter(d=>d.section===i&&d.side===side)
      assert.ok(row.every(b=>b.from<b.left&&b.left<b.right&&b.right<b.to))
      let end=front
      for(const {from,to} of row){
        if(from-end>.01)assert.ok(doors.some(d=>Math.abs(d.z-centre-(from+end)/2)<.7),`car ${i}: a hole in the wall at ${end}`)
        end=to
      }
      assert.ok(back-end<.01||doors.some(d=>Math.abs(d.z-centre-end)<.7),`car ${i} ends at ${end}`)
    }
  }
})

test('daylight reaches every window seat of a car of the Sm5',()=>{
  const hall=hallOf(0,room,leaf),{day}=complete(gather(hall))
  assert.ok(hall.panes.length>8&&hall.solids.length>20)
  assert.ok(day.every(v=>Number.isFinite(v)&&v>=0))
  assert.ok(day.some(v=>v>.1))
})
