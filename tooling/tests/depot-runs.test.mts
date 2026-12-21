import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync, readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Route, routesFrom, type Point} from '../web/core/route.js'
import {dutyRoutes, DutyTable, type DutyRun} from '../web/core/duties.js'
import {Session} from '../web/core/session.js'
import {depotApproachLine, depotFor, displayService, isNonRevenueLine} from '../web/core/depot.js'
import {playableLines, type Direction} from '../web/linjat/model.js'
import {surfaceTrip} from '../web/ui/guidance.js'

const makeLine = (key: string, line: string, destination: string, stopsCount: number, serviceCount = stopsCount) =>
  new Route(key, {
    line,
    destination,
    length: (stopsCount - 1) * 100 + 40,
    first: 20,
    last: (stopsCount - 1) * 100 + 20,
    points: Array.from({length: (stopsCount - 1) * 100 + 41}, (_, x): Point => [x, 0, 0]),
    speed: Array((stopsCount - 1) * 100 + 41).fill(30),
    stops: Array.from({length: stopsCount}, (_, i) => ({
      s: 20 + i * 100,
      side: 1 as const,
      code: `H0${100 + i}`,
      name: `Stop ${i}`
    })),
    serviceCount
  })

test('non-revenue depot and night codes stay off the playable selector list', () => {
  for (const code of ['H', 'h', 'N', 'n', '3H', '12H', '1TH']) {
    assert.equal(isNonRevenueLine(code), true, `${code} must be non-revenue`)
  }
  for (const code of ['1', '1T', '3', '5T', '12', 'M1', 'M2']) {
    assert.equal(isNonRevenueLine(code), false, `${code} must remain playable`)
  }

  const dirs: Direction[] = [
    {key: '3-0', line: '3', destination: 'Kuusitie', ride: true, stops: []},
    {key: 'H-0', line: 'H', destination: 'Töölön halli', ride: true, stops: []},
    {key: 'N-0', line: 'N', destination: 'Night service', ride: true, stops: []},
    {key: '3H-0', line: '3H', destination: 'Kuusitie', ride: true, stops: []},
    {key: '12-0', line: '12', destination: 'Yliskylä', ride: true, stops: []}
  ]
  assert.deepEqual(playableLines(dirs), ['3', '12'])
})

test('displayService follows 3 -> 3H -> H on connector loops and direct termini', () => {
  assert.equal(depotApproachLine('3'), '3H')
  assert.equal(depotApproachLine('1T'), '1H')
  assert.equal(depotApproachLine('12'), '12H')
  assert.equal(depotFor('3-0').name, 'Töölön halli')
  assert.equal(depotFor('6-0').name, 'Koskelan halli')
  assert.equal(depotFor('10-0').name, 'Ruskeasuon halli')

  // Connector loop (e.g. 3-0 at Kuusitie: stops 0..2 are passenger stops, stop 3 is loop berth).
  const loopRoute = makeLine('3-0', '3', 'Kuusitie', 4, 3)
  const linkedRun = {arrive: [100, 200, 300, 360], depart: [120, 220, 320, 398], next: {} as DutyRun}
  const endingRun = {arrive: [100, 200, 300, 360], depart: [120, 220, 320, 398]}

  // Linked duty stays 3.
  const normal = displayService(loopRoute, linkedRun, {s: 120, stop: 1, until: 10, active: true})
  assert.equal(normal.line, '3')
  assert.equal(normal.phase, 'service')

  // Terminating duty shows 3H on the familiar passenger leg.
  const approach = displayService(loopRoute, endingRun, {s: 120, stop: 1, until: 10, active: true})
  assert.equal(approach.line, '3H')
  assert.equal(approach.destination, 'Kuusitie')
  assert.equal(approach.phase, 'depot-approach')

  // Past final passenger stop on the Kuusitie turning loop -> switches to H + depot.
  const depotLeg = displayService(loopRoute, endingRun, {s: 260, stop: -1, active: true})
  assert.equal(depotLeg.line, 'H')
  assert.equal(depotLeg.destination, 'Töölön halli')
  assert.equal(depotLeg.phase, 'depot-leg')

  // Direct terminus (e.g. 3-1 at Olympiaterminaali): 3H until alighting finishes, then H.
  const directRoute = makeLine('3-1', '3', 'Olympiaterminaali', 3, 3)
  const directAlighting = displayService(directRoute, endingRun, {s: 220, stop: 2, until: 30, active: true})
  assert.equal(directAlighting.line, '3H')
  assert.equal(directAlighting.phase, 'depot-approach')

  const directDepot = displayService(directRoute, endingRun, {s: 220, stop: 2, until: 10, active: true})
  assert.equal(directDepot.line, 'H')
  assert.equal(directDepot.destination, 'Töölön halli')
  assert.equal(directDepot.phase, 'depot-leg')
})

const dir = new URL('../web/city/', import.meta.url)
const rc = (name: string) => JSON.parse(gunzipSync(readFileSync(new URL(name + '.rc', dir))).toString())

