import assert from 'node:assert/strict'
import {test} from 'node:test'
import {sourceSornainenADoor} from '../web/stations/metro/admission/source-sorn-a.js'
import {canonicalSornainenSill} from '../web/stations/metro/sornainen/a-bank.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

test('Sörnäinen canonical real sill allows one cross-engine ulp but rejects physical drift, width changes and NaN',()=>{
  const pin=sourceSornainenADoor.threshold
  const p={...pin,point:[pin.point[0],pin.point[1]+4e-15,pin.point[2]] as Point,
    outward:pin.outward+Number.EPSILON}
  assert.equal(canonicalSornainenSill(p,pin),pin)
  assert.throws(()=>canonicalSornainenSill({...p,outward:p.outward+.002},pin),/physical sill drifted/)
  assert.throws(()=>canonicalSornainenSill({...p,point:[p.point[0],p.point[1]+.0001,p.point[2]]},pin),/physical sill drifted/)
  assert.throws(()=>canonicalSornainenSill({...p,halfWidth:1.2400001},pin),/physical sill drifted/)
  assert.throws(()=>canonicalSornainenSill({...p,outward:NaN},pin),/physical sill drifted/)
})
