import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {profile,type DeckProfile} from '../web/town/bridges/profile.js'
import {createBridges} from '../web/town/bridges/index.js'
import {deckFinish,studyWeather} from '../web/town/bridges/finish.js'
import {streetScene} from '../web/scene/street.js'
import {groundColours} from '../web/town/ground/colours.js'
import type {Tile} from '../web/town/ground/spatial.js'

const src = (rel:string) => readFileSync(new URL('../src/' + rel, import.meta.url), 'utf8')

function rgbDistance(a:number, b:number){
  const dr = ((a >> 16) & 255) - ((b >> 16) & 255)
  const dg = ((a >> 8) & 255) - ((b >> 8) & 255)
  const db = (a & 255) - (b & 255)
  return Math.hypot(dr, dg, db)
}

test('a study without a sky has all that a deck reads', () => {
  const u = studyWeather()
  for (const key of ['grains', 'skyMid', 'skyTop', 'sunDir', 'sunlight', 'sunBright', 'night', 'rain', 'falling', 'snow', 't'] as const) {
    assert.ok(key in u, `studyWeather missing uniform ${key}`)
  }
  const mat = new THREE.MeshStandardMaterial({vertexColors: true})
  assert.equal(deckFinish(mat, 'GRAIN', u), mat)
})

test('the fine work of a bridge goes only where it is far thinner than a pixel', () => {
  const points = Array.from({length: 53}, (_, i) => [i * 10, 8, 0, 1, 0] as [number, number, number, number, number])
  const {group, update, dispose} = createBridges([{name: 'span', way: 'test', kind: 'cable', a: 0, b: 520, left: 4.5, right: 13, pylon: 260, piers: [55, 465], points}])
  const part = (name:string) => group.children.find(o => o.name === 'span / ' + name)!
  const camera = new THREE.PerspectiveCamera(55, .5)
  const seen = (x:number, fov = 55) => {
    camera.position.set(x, 3, 0); camera.fov = fov
    camera.updateProjectionMatrix(); camera.updateMatrixWorld()
    update({}, camera)
    assert.ok(group.children.every(o => o.visible || o === part('fine') || o === part('stay')))
    assert.equal(part('stay').visible, part('fine').visible)
    return part('fine').visible
  }
  assert.equal(seen(-1900), true)
  assert.equal(seen(-2100), false)
  // A long lens brings it back.
  assert.equal(seen(-2100, 28), true)
  assert.equal(seen(-10), true)
  const count = (name:string) => (part(name) as THREE.Mesh<THREE.BufferGeometry>).geometry.index!.count
  assert.ok(count('fine') > 2 * count('plain'))
  dispose()
})

test('bridge profile and secondary deck swatches match terrain palette', () => {
  const palette = groundColours.map(([r,g,b])=>new THREE.Color(r,g,b).getHex())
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

test('deck faces distinguish track, cycleway and footpath without changing handrail light',()=>{
  const bridge=createBridges([{name:'test',way:'test',kind:'slab',a:0,b:50,left:8,right:12,piers:[],
    points:[[0,0,0,1,0],[50,0,0,1,0]],heights:[[0,0],[0,0]]}])
  try{
    const deck=bridge.group.getObjectByName('test / grain')
    assert.ok(deck instanceof THREE.Mesh)
    const field=deck.geometry.getAttribute('uv1'),tags=new Set<number>()
    for(let i=0;i<field.count;i+=4){
      tags.add(field.getY(i))
      for(let j=i;j<i+4;j++){
        assert.equal(field.getY(j),field.getY(i))
        if(field.getY(j)!==0)assert.equal(field.getX(j),1)
      }
    }
    assert.deepEqual(tags,new Set([0,1,2]))
  }finally{bridge.dispose()}
})

test('a long bridge outside the view stops drawing while either end stays visible on approach',()=>{
  const bridge=createBridges([{name:'span',way:'test',kind:'slab',a:0,b:200,left:8,right:12,piers:[],
    points:[[0,0,0,1,0],[200,0,0,1,0]],heights:[[0,0],[0,0]]}])
  try{
    const deck=bridge.group.getObjectByName('span / grain')
    assert.ok(deck instanceof THREE.Mesh)
    const eye=new THREE.OrthographicCamera(-2,2,2,-2,.1,300)
    eye.position.set(100,30,-40)
    eye.lookAt(100,0,-40)
    eye.updateMatrixWorld()
    const view=new THREE.Frustum().setFromProjectionMatrix(eye.projectionMatrix.clone().multiply(eye.matrixWorldInverse))
    assert.ok(view.intersectsObject(deck),'the broad sphere alone reaches the camera')
    assert.equal(deck.intersectsFrustum(view),false)
    for(const x of [1,199]){
      bridge.group.position.set(100-x,0,-40)
      bridge.group.updateMatrixWorld()
      assert.ok(deck.intersectsFrustum(view))
    }
  }finally{bridge.dispose()}
})
