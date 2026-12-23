import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {profile,type DeckProfile} from '../web/town/bridges/profile.js'
import {deckFinish,studyWeather} from '../web/town/bridges/finish.js'
import {streetScene} from '../web/scene/street.js'
import type {Tile} from '../web/town/ground/spatial.js'

const src = (rel:string) => readFileSync(new URL('../src/' + rel, import.meta.url), 'utf8')

function rgbDistance(a:number, b:number){
  const dr = ((a >> 16) & 255) - ((b >> 16) & 255)
  const dg = ((a >> 8) & 255) - ((b >> 8) & 255)
  const db = (a & 255) - (b & 255)
  return Math.hypot(dr, dg, db)
}

function parsePalette(terrainSource:string):number[]{
  const m = terrainSource.match(/const\s+palette\s*=\s*\[([\s\S]*?)\]/)
  assert.ok(m, 'terrain.ts must declare palette')
  return [...m[1].matchAll(/0x[0-9a-fA-F]+/g)].map(x => Number(x[0]))
}

test('bridge deckFinish shader maintains terrain parity and rainlight reflected contract', () => {
  const finishSrc = src('town/bridges/finish.ts')
  // Rainlight injects reflections that read `reflected`; dropping it breaks WebGL compilation.
  assert.match(finishSrc, /vec3\s+reflected\s*=\s*reflect\(/, 'deckFinish must declare vec3 reflected for rainlight')
  // Winter snow coverage must be applied so bridge decks do not look bare next to snowy streets.
  assert.match(finishSrc, /snow\s*\*\s*cover\s*\*\s*snowCover/, 'deckFinish must apply snow coverage')
  // Rain reflectivity and sunlit sheen must match terrain.ts.
  for(const line of [/float water=.*/,/float reflectivity=.*/]){
    const ground=src('town/ground/terrain.ts').match(line)?.[0]
    assert.ok(ground&&finishSrc.includes(ground), 'deckFinish rain reflectivity must match terrain')
  }
  assert.match(finishSrc, /totalEmissiveRadiance\s*\+=\s*sunlight\s*\*\s*sunBright/, 'deckFinish must include sunlit deck sheen')

  // Verify studyWeather supplies all uniforms deckFinish expects.
  const u = studyWeather()
  for (const key of ['grains', 'skyMid', 'skyTop', 'sunDir', 'sunlight', 'sunBright', 'night', 'rain', 'falling', 'snow', 't'] as const) {
    assert.ok(key in u, `studyWeather missing uniform ${key}`)
  }
  const mat = new THREE.MeshStandardMaterial({vertexColors: true})
  assert.equal(deckFinish(mat, 'GRAIN', u), mat)
  assert.equal(typeof mat.onBeforeCompile, 'function')
})

test('bridge profile and secondary deck swatches match terrain palette', () => {
  const palette = parsePalette(src('town/ground/terrain.ts'))
  const terrainCycle = palette[8]
  const terrainAsphaltWalk = palette[23]

  const base:DeckProfile = {
    way: 'test', kind: 'slab', a: 0, b: 100, left: 10, right: 12,
    points: [[0, 0, 0, 1, 0], [100, 0, 0, 1, 0]]
  }
  for (const kind of ['slab', 'finken', 'cable', 'granite'] as const) {
    const p = profile({...base, kind, pylon: kind === 'cable' ? 50 : undefined}, 50)
    for (const s of p.strips) {
      if (s.kind === 'cycle') {
        const redBias = ((s.color >> 16) & 255) - ((s.color >> 8) & 255)
        if (redBias > 30) {
          assert.ok(rgbDistance(s.color, terrainCycle) <= 12,
            `${kind} red cycleway 0x${s.color.toString(16)} drifts from terrain CYCLE 0x${terrainCycle.toString(16)}`)
        }
      }
      if (kind === 'slab' && s.kind === 'walk' && s.map === 'grain') {
        assert.ok(rgbDistance(s.color, terrainAsphaltWalk) <= 16,
          `slab walkway 0x${s.color.toString(16)} drifts from terrain ASPHALT_WALK 0x${terrainAsphaltWalk.toString(16)}`)
      }
    }
  }

  // Compiled b.surface bands must also harmonize overly bright orange-red cycleways.
  const compiled = profile({
    ...base,
    surface: {
      rows: [[0, -4, 0, 0, 0, 0, 4, 0, 0], [100, -4, 0, 0, 0, 0, 4, 0, 0]],
      bands: [['cycle', 0xad5142, 'grain'], ['cycle', 0x848588, 'grain']]
    }
  }, 50)
  assert.equal(compiled.strips[0].color, terrainCycle, 'bright orange-red compiled cycleway must harmonize to terrain CYCLE')
  assert.equal(compiled.strips[1].color, palette[24], 'grey asphalt cycleway follows the street')
  const road = profile({...base, surface: {rows: [[0,0,1,0,0],[100,0,1,0,0]], bands: [['road', 0x68696d, 'grain']]}}, 50)
  assert.equal(road.strips[0].color, palette[7], 'deck road follows the street')

  // Secondary bridge deck surfaceColors must exactly match terrain palette IDs.
  const decksSrc = src('town/bridges/raised/index.ts')
  const mapMatch = decksSrc.match(/const\s+surfaceColors\s*:[^=]+=\s*\{([\s\S]*?)\}/)
  assert.ok(mapMatch, 'town/bridges/raised/index.ts must declare surfaceColors')
  for (const [, idStr, hexStr] of mapMatch[1].matchAll(/(\d+)\s*:\s*(0x[0-9a-fA-F]+)/g)) {
    const id = Number(idStr), color = Number(hexStr)
    assert.equal(color, palette[id], `decks surfaceColors[${id}] (0x${color.toString(16)}) must match terrain palette[${id}] (0x${palette[id].toString(16)})`)
  }
})

test('fallback zebra stripes stay on carriageway surfaces and never twist over kerbs', () => {
  const dim = 194
  const h = new Int16Array(193 * 193)
  const ground = new Uint8Array(dim * dim)
  const blocked = new Uint8Array(dim * dim)
  // Build a road strip (world x >= 42) with a 35 cm raised kerb at x >= 47
  // and grass verge at world x < 42 (RC ground grid has a 1-texel border).
  for (let z = 0; z < dim; z++) {
    for (let x = 0; x < dim; x++) {
      const idx = x + z * dim
      ground[idx] = (x - 1) < 42 ? 0 : 7
    }
  }
  for (let z = 0; z < 193; z++) {
    for (let x = 0; x < 193; x++) {
      h[x + z * 193] = x >= 47 ? 235 : 200 // 2.00 m road, 2.35 m kerb step
    }
  }
  const tile:Tile = {
    version: 1, edgePixels: null,
    key: '0_0', i: 0, k: 0, x: 0, z: 0, factor: 1, dim,
    h, ground, blocked,
    buildings: [], plants: [], rails: [],
    // Place a 10 m wide zebra crossing across x = 40..50, z = 50 (yaw = PI/2 so lateral d runs along +x)
    props: [['zebra', 45, 2.0, 50, Math.PI / 2, 10, 'test-zebra']]
  }
  const root = streetScene(tile, 0)
  assert.ok(root)
  const crosswalkMesh = root.children.find(c => c.name === 'crosswalks') as THREE.Mesh | undefined
  assert.ok(crosswalkMesh, 'expected crosswalks mesh for valid road portion')
  const pos = crosswalkMesh.geometry.getAttribute('position') as THREE.BufferAttribute
  assert.ok(pos.count > 0, 'expected at least one stripe quad on flat road portion')
  // Every emitted quad (4 vertices per quad from Batch.quad) must lie on ROAD and have < 0.14 m Y spread.
  for (let q = 0; q < pos.count; q += 4) {
    let minY = Infinity, maxY = -Infinity
    for (let v = 0; v < 4; v++) {
      const vx = pos.getX(q + v), vy = pos.getY(q + v)
      assert.ok(vx >= 41.5 - 1e-3, `zebra vertex leaked onto grass verge at x=${vx.toFixed(2)}`)
      minY = Math.min(minY, vy)
      maxY = Math.max(maxY, vy)
    }
    assert.ok(maxY - minY < 0.141, `zebra quad twisted vertically by ${(maxY - minY).toFixed(3)} m`)
  }
})

test('off-route terrain and distant skyline shaders retain kerb AO, shoreline, and cornice polish', () => {
  const terrainSrc = src('town/ground/terrain.ts')
  assert.match(terrainSrc, /coarseAO\s*=\s*edgeBlend/, 'off-route streets should apply coarse kerb AO')
  assert.match(terrainSrc, /coarseBevel\s*=\s*1\.\+edgeBlend/, 'off-route sidewalks should apply coarse kerb bevel')
  assert.match(terrainSrc, /#ifndef RC_EDGES[\s\S]*swatch\(4\.\)/, 'off-route shorelines should blend turf toward coastal granite')
  assert.match(terrainSrc, /farFragment[\s\S]*autumn/, 'distant horizon terrain should tint vegetation in autumn')

  const distantSrc = src('town/ground/distant.ts')
  assert.match(distantSrc, /float\s+cornice\s*=/, 'distant skyline walls should include roof-cornice AO')
  assert.match(distantSrc, /float\s+plinth\s*=/, 'distant skyline walls should include ground-level plinth grounding')
})
