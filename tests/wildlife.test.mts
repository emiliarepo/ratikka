import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import type {Ground, Tile} from '../web/town/ground/spatial.js'
import {ALL_SPECIES, createWildlifeRigs} from '../web/life/wildlife/models.js'
import {instantiateWildlifeRig, poseWildlife} from '../web/life/wildlife/animate.js'
import {settle, stepAnimal} from '../web/life/wildlife/motion.js'
import {isSafeWildlifeSpot, sampleTileHabitats} from '../web/life/wildlife/index.js'
import {trackIndex} from '../web/life/wildlife/tracks.js'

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
    const clips = def.category === 'bird' ? (['idle', 'move', 'fly'] as const) : (['idle', 'move'] as const)
    for (const clip of clips) {
      for (const u of [0, 0.25, 0.5, 0.75, 0.99]) {
        poseWildlife(inst, sp, clip, u)
        if (clip === 'idle') {
          inst.root.updateMatrixWorld(true)
          const box = new THREE.Box3()
          inst.root.traverseVisible(node => {
            if (node instanceof THREE.Mesh) box.expandByObject(node, true)
          })
          assert.ok(Math.abs(box.min.y) < .008, sp + ' must stay grounded while feeding')
        }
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
      ['whitetail_buck', 'whitetail_doe', 'roe_deer', 'fox', 'squirrel', 'great_tit', 'magpie', 'hare'].includes(s.species),
      `unexpected forest species: ${s.species}`,
    )
  }

  const square = sampleTileHabitats(flatGround('granite'), 1, 1, 'summer')
  assert.deepEqual(square, sampleTileHabitats(flatGround('granite'), 1, 1, 'summer'))
  assert.ok(square.length >= 29 && square.length <= 36)
  assert.equal(new Set(square.map(s => Number(s.x >= 288) + 2 * Number(s.z >= 288))).size, 4)
  for (const s of square) {
    assert.ok(['pigeon', 'crow', 'magpie'].includes(s.species), `unexpected square species: ${s.species}`)
  }

  const shore: MockGround = {
    surface(x: number, z: number) {
      const wet = x > 64
      return {x, z, y: wet ? -0.5 : 1.2, id: 0, blocked: wet, kind: wet ? 'water' : 'quay', tile: '0_0'}
    },
  }
  const waterfront = sampleTileHabitats(shore, 0, 0, 'summer')
  assert.ok(waterfront.some(s => s.swimming))
  assert.ok(sampleTileHabitats(shore, 0, 0, 'winter').every(s => !s.swimming))
  assert.ok(waterfront.every(s => s.swimming ? s.x > 64 && s.y === .2 : s.x <= 64 && s.y === 1.2))
  for (const s of waterfront) {
    assert.ok(['seagull', 'duck', 'mallard_hen', 'goose', 'swan'].includes(s.species), `unexpected waterfront species: ${s.species}`)
  }

  const unloaded: MockGround = {
    surface(x, z) {
      const p = shore.surface(x, z)
      return x > 64 ? {...p, missing: true, id: 255} : p
    },
  }
  assert.equal(sampleTileHabitats(unloaded, 0, 0, 'summer').length, 0)
})

test('waterfowl float on a pond at its own level, while sea birds keep the sea plane', () => {
  const lake = (level: number, id: number): MockGround => ({
    surface(x: number, z: number) {
      const wet = x > 64
      return {x, z, y: wet ? level : level + 1, id: wet ? id : 0, blocked: wet, kind: wet ? 'water' : 'quay', tile: '0_0'}
    },
  })
  const swimmers = (ground: MockGround) => sampleTileHabitats(ground, 0, 0, 'summer').filter(s => s.swimming)
  const pond = swimmers(lake(31.6, 255)), sea = swimmers(lake(-1.6, 0)), mouth = swimmers(lake(-1.6, 255))
  assert.ok(pond.length > 0)
  assert.ok(pond.every(s => s.x > 64 && s.y === 31.6))
  assert.ok(sea.length > 0 && [...sea, ...mouth].every(s => s.y === .2))
  // Dry land high above the sea is not water because of its height or palette.
  assert.equal(swimmers(lake(31.6, 0)).length, 0)
})

test('hedgehogs forage after dusk and geese leave before winter', () => {
  const park = flatGround('meadow')
  const residents = (season: string, hour: number) =>
    sampleTileHabitats(park, 4, 5, season, hour * 3600).map(s => s.species)
  assert.ok(residents('summer', 20).includes('hedgehog'))
  assert.ok(!residents('summer', 12).includes('hedgehog'))
  assert.ok(!residents('winter', 20).some(s => s === 'goose' || s === 'hedgehog'))
})

