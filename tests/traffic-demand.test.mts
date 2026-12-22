import test from 'node:test'
import assert from 'node:assert/strict'
import { cityCars, createTraffic } from '../web/life/traffic/index.js'

const ground = {
  surface(_x: number, _z: number, y: number) {
    return { y, kind: 'road' }
  },
}

function makeLoop(xOffset: number, demand?: number) {
  const pts: [number, number, number][][] = [
    [[xOffset, 0, 0], [xOffset + 400, 0, 0]],
    [[xOffset + 400, 0, 0], [xOffset + 400, 0, 400]],
    [[xOffset + 400, 0, 400], [xOffset, 0, 400]],
    [[xOffset, 0, 400], [xOffset, 0, 0]],
  ]
  return pts.map((p, i) => {
    const nextIdx = (i + 1) % 4
    const edge: {
      p: [number, number, number][]
      v: number
      w: number
      d?: number
      next: [number, [number, number, number][]][]
    } = {
      p,
      v: 10,
      w: 100 + i,
      next: [[nextIdx, [p[1], pts[nextIdx][0]]]],
    }
    if (demand !== undefined) edge.d = demand
    return edge
  })
}

test('omitted edge demand preserves identical ambient seeding', () => {
  const withoutD = { version: 1, modes: { car: makeLoop(0) } }
  const withDefaultD = { version: 1, modes: { car: makeLoop(0, 1) } }

  const a = createTraffic(withoutD, ground, {})
  const b = createTraffic(withDefaultD, ground, {})
  const usersA = a.update({ dt: 0, focus: { x: 200, z: 200 }, limit: 100 })
  const usersB = b.update({ dt: 0, focus: { x: 200, z: 200 }, limit: 100 })

  assert.equal(usersA.length, usersB.length)
  assert.ok(usersA.length > 0)
  for (let i = 0; i < usersA.length; i++) {
    assert.equal(usersA[i].id, usersB[i].id)
    assert.equal(usersA[i].x, usersB[i].x)
    assert.equal(usersA[i].z, usersB[i].z)
  }
})

test('busy HRI corridor spawns recognizably more ambient traffic than quiet side street', () => {
  const busy = createTraffic({ version: 1, modes: { car: makeLoop(0, 1.8), cycle: makeLoop(0, 1.7) } }, ground, {})
  const quiet = createTraffic({ version: 1, modes: { car: makeLoop(0, 0.35), cycle: makeLoop(0, 0.35) } }, ground, {})

  const busyUsers = busy.update({ dt: 0, focus: { x: 200, z: 200 }, limit: 200 })
  const quietUsers = quiet.update({ dt: 0, focus: { x: 200, z: 200 }, limit: 200 })

  const busyCars = busyUsers.filter(u => u.kind === 'car').length
  const quietCars = quietUsers.filter(u => u.kind === 'car').length
  const busyCycles = busyUsers.filter(u => u.kind === 'cycle').length
  const quietCycles = quietUsers.filter(u => u.kind === 'cycle').length

  assert.ok(busyCars > quietCars * 2, `expected busyCars (${busyCars}) > 2x quietCars (${quietCars})`)
  assert.ok(busyCycles > quietCycles * 2, `expected busyCycles (${busyCycles}) > 2x quietCycles (${quietCycles})`)
})

test('denser city cars leave cycles alone', () => {
  const modes = () => ({ car: makeLoop(0), cycle: makeLoop(0) })
  const users = (cars?: number) =>
    createTraffic({ version: 1, modes: modes() }, ground, {}, undefined, cars).update({ dt: 0, focus: { x: 200, z: 200 }, limit: 400 })
  const count = (list: ReturnType<typeof users>, kind: string) => list.filter(u => u.kind === kind).length
  const usual = users(), dense = users(cityCars)

  assert.deepEqual(users(1), usual)
  assert.ok(count(dense, 'car') > count(usual, 'car') * 1.2, `${count(dense, 'car')} cars against ${count(usual, 'car')}`)
  assert.ok(Math.abs(count(dense, 'cycle') - count(usual, 'cycle')) <= 1)
})

const focus = { x: 200, z: 200 }
// Enough streets for the fleet to follow the player.
const streets = (demand?: number) => Array.from({ length: 50 }, (_, i) => makeLoop(420 * (i - 25), demand).map(road => ({
  ...road, next: road.next.map(([to, p]): typeof road.next[number] => [to + 4 * i, p]),
}))).flat()

test('most city drivers are at home at night', () => {
  const users = (clock?: number) => createTraffic({ version: 1, modes: { car: streets(2), cycle: streets(2) } }, ground, {})
    .update({ dt: 0, clock, focus, limit: Infinity, range: 330 }).map(u => u.id)
  const day = users(12 * 3600), night = users(27 * 3600)

  assert.deepEqual(day, users())
  assert.deepEqual(users(3 * 3600), night)
  assert.ok(night.length < day.length / 4, `${night.length} at night against ${day.length}`)
  assert.ok(night.every(id => day.includes(id)))
})

test('drivers come and go with the hour out of sight', () => {
  const watch = (from: number, to: number) => {
    const sim = createTraffic({ version: 1, modes: { car: streets() } }, ground, {})
    const look = (dt: number, clock: number) => new Map(sim.update({ dt, clock, focus, limit: Infinity, range: 330 }).map(u => [u.id, Math.sqrt(u.d)]))
    let seen = look(0, from)
    const start = seen.size, steps = 1500
    for (let i = 1; i <= steps; i++) {
      const next = look(.1, from + (to - from) * Math.min(1, i / 400))
      for (const [id, d] of next) if (!seen.has(id)) assert.ok(d > 320, `${id} appeared ${d.toFixed(0)} m away`)
      for (const [id, d] of seen) if (!next.has(id)) assert.ok(d > 320, `${id} left ${d.toFixed(0)} m away`)
      seen = next
    }
    return [start, seen.size]
  }
  const [dark, morning] = watch(3 * 3600, 9 * 3600), [evening, late] = watch(18 * 3600, 27 * 3600)

  assert.ok(morning > dark, `${dark} cars at night, ${morning} in the morning`)
  assert.ok(late < evening, `${evening} cars in the evening, ${late} at night`)
})