if (existsSync(new URL('paths.rc', dir)) && existsSync(new URL('timetable.rc', dir))) {
  const paths = rc('paths')
  const routes = dutyRoutes(routesFrom(paths), paths.turns)
  const table = new DutyTable(routes, rc('timetable'), paths.turns)

  test('automatic loop turnarounds preserve vehicle identity at Kuusitie, Olympia, and Jätkäsaari', () => {
    const pairs: readonly (readonly [string, string])[] = [
      ['3-0', '3-1'], // Kuusitie turning loop
      ['2-1', '3-0'], // Olympia interline 2 -> 3
      ['3-1', '2-0'], // Olympia interline 3 -> 2
      ['7-1', '9-0'], // Jätkäsaari interline 7 -> 9
      ['9-1', '7-0']  // Jätkäsaari interline 9 -> 7
    ]
    for (const [from, to] of pairs) {
      const run = table.runs[from][0].find(r => r.next?.key === to)
      assert(run && run.next, `Expected linked turnaround ${from} -> ${to}`)

      // From aboard: ride through the final stop, loop, and handoff.
      const g = new Session(routes, table)
      const startIndex = Math.max(0, routes[from].serviceCount - 2)
      const t0 = run.arrive[startIndex] - 2
      g.start({mode: 'ride', key: from, index: startIndex, time: t0})
      const uid0 = g.controlled
      const num0 = g.number
      const stock0 = g.stock
      let handedOff = false
      for (let step = 0; step < 600; step++) {
        g.advance(1)
        if (g.key === to) {
          handedOff = true
          break
        }
      }
      assert.equal(handedOff, true, `${from} -> ${to} should hand off automatically`)
      assert.equal(g.controlled, uid0, `${from} -> ${to} must preserve vehicle uid`)
      assert.equal(g.number, num0, `${from} -> ${to} must preserve fleet number`)
      assert.equal(g.stock, stock0, `${from} -> ${to} must preserve stock`)
      assert.equal(g.finished, false, `${from} -> ${to} must stay live after turnaround`)

      // From the pavement: table.at(t) shows the same vehicle before and after handoff.
      const handoff = run.next.arrive[0]
      const before = table.at(handoff - 1).find(a => a.uid === run.vehicle)
      const after = table.at(handoff + 1).find(a => a.uid === run.vehicle)
      assert(before && after, `${from} -> ${to} must stay visible from pavement across handoff`)
      assert.equal(before.key, from)
      assert.equal(after.key, to)
      assert.equal(before.number, after.number)
    }
  })

  test('terminating 3-0 duty transitions HUD from 3H on passenger leg to H on Kuusitie depot leg', () => {
    const ending = table.runs['3-0'][0].find(r => !r.next)
    assert(ending, 'Expected a terminating 3-0 duty on Monday')
    const g = new Session(routes, table)
    const idx = routes['3-0'].serviceCount - 2
    g.start({mode: 'ride', key: '3-0', index: idx, time: ending.arrive[idx] - 1})
    assert.equal(g.ride?.run.uid, ending.uid)

    // Familiar passenger leg shows 3H.
    const onApproach = surfaceTrip(g)
    assert.equal(onApproach.line, '3H')

    // Advance past the final passenger stop onto the Kuusitie loop -> switches to H.
    let sawDepotLeg = false
    for (let step = 0; step < 300; step++) {
      g.advance(1)
      const j = surfaceTrip(g)
      if (j.line === 'H') {
        assert.match(j.status, /^Depot run · Töölön halli/)
        sawDepotLeg = true
        break
      }
    }
    assert.equal(sawDepotLeg, true, 'Terminating 3-0 duty must transition from 3H to H')
  })

  test('every playable line (1..13, 1T, 5T) verifies depot display and turnaround identity', () => {
    const keys = Object.keys(routes).sort()
    assert.ok(keys.length >= 30, `Expected 30 compiled route directions, got ${keys.length}`)
    let checkedTerminations = 0
    let checkedTurnarounds = 0

    for (const key of keys) {
      const route = routes[key]
      const expectedApproach = depotApproachLine(route.line)
      const expectedDepot = depotFor(key)

      // 1. Check a terminating duty on any day of the week
      const ending = table.runs[key].flat().find(r => !r.next)
      if (ending) {
        checkedTerminations++
        const midIdx = Math.max(0, Math.floor(route.serviceCount / 2))
        const midDisplay = displayService(route, ending, {s: route.stops[midIdx].s, stop: midIdx, until: 20, active: true})
        assert.equal(midDisplay.line, expectedApproach, `${key} passenger leg should display ${expectedApproach}`)
        assert.equal(midDisplay.phase, 'depot-approach')

        const finalDisplay = displayService(route, ending, {
          s: route.last,
          stop: route.stops.length - 1,
          until: 5,
          active: true
        })
        assert.equal(finalDisplay.line, 'H', `${key} final depot leg should display H`)
        assert.equal(finalDisplay.destination, expectedDepot.name)
        assert.equal(finalDisplay.phase, 'depot-leg')
      }

      // 2. Check a linked turnaround from the pavement (preserving vehicle uid & fleet number)
      const linked = table.runs[key].flat().find(r => !!r.next)
      if (linked && linked.next) {
        checkedTurnarounds++
        const dayOffset = linked.day * 86400
        const handoff = dayOffset + linked.next.arrive[0]
        const before = table.at(handoff - 1).find(a => a.uid === linked.vehicle)
        const after = table.at(handoff + 1).find(a => a.uid === linked.vehicle)
        assert(before && after, `${key} -> ${linked.next.key} must stay visible across handoff`)
        assert.equal(before.key, key)
        assert.equal(after.key, linked.next.key)
        assert.equal(before.number, after.number)
      }
    }

    assert.ok(checkedTerminations >= 25, `Expected terminating duties across >=25 directions, got ${checkedTerminations}`)
    assert.equal(checkedTurnarounds, keys.length, 'Every direction should have verified linked turnarounds')
  })
}
