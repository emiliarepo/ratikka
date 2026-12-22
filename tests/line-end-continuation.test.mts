import test from 'node:test'
import assert from 'node:assert/strict'
import {Route, type Point} from '../web/core/route.js'
import {Session} from '../web/travel/session.js'

const make = (key: string, line: string, destination: string) =>
  new Route(key, {
    line, destination, length: 100, first: 10, last: 90,
    points: Array.from({length: 101}, (_, x): Point => [x, 0, 0]),
    speed: Array(101).fill(30),
    stops: [{s: 10, side: 1, code: 'H1', name: 'A'}, {s: 90, side: 1, code: 'H2', name: 'B'}],
    serviceCount: 2
  })

const routes = {'3-0': make('3-0', '3', 'Kuusitie'), '2-1': make('2-1', '2', 'Olympia'), '12-0': make('12-0', '12', 'Yliskylä'), '12-1': make('12-1', '12', 'Kamppi')}
const turns = {'3-0': {to: '2-1', reverse: false}, '12-0': {to: '12-1', reverse: true}}
const next = (key: keyof typeof routes) =>
  Session.prototype.continuation.call({table: {turns}, routes, key, route: routes[key]} as unknown as Session)

test('a loop that changes line names the new line without a cab change', () => {
  const c = next('3-0')
  assert.equal(c?.line, '2')
  assert.equal(c?.lineChange, true)
  assert.equal(c?.reverse, false)
  assert.match(c?.how ?? '', /loop/)
})

test('a stub terminus asks for a cab change and the opposite direction', () => {
  const c = next('12-0')
  assert.equal(c?.key, '12-1')
  assert.equal(c?.lineChange, false)
  assert.equal(c?.reverse, true)
  assert.match(c?.how ?? '', /Change cab/)
})
