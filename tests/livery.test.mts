import test from 'node:test'
import assert from 'node:assert/strict'
import {fleetFor,finishesByFleet as colors} from '../web/vehicles/artic/livery.js'

test('city and Jokeri X54s share a car type, with different liveries',()=>{
  for(const line of [11,'12',13,'12-1'])assert.equal(fleetFor(line),'city')
  for(const line of [15,'15','15-1'])assert.equal(fleetFor(line),'jokeri')
  assert.equal(fleetFor('12','Artic'),'artic')
  assert.equal(colors.city.ends,colors.jokeri.ends)
  assert.equal(colors.jokeri.belt,colors.jokeri.lower)
  assert.notEqual(colors.city.belt,colors.city.lower)
  assert.notEqual(colors.city.mark,colors.jokeri.mark)
})
