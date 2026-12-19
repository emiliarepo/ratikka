import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import type {Ground} from '../web/core/spatial.js'
import {ALL_SPECIES, createWildlifeRigs} from '../web/wildlife/models.js'
import {instantiateWildlifeRig, poseWildlife} from '../web/wildlife/animate.js'
import {isSafeWildlifeSpot, sampleTileHabitats} from '../web/wildlife/index.js'

type MockGround = Pick<Ground, 'surface'>

function flatGround(kind: string, blocked = false, y = 2.0): MockGround {
  return {
    surface(x: number, z: number) {
      return {x, z, y, id: 0, blocked, kind, tile: '0_0'}
    },
  }
}

test('wildlife species build valid vertex-colored rigs and animate without NaN', () => {
  const rigs = createWildlifeRigs()
  assert.deepEqual(Object.keys(rigs), ALL_SPECIES)
  const mat = new THREE.MeshLambertMaterial({vertexColors: true})

  for (const sp of ALL_SPECIES) {
    const def = rigs[sp]
    assert.equal(def.species, sp)
    assert.ok(def.height > 0.08 && def.height < 2.2, `${sp} height out of range: ${def.height}`)
    assert.ok(def.parts.length >= 6, `${sp} should have articulated rig parts`)
    for (const part of def.parts) {
      const pos = part.geometry.attributes.position
      const col = part.geometry.attributes.color
      assert.ok(pos && pos.count > 0, `${sp}:${part.name} missing vertices`)
      assert.ok(col && col.count === pos.count, `${sp}:${part.name} missing vertex colors`)
      for (let i = 0; i < pos.array.length; i++) {
        assert.ok(Number.isFinite(pos.array[i]), `${sp}:${part.name} has non-finite vertex`)
      }
    }

    const inst = instantiateWildlifeRig(def, mat)
    const clips = def.category === 'bird' ? (['move', 'fly'] as const) : (['move'] as const)
    for (const clip of clips) {
      for (const u of [0, 0.25, 0.5, 0.75, 0.99]) {
        poseWildlife(inst, sp, clip, u)
        for (const g of Object.values(inst.parts)) {
          assert.ok(Number.isFinite(g.position.x) && Number.isFinite(g.position.y) && Number.isFinite(g.position.z))
          assert.ok(Number.isFinite(g.rotation.x) && Number.isFinite(g.rotation.y) && Number.isFinite(g.rotation.z))
        }
      }
    }
  }
  mat.dispose()
})

test('isSafeWildlifeSpot rejects water, buildings, active roads, tram tracks, and steep cliffs', () => {
  for (const bad of ['water', 'asphalt', 'tracks', 'ballast', 'cycle', 'roadsetts', 'concrete roadway', 'platform']) {
    assert.equal(isSafeWildlifeSpot(flatGround(bad), 10, 10).ok, false, `should reject ${bad}`)
  }
  assert.equal(isSafeWildlifeSpot(flatGround('meadow', true), 10, 10).ok, false, 'should reject blocked cells')

  // Rejects spots within 2.2m of a road or tram track
  const nearRoad: MockGround = {
    surface(x: number, z: number) {
      const kind = x > 11.5 ? 'asphalt' : 'meadow'
      return {x, z, y: 2.0, id: 0, blocked: false, kind, tile: '0_0'}
    },
  }
  assert.equal(isSafeWildlifeSpot(nearRoad, 10, 10).ok, false, 'should reject spots within 2.2m of road')

  // Rejects steep cliffs
  const cliff: MockGround = {
    surface(x: number, z: number) {
      return {x, z, y: x * 0.6, id: 0, blocked: false, kind: 'rock', tile: '0_0'}
    },
  }
  assert.equal(isSafeWildlifeSpot(cliff, 10, 10).ok, false, 'should reject steep cliffs')

  // Accepts safe park, forest, square, and quay surfaces
  for (const good of ['trees', 'meadow', 'granite', 'quay']) {
    assert.equal(isSafeWildlifeSpot(flatGround(good), 10, 10).ok, true, `should accept ${good}`)
  }
})

test('sampleTileHabitats matches forest, waterfront, and urban square habitats', () => {
  const forest = sampleTileHabitats(flatGround('trees'), 2, 3, 'summer')
  assert.ok(forest.length > 0, 'forest tile should spawn wildlife')
  for (const s of forest) {
    assert.ok(
      ['whitetail_buck', 'whitetail_doe', 'roe_deer', 'fox', 'squirrel'].includes(s.species),
      `unexpected forest species: ${s.species}`,
    )
  }

  const square = sampleTileHabitats(flatGround('granite'), 1, 1, 'summer')
  for (const s of square) {
    assert.ok(['pigeon', 'crow'].includes(s.species), `unexpected square species: ${s.species}`)
  }

  const shore: MockGround = {
    surface(x: number, z: number) {
      const wet = x > 64
      return {x, z, y: wet ? -0.5 : 1.2, id: 0, blocked: wet, kind: wet ? 'water' : 'quay', tile: '0_0'}
    },
  }
  const waterfront = sampleTileHabitats(shore, 0, 0, 'summer')
  assert.ok(waterfront.length > 0, 'waterfront tile should spawn wildlife')
  for (const s of waterfront) {
    assert.ok(['seagull', 'duck', 'goose'].includes(s.species), `unexpected waterfront species: ${s.species}`)
  }

  // Winter migration: barnacle geese should not spawn in winter
  const winterPark = sampleTileHabitats(flatGround('meadow'), 4, 5, 'winter')
  for (const s of winterPark) {
    assert.notEqual(s.species, 'goose', 'barnacle geese should not spawn in winter')
  }
})