test('a pigeon reacts on the same level and lands without a jump at 15 or 60 Hz', () => {
  const ground = flatGround('granite')
  const pigeon = sampleTileHabitats(ground, 0, 0, 'summer').find(s => s.species === 'pigeon')!
  for (const hz of [15, 60]) {
    const a = settle(ground, pigeon)
    const threat = {x: a.x - 1, y: a.y, z: a.z, speed: 2, radius: 1.4}
    stepAnimal(ground, a, 1 / hz, [{...threat, y: a.y - 20}], [a])
    assert.equal(a.state, 'idle')
    let peak = a.y, landed = false
    for (let frame = 0; frame < hz * 6; frame++) {
      const {x, y, z} = a
      stepAnimal(ground, a, 1 / hz, frame < hz ? [threat] : [], [a])
      assert.ok(Math.hypot(a.x - x, a.y - y, a.z - z) < 13 / hz, 'discontinuous flight at ' + hz + ' Hz')
      peak = Math.max(peak, a.y)
      if (!landed && y > pigeon.y && a.y === pigeon.y) {
        assert.ok(a.x > pigeon.x + 5)
        landed = true
      }
    }
    assert.ok(peak > pigeon.y + 1)
    assert.ok(landed)
  }
})

test('animals keep off grass tracks and out of houses, but may stand under a tram bridge', () => {
  const line = (y: number) => Array.from({length: 10}, (_, i) => [i * 16, y, 20])
  const grass = flatGround('meadow')
  const on = {...grass, tracks: trackIndex([line(2.1)])}, under = {...grass, tracks: trackIndex([line(9).map((p, i) => [i, ...p])])}
  assert.equal(isSafeWildlifeSpot(on, 50, 20).ok, false)
  assert.equal(isSafeWildlifeSpot(on, 50, 30).ok, true)
  assert.equal(isSafeWildlifeSpot(under, 50, 20).ok, true)
  // The ground says open right up to the middle of this house.
  const tile = {props: [], plants: [], buildings: [{rings: [[[[60, 60], [80, 60], [80, 80], [60, 80]]]]}]} as unknown as Tile
  const town = {...grass, tiles: new Map([['0_0', tile]])}
  assert.equal(isSafeWildlifeSpot(town, 70, 70).ok, false)
  assert.equal(isSafeWildlifeSpot(town, 40, 40).ok, true)
})

test('a rail crossing a block corner protects the adjacent cells on each level',()=>{
  const tracks=trackIndex([[[12,-40,4,-40],[13,-24,4,-24]], [[-32,14,-32]]])
  for(const x of [-32.2,-31.8])for(const z of [-32.2,-31.8]){
    assert.equal(tracks(x,z,4),true)
    assert.equal(tracks(x,z,14),true)
    assert.equal(tracks(x,z,9),false)
  }
  assert.equal(tracks(-38,-26,4),false)
  assert.equal(tracks(-24,-24,4),true)
})

test('jackdaws gather at autumn dusk and summer geese graze by water',()=>{
  const lawn=flatGround('meadow')
  const flock=(season:string,hour:number)=>sampleTileHabitats(lawn,0,0,season,hour*3600)
  assert.ok(flock('autumn',17).filter(a=>a.species==='jackdaw').length>=4)
  assert.ok(!flock('autumn',12).some(a=>a.species==='jackdaw'))
  assert.ok(!flock('summer',17).some(a=>a.species==='goose'))
  const coast={surface(x:number,z:number){return {...lawn.surface(x,z),kind:x<85?'water':'meadow',y:0,id:255}}}
  assert.ok(sampleTileHabitats(coast,0,0,'summer').some(a=>a.species==='goose'&&!a.swimming))
  assert.ok(!sampleTileHabitats(coast,0,0,'winter').some(a=>a.species==='goose'))
})

test('the autumn flock uses one shadowless batch and comes down on mapped crowns',async()=>{
  const {perches,wheel,silhouette}=await import('../web/life/wildlife/roost.js')
  const tile={plants:Array.from({length:10},(_,i)=>[i*3,2,6,14,'birch',i])} as unknown as Tile
  const seats=perches(tile)
  assert.equal(seats.length,100)
  const flock=new THREE.InstancedMesh(silhouette(),new THREE.MeshLambertMaterial(),120)
  const centre=new THREE.Matrix4()
  let landed=0
  for(let second=0;second<36;second++){
    flock.count=0
    wheel(flock,seats,second)
    assert.equal(flock.count,100)
    for(let i=0;i<flock.count;i++){
      flock.getMatrixAt(i,centre)
      assert.ok(centre.elements.every(Number.isFinite))
      if(Math.abs(centre.elements[13]-seats[i].y)<.00001)landed++
    }
  }
  assert.ok(landed>=100)
  flock.geometry.dispose()
  flock.material.dispose()
  flock.dispose()
})
