import test from 'node:test'
import assert from 'node:assert/strict'
import { cityCars, createTraffic } from '../web/traffic/index.js'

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
