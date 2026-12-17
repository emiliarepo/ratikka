import assert from 'node:assert/strict'
import {test} from 'node:test'
import {cabCheckpoint,eastCabPracticeSlot,eastJourneySlot,journeySlot,legacyCabJourney,
  readCabCheckpoint,releasedEast} from '../web/metro/menu-mode.js'
import type {MetroSave} from '../web/metro/journey.js'

const trip:MetroSave={
  v:1,kind:'metro',mode:'ride',direction:0,station:'1000104',stationName:'Helsingin yliopisto',time:43221,
  person:{x:113.841,y:-22,z:-254.267,bearing:.9,pitch:-.07},
  train:{runId:'test scheduled service',offset:0,s:2640.08,next:4,speed:7.02,doors:0,opening:false},
}

test('Cab Practice and regular journey checkpoints have distinct keys and envelopes',()=>{
  assert.notEqual(eastCabPracticeSlot,eastJourneySlot)
  assert.equal(journeySlot(undefined),'session')
  assert.equal(releasedEast(undefined),false)
  const packed=JSON.parse(JSON.stringify(cabCheckpoint(trip))) as unknown
  assert.deepEqual(readCabCheckpoint(packed),trip)
  // Never pick up the prior private preview checkpoint, a legacy raw
  // save, or an arbitrary surface walk just because of the slot name.
  for(const candidate of [trip,null,{},cabCheckpoint({...trip,mode:'walk'}),
    {v:2,kind:'metro-cab-practice',session:trip},
    {v:1,kind:'metro-cab-practice',session:{v:1,mode:'drive',key:'12-0'}}])
    assert.equal(readCabCheckpoint(candidate),null)
})

test('only an explicitly loaded raw manual or genuinely held Metro save proposes migration',()=>{
  assert.equal(legacyCabJourney(trip),null)
  assert.equal(legacyCabJourney({...trip,holds:[]}),null)
  const drive={...trip,mode:'drive'} as const
  assert.deepEqual(legacyCabJourney(drive),drive)
  const held:MetroSave={...trip,holds:[{direction:0,runId:trip.train!.runId,offset:0,shifts:[0,0,45,45]}]}
  assert.deepEqual(legacyCabJourney(held),held)
  assert.equal(legacyCabJourney(cabCheckpoint(drive)),null)
  assert.equal(legacyCabJourney({...held,holds:[{...held.holds![0],shifts:[15,0]}]}),null)
})
