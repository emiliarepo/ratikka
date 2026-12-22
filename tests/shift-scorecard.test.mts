import test from 'node:test'
import assert from 'node:assert/strict'
import {ShiftTracker} from '../web/travel/shift.js'
import {Cab, STEP} from '../web/travel/drive.js'
import {Route, type Point} from '../web/core/route.js'

const route = new Route('12-0', {
  line: '12',
  destination: 'Yliskylä',
  length: 300,
  first: 10,
  last: 290,
  points: Array.from({length: 301}, (_, x): Point => [x, 0, 0]),
  speed: Array(301).fill(40),
  stops: [
    {s: 10, side: 1, code: 'H0001', name: 'Start'},
    {s: 150, side: 1, code: 'H0002', name: 'Mid'},
    {s: 290, side: 1, code: 'H0003', name: 'End'}
  ],
  serviceCount: 3
})

test('ShiftTracker awards 100% (A) for smooth stops and deducts for emergency brakes, overspeed, and wheel slip', () => {
  const tracker = new ShiftTracker(route)
  const cab = new Cab(route, 10)

  // Serve stop 0 and stop 1 smoothly.
  cab.stop = 0
  cab.doors = 1
  tracker.sample(STEP, cab, route)
  cab.stop = 1
  tracker.sample(STEP, cab, route)
  cab.stop = 2
  tracker.sample(STEP, cab, route)

  const clean = tracker.summary()
  assert.equal(clean.stopsServed, 3)
  assert.equal(clean.totalStops, 3)
  assert.equal(clean.comfort, 100)
  assert.equal(clean.grade, 'A')
  assert.equal(clean.summaryLine, '3/3 stops · Smoothness 100% (A)')

  // Now simulate 2 emergency brakes, 4 s of overspeed (> 43 km/h), and 3 s of wheel slip.
  cab.doors = 0
  cab.speed = 13.5 // 48.6 km/h > 40 + 3
  cab.slip = 0.6
  for (let i = 0; i < 120 * 4; i++) {
    cab.emergency = i === 10 || i === 100
    tracker.sample(STEP, cab, route)
  }

  const rough = tracker.summary()
  assert.equal(rough.hardBrakes, 2)
  assert.ok(rough.overspeedSeconds >= 3.9)
  assert.ok(rough.slipSeconds >= 3.9)
  assert.ok(rough.comfort < 85, `expected comfort < 85, got ${rough.comfort}`)
  assert.notEqual(rough.grade, 'A')

  tracker.reset(route)
  assert.equal(tracker.summary().stopsServed, 0)
  assert.equal(tracker.summary().comfort, 100)
})
