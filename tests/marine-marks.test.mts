import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createMarine} from '../web/town/water/boats/index.js'

test('createMarine renders instanced maritime buoys and night lanterns while staying backward-compatible', () => {
  // Backward-compatible without marks
  const legacy = createMarine({version: 1, sea: 0.2, routes: []})
  assert.equal(legacy.group.getObjectByName('merimerkit'), undefined)
  legacy.dispose()

  // With Väylävirasto marks
  const marine = createMarine({
    version: 1,
    sea: 0.2,
    routes: [],
    marks: [
      {x: 1166.7, z: 1157.7, kind: 'leading', lit: true},
      {x: 1500.0, z: -400.0, kind: 'port', lit: false},
      {x: 1520.0, z: -410.0, kind: 'starboard', lit: true},
    ],
  })
  const spars = marine.group.getObjectByName('merimerkit') as T.InstancedMesh
  const lamps = marine.group.getObjectByName('loistot') as T.InstancedMesh
  assert.ok(spars instanceof T.InstancedMesh)
  assert.ok(lamps instanceof T.InstancedMesh)
  assert.equal(spars.count, 3)
  assert.equal(lamps.count, 2)

  // Daytime: lanterns hidden; nighttime: lanterns lit; winter: marks still visible
  marine.update({time: 10, hour: 13, weather: 'clear', season: 'summer', night: 0}, {x: 1200, z: 0})
  assert.equal(marine.group.visible, true)
  assert.equal(lamps.visible, false)

  marine.update({time: 10, hour: 23, weather: 'clear', season: 'winter', night: 0.9}, {x: 1200, z: 0})
  assert.equal(marine.group.visible, true)
  assert.equal(lamps.visible, true)

  marine.dispose()
  assert.equal(marine.group.children.length, 0)
})
