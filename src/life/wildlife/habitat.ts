import {eatery, frontsOf} from '../../town/buildings/shopfronts/model.js'
import {SIZE, contains, type Ground, type Surface, type Tile} from '../../town/ground/spatial.js'
import {seed} from '../people/kit.js'
import type {Species} from './models.js'

export type Habitat = Pick<Ground, 'surface'> & Partial<Pick<Ground, 'tiles' | 'meta'>> & {
  /** Whether trams or trains pass here. */
  tracks?: (x: number, z: number, y: number) => boolean
}
export interface HabitatSample {
  x: number
  y: number
  z: number
  species: Species
  yaw: number
  scale: number
  seed: number
  sentinel?: boolean
  feeding?: boolean
  swimming: boolean
}

const woods = new Set(['trees', 'shrub'])
const park = new Set(['meadow', 'garden', 'gravel', 'soil'])
const square = new Set(['granite', 'setts', 'pavement', 'asphalt pavement'])
const shore = new Set(['quay', 'sand', 'rock', 'decking'])
const land = new Set([...woods, ...park, ...square, ...shore, 'ground'])
const around = [[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[-.707,.707],[.707,-.707],[-.707,-.707]]
const furniture = new WeakMap<Tile, Map<number, [number, number, number][]>>()
export const random = (key: number) => seed(key) / 4294967296

function occupied(tile: Tile, x: number, z: number) {
  let index = furniture.get(tile)
  if (!index) {
    const buckets = new Map<number, [number, number, number][]>()
    const add = (cx: number, cz: number, r: number) => {
      for (let i = Math.floor((cx - r) / 8); i <= Math.floor((cx + r) / 8); i++) {
        for (let j = Math.floor((cz - r) / 8); j <= Math.floor((cz + r) / 8); j++) {
          const key = i * 8192 + j
          const row = buckets.get(key) ?? []
          row.push([cx, cz, r * r])
          buckets.set(key, row)
        }
      }
    }
    for (const [kind, px, , pz] of tile.props) {
      if (kind !== 'zebra') add(px, pz, kind === 'parked_car' ? 2.7 : kind === 'seat' || kind === 'rack' ? 1.5 : .57)
    }
    for (const [px, , pz, height, kind] of tile.plants) {
      if (height > .75) add(px, pz, kind === 'bush' ? .86 : Math.min(.95, .34 + height * .02))
    }
    index = buckets
    furniture.set(tile, index)
  }
  const row = index.get(Math.floor(x / 8) * 8192 + Math.floor(z / 8))
  return row && row.some(([px, pz, r2]) => (x - px) ** 2 + (z - pz) ** 2 < r2)
}

type Outline = Tile['buildings'][number]['rings'][number]
const houses = new WeakMap<Tile, Map<number, Outline[]>>()

/** The blocked cells of the ground can miss a strip along a wall. The outline does not. */
function indoors(tile: Tile, x: number, z: number) {
  let index = houses.get(tile)
  if (!index) {
    index = new Map()
    for (const {rings} of tile.buildings) for (const ring of rings) {
      let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity
      for (const [u, v] of ring[0]) {
        l = Math.min(l, u); r = Math.max(r, u); t = Math.min(t, v); b = Math.max(b, v)
      }
      for (let i = Math.floor(l / 16); i <= Math.floor(r / 16); i++) for (let j = Math.floor(t / 16); j <= Math.floor(b / 16); j++) {
        const key = i * 8192 + j, row = index.get(key)
        if (row) row.push(ring)
        else index.set(key, [ring])
      }
    }
    houses.set(tile, index)
  }
  return !!index.get(Math.floor(x / 16) * 8192 + Math.floor(z / 16))
    ?.some(([outer, ...yards]) => contains(x, z, outer) && !yards.some(yard => contains(x, z, yard)))
}

function open(ground: Habitat, p: Surface) {
  if (p.blocked || p.missing || p.object || !land.has(p.kind)) return false
  if (ground.tracks?.(p.x, p.z, p.y)) return false
  const tile = ground.tiles?.get(p.tile)
  return !tile || !occupied(tile, p.x, p.z) && !indoors(tile, p.x, p.z)
}

export function isSafeWildlifeSpot(ground: Habitat, x: number, z: number, margin = 2.2) {
  const p = ground.surface(x, z)
  let ok = open(ground, p)
  if (ok) for (const [dx, dz] of around) {
    const n = ground.surface(x + dx * margin, z + dz * margin)
    if (!open(ground, n) || Math.abs(n.y - p.y) > Math.min(.7, margin * .32)) {
      ok = false
      break
    }
  }
  return {ok, y: p.y, kind: p.kind}
}

function wet(ground: Habitat, p: Surface) {
  return p.kind === 'water' && !p.missing && !p.object &&
    (!ground.tiles || ground.tiles.has(p.tile)) &&
    (p.id === 255 || p.y < (ground.meta?.sea ?? .2) + .048)
}

export function waterSpot(ground: Habitat, x: number, z: number, margin: number) {
  if (!wet(ground, ground.surface(x, z))) return false
  for (const [dx, dz] of around) {
    if (!wet(ground, ground.surface(x + dx * margin, z + dz * margin))) return false
  }
  return true
}

export function clearance(species: Species) {
  switch (species) {
    case 'roe_deer': case 'whitetail_buck': case 'whitetail_doe': return 1.85
    case 'swan': case 'fox': case 'goose': return 1.35
    case 'great_tit': case 'hedgehog': case 'squirrel': return .62
    default: return .92
  }
}

export function gathering(season: string, clock: number) {
  const hour = clock / 3600 % 24
  return season === 'autumn' && hour >= 16 && hour < 19
}

export function sampleTileHabitats(ground: Habitat, tx: number, tz: number, season: string, clock = 43200, fronts?: unknown) {
  const dusk = gathering(season, clock)
  const cafes: [number, number][] = []
  const tile = ground.tiles?.get(tx + '_' + tz)
  if (fronts && tile) for (const building of tile.buildings ?? []) {
    for (const {wall:[x,z,u,v], shops} of frontsOf(fronts, tile, building)) {
      const length = Math.hypot(u-x, v-z)
      for (const shop of shops) if (length && eatery(shop.kind))
        cafes.push([x+(u-x)*shop.x/length, z+(v-z)*shop.x/length])
    }
  }
  const animals: HabitatSample[] = []
  const base = seed(Math.imul(tx, 73856093) ^ Math.imul(tz, 19349663))
  const winter = season === 'winter'
  const night = clock % 86400 < 6 * 3600 || clock % 86400 >= 19 * 3600
  const x0 = tx * SIZE, z0 = tz * SIZE
  const cells = 11, cap = 36
  let deer = false, fox = false, waterfowl = 0, geese = 0, hedgehog = false
  for (let i = 0; i < cells * cells && animals.length < cap; i++) {
    const cell = (base + i * 47) % (cells * cells)
    const key = seed(base + cell * 977)
    const x = x0 + (cell % cells + .13 + random(key + 1) * .74) * SIZE / cells
    const z = z0 + (Math.floor(cell / cells) + .13 + random(key + 2) * .74) * SIZE / cells
    const centre = ground.surface(x, z)
    const swimming = wet(ground, centre)
    const kind = centre.kind
    if (swimming ? winter || waterfowl >= 8 : !open(ground, centre)) continue
    const roll = random(key + 3), yaw = random(key + 4) * Math.PI * 2
    let species: Species, count = 1, spread = 1.55
    if (swimming) {
      if (!around.some(([dx, dz]) => open(ground, ground.surface(x + dx * 15, z + dz * 15)))) continue
      species = roll < .24 ? 'swan' : roll < .83 ? 'duck' : 'seagull'
      count = species === 'swan' ? 2 : 2 + (key & 1)
      spread = species === 'swan' ? 2.2 : 1.48
    } else if (dusk && (square.has(kind) || park.has(kind)) && roll < .24) {
      species = 'jackdaw'
      count = 3 + key % 2
      spread = 1.28
    } else if (square.has(kind) && cafes.some(([u,v]) => (x-u)**2 + (z-v)**2 < 24**2) && roll < .65) {
      species = 'seagull'
      count = 3
    } else if (woods.has(kind)) {
      if (!deer && roll < .12 && around.filter(([dx, dz]) => {
        const p = ground.surface(x + dx * 10, z + dz * 10)
        return woods.has(p.kind) && open(ground, p)
      }).length >= 5) {
        species = key & 1 ? 'whitetail_buck' : 'roe_deer'
        count = 2
        spread = 3.4
      } else if (!fox && roll < .11) species = 'fox'
      else if (roll < .43) species = 'squirrel'
      else if (roll < .76) { species = 'great_tit'; count = 2 + (key & 1) }
      else if (roll < .91) species = 'magpie'
      else species = 'hare'
    } else if (kind === 'meadow' && season === 'summer' && geese < 6 && roll < .55 &&
      around.some(([dx,dz]) => wet(ground, ground.surface(x + dx * 36, z + dz * 36)))) {
      species = 'goose'
      count = 14 + key % 7
      spread = 1.53
    } else if (centre.y < 5 && around.some(([dx, dz]) => wet(ground, ground.surface(x + dx * 11, z + dz * 11)))) {
      species = roll < .52 ? 'seagull' : roll < .8 || season !== 'summer' || geese >= 6 ? 'duck' : 'goose'
      count = species === 'goose' ? 3 : 2 + (key & 1)
    } else if (park.has(kind)) {
      if (night && kind === 'meadow' && roll < .53 && (hedgehog || roll >= .21)) { species = 'rabbit'; count = 3 + key % 4 }
      else if (!hedgehog && !winter && night && roll < .21) species = 'hedgehog'
      else if (kind === 'meadow' && roll < .32) { species = 'rabbit'; count = 2 }
      else if (roll < .23) species = 'hare'
      else if (roll < .39) { species = 'rabbit'; count = 1 + (key & 1) }
      else if (roll < .53) species = 'squirrel'
      else if (roll < .69) { species = 'great_tit'; count = 2 }
      else if (roll < .79) species = 'magpie'
      else if (roll < .9) species = 'crow'
      else { species = 'pigeon'; count = 3 + (key & 1) }
    } else if (square.has(kind)) {
      if (roll > .83) continue
      // By the harbour the gulls wait for somebody to drop a pie.
      if (roll < .45 && around.some(([dx, dz]) => wet(ground, ground.surface(x + dx * 55, z + dz * 55)))) { species = 'seagull'; count = 3 }
      else if (roll < .49) { species = 'pigeon'; count = 3 + key % 3; spread = 1.18 }
      else if (roll < .7) { species = 'crow'; count = 1 + (key & 1) }
      else species = 'magpie'
    } else continue

    for (let mate = 0; mate < count && animals.length < cap; mate++) {
      const id = key + mate * 71
      const angle = yaw + mate * 2.4
      const gap = mate ? spread * Math.sqrt(mate) * (.9 + random(id + 6) * .45) : 0
      const px = x + Math.sin(angle) * gap, pz = z + Math.cos(angle) * gap
      if (px < x0 || pz < z0 || px >= x0 + SIZE || pz >= z0 + SIZE) continue
      const sp = mate && species === 'whitetail_buck' ? 'whitetail_doe' : mate === 1 && species === 'duck' ? 'mallard_hen' : species
      const margin = clearance(sp)
      const valid = swimming ? waterSpot(ground, px, pz, margin) : isSafeWildlifeSpot(ground, px, pz, margin).ok
      if (!valid) {
        if (!mate) break
        continue
      }
      // Ponds keep their own level. The open sea is drawn at one plane above its bed.
      const foot = ground.surface(px, pz)
      if ((sp === 'goose' || sp === 'rabbit') && kind === 'meadow' && foot.kind !== kind) continue
      const y = swimming ? Math.max(ground.meta?.sea ?? .2, foot.y) : foot.y
      animals.push({sentinel:sp==='goose'&&mate===0, feeding:sp==='seagull'&&!swimming&&count===3&&square.has(kind),species:sp, x:px, y, z:pz, yaw:yaw + random(id + 7) - .5,
        scale:.93 + .14 * random(id + 9), seed:id, swimming})
      if (swimming) waterfowl++
      if (sp === 'goose') geese++
      if (sp === 'fox') fox = true
      if (sp === 'hedgehog') hedgehog = true
      if (sp === 'whitetail_buck' || sp === 'roe_deer') deer = true
    }
  }
  return animals
}
