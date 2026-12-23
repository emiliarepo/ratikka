import assert from 'node:assert/strict'
import {test} from 'node:test'
import {remediationNativeStreetContract as baseline} from '../web/stations/metro/admission/native-release-config.js'
import {centralAreaFactories,centralK1AdditionalDoors}
  from '../web/stations/metro/admission/native-central-area.js'

test('existing reviewed source does not silently enable the proposed station families',()=>{
  const current=new Set(baseline.doors.map(d=>d.entrance))
  for(const d of [...centralK1AdditionalDoors,...centralAreaFactories.flatMap(g=>g.doors)])assert(!current.has(d.entrance))
  assert.equal(centralK1AdditionalDoors.find(p=>p.entrance==='n315279616')?.renderer,'central-railway-depth')
})
