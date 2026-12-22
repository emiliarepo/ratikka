import test from 'node:test'
import assert from 'node:assert/strict'
import {Cab, STEP, railAdhesion} from '../web/travel/drive.js'
import {Route, type Point} from '../web/core/route.js'

const flatRoute = new Route('test-0', {
  line: '12',
  destination: 'Test',
  length: 600,
  first: 10,
  last: 590,
  points: Array.from({length: 601}, (_, x): Point => [x, 0, 0]),
  speed: Array(601).fill(50),
  stops: [
    {s: 10, side: 1, code: 'H0001', name: 'Start'},
    {s: 590, side: 1, code: 'H0002', name: 'End'}
  ],
  serviceCount: 2
})

function stoppingDistance(adhesion?: number, emergency = false) {
  const cab = new Cab(flatRoute, 50, {speed: 14, holding: false})
  if (adhesion !== undefined) cab.adhesion = adhesion
  let maxSlip = 0
  for (let i = 0; i < 120 * 30 && cab.speed > 0; i++) {
    cab.step(STEP, {brake: 1, emergency})
    if (cab.slip > maxSlip) maxSlip = cab.slip
  }
  return {distance: cab.s - 50, maxSlip}
}

test('railAdhesion orders Helsinki conditions realistically', () => {
  assert.equal(railAdhesion('summer', 'clear'), 1)
  assert.equal(railAdhesion('spring', 'clear'), 1)
  assert.ok(railAdhesion('winter', 'clear') < railAdhesion('summer', 'clear'))
  assert.ok(railAdhesion('summer', 'rain') < railAdhesion('winter', 'clear'))
  assert.ok(railAdhesion('autumn', 'rain') < railAdhesion('summer', 'rain'))
  assert.ok(railAdhesion('winter', 'snow') < railAdhesion('autumn', 'rain'))
})

test('omitted adhesion preserves exact default Cab physics', () => {
  const a = stoppingDistance(undefined)
  const b = stoppingDistance(1)
  assert.equal(a.distance, b.distance)
  assert.equal(a.maxSlip, 0)
})

test('wet autumn leaves and winter snow lengthen service braking and report wheel slip while emergency stays decisive', () => {
  const dry = stoppingDistance(railAdhesion('summer', 'clear'))
  const rain = stoppingDistance(railAdhesion('summer', 'rain'))
  const leaves = stoppingDistance(railAdhesion('autumn', 'rain'))
  const snow = stoppingDistance(railAdhesion('winter', 'snow'))
  const snowEmergency = stoppingDistance(railAdhesion('winter', 'snow'), true)

  assert.ok(rain.distance > dry.distance + 5, `rain (${rain.distance}) should exceed dry (${dry.distance})`)
  assert.ok(leaves.distance > rain.distance + 5, `leaves (${leaves.distance}) should exceed rain (${rain.distance})`)
  assert.ok(snow.distance > leaves.distance, `snow (${snow.distance}) should exceed leaves (${leaves.distance})`)
  assert.ok(leaves.maxSlip > 0.5 && snow.maxSlip > 0.5, 'heavy braking in low adhesion should report slip')
  assert.ok(snowEmergency.distance < dry.distance, 'magnetic track brake must stop decisively even in winter snow')
})
