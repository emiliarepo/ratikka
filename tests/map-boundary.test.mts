import test from 'node:test'
import assert from 'node:assert/strict'
import {coverage} from '../web/ui/map/atlas.js'
import {SIZE} from '../web/town/ground/spatial.js'

test('coverage builds closed outer and inner hole rings matching compiled playable cells', () => {
  // 3x3 ring of cells with a missing centre hole (1_1)
  const cells = ['0_0', '1_0', '2_0', '0_1', '2_1', '0_2', '1_2', '2_2']
  const area = coverage(cells)
  assert.deepEqual(area.bounds, [0, 0, 3 * SIZE, 3 * SIZE])
  assert.equal(area.rings.length, 2, 'Expected 1 outer ring + 1 inner hole ring')
  assert.equal(area.contains(10, 10), true)
  assert.equal(area.contains(SIZE + 10, SIZE + 10), false, 'Centre hole must be outside coverage')
  assert.equal(area.contains(-10, 10), false, 'Outside bounds must be outside coverage')
  for (const ring of area.rings) {
    assert.ok(ring.length >= 4)
  }
})
