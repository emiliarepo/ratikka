import assert from 'node:assert/strict'
import {test} from 'node:test'
import {remediationNativeStreetContract} from '../web/stations/metro/admission/native-release-config.js'
import {nativeStreetAdmission} from '../web/stations/metro/admission/native-activation.js'

const keys={
  a:'n189437356',b:'n2261292458',o:'n1003278927',koivu:'n4107592801',
}

test('the remediation selects five reviewed inward links and B outward only, leaving O structural',()=>{
  const contract=remediationNativeStreetContract
  const entry=contract.doors.filter(d=>d.entry===undefined)
  const exits=contract.doors.filter(d=>d.entry==='exit-only')
  assert.deepEqual(entry.map(d=>d.entrance).sort(),[
    'n1110673069','n1721173720','n189437356','n189440704','n315285956'])
  assert.deepEqual(exits.map(d=>d.entrance),[keys.b])
  const structural=contract.doors.filter(d=>d.entry==='geometry-only')
  assert.deepEqual(structural.map(d=>[d.entrance,d.renderer]),[[keys.o,undefined]])
  assert.deepEqual([...new Set(contract.doors.map(d=>d.station))].sort(),['1000103','1000107'])
  assert.equal(nativeStreetAdmission({revision:undefined,appSource:undefined},undefined,contract,[]),undefined)
})
