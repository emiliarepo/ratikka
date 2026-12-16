import * as THREE from 'three'
import {SIZE, type Ground} from '../core/spatial.js'
import {seed} from '../life/kit.js'
import {ALL_SPECIES, createWildlifeRigs, type AnimalRigDef, type PartDef, type Species} from './models.js'

export interface WildlifeThreat {
  x: number
  z: number
  speed: number
  radius: number
}

export interface WildlifeFrame {
  dt: number
  clock: number
  focus: {x: number; y: number; z: number}
  forward: {x: number; z: number}
  season: string
  detail: number
  mobile: boolean
  threats: readonly WildlifeThreat[]
}

export interface HabitatSample {
  x: number
  y: number
  z: number
  species: Species
  yaw: number
  scale: number
  seed: number
}

type AnimalState = 'idle' | 'move' | 'flee' | 'fly'

interface LiveAnimal {
  id: number
  species: Species
  homeX: number
  homeZ: number
  x: number
  y: number
  z: number
  yaw: number
  scale: number
  state: AnimalState
  stateTimer: number
  targetX: number
  targetZ: number
  phase: number
  flyAlt: number
  flyDirX: number
  flyDirZ: number
  flySpeed: number
  seed: number
}

const FORBIDDEN = new Set([
  'water',
  'asphalt',
  'cycle',
  'tracks',
  'track',
  'ballast',
  'crossing',
  'roadsetts',
  'asphalt cycleway',
  'concrete roadway',
  'platform',
])

const FOREST_KINDS = new Set(['trees', 'shrub'])
const PARK_KINDS = new Set(['meadow', 'garden', 'gravel', 'soil'])
const SQUARE_KINDS = new Set(['granite', 'setts', 'pavement', 'asphalt pavement'])
const SHORE_KINDS = new Set(['quay', 'sand', 'rock', 'decking'])

const IS_BIRD: Record<Species, boolean> = {
  pigeon: true,
  seagull: true,
  duck: true,
  crow: true,
  goose: true,
  squirrel: false,
  hare: false,
  fox: false,
  roe_deer: false,
  whitetail_buck: false,
  whitetail_doe: false,
}

const MOVE_SPEED: Record<Species, number> = {
  pigeon: 0.72,
  seagull: 0.85,
  duck: 0.68,
  crow: 0.88,
  goose: 0.78,
  squirrel: 1.55,
  hare: 1.85,
  fox: 2.35,
  roe_deer: 2.55,
  whitetail_buck: 2.65,
  whitetail_doe: 2.6,
}

const TILE_SIZE = SIZE
const TAU = Math.PI * 2

function hash01(n: number): number {
  return (seed(n) & 0xffffff) / 0x1000000
}

// Pure safety check: ensures (x, z) is dry, unblocked, not on any active vehicle/rail/deck path,
// not on a steep cliff, and keeps a clear margin from roads/tracks/walls.
export function isSafeWildlifeSpot(
  ground: Pick<Ground, 'surface'>,
  x: number,
  z: number,
  margin = 2.2,
): {ok: boolean; y: number; kind: string} {
  const s = ground.surface(x, z)
  if (!s || s.blocked || s.missing || s.object) return {ok: false, y: 0, kind: 'blocked'}
  const kind = s.kind ?? 'water'
  if (FORBIDDEN.has(kind)) return {ok: false, y: s.y, kind}

  // Keep a clear buffer away from active roads, tram tracks, walls, and steep cliffs.
  const r = margin
  const offsets: readonly (readonly [number, number])[] = [[r, 0], [-r, 0], [0, r], [0, -r]]
  for (const [dx, dz] of offsets) {
    const n = ground.surface(x + dx, z + dz)
    if (!n || n.missing || n.object) return {ok: false, y: s.y, kind}
    if (n.blocked && n.kind !== 'water') return {ok: false, y: s.y, kind}
    const nk = n.kind ?? 'water'
    if (nk === 'asphalt' || nk === 'tracks' || nk === 'track' || nk === 'ballast' || nk === 'roadsetts' || nk === 'concrete roadway') {
      return {ok: false, y: s.y, kind}
    }
    if (Math.abs(n.y - s.y) > 0.78) return {ok: false, y: s.y, kind}
  }
  return {ok: true, y: s.y, kind}
}

function nearWater(ground: Pick<Ground, 'surface'>, x: number, z: number): boolean {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    const n = ground.surface(x + Math.cos(a) * 11, z + Math.sin(a) * 11)
    if (n && n.kind === 'water') return true
  }
  return false
}

function countForestNeighbors(ground: Pick<Ground, 'surface'>, x: number, z: number): number {
  let hits = 0
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    const n = ground.surface(x + Math.cos(a) * 9, z + Math.sin(a) * 9)
    if (n && !n.blocked && n.kind && FOREST_KINDS.has(n.kind)) hits++
  }
  return hits
}

// Deterministically pick authentic Helsinki wildlife species for a tile based on real terrain habitats.
export function sampleTileHabitats(
  ground: Pick<Ground, 'surface'>,
  tx: number,
  tz: number,
  season: string,
): HabitatSample[] {
  const out: HabitatSample[] = []
  const baseSeed = ((tx * 73856093) ^ (tz * 19349663)) >>> 0
  const winter = season === 'winter'
  const x0 = tx * TILE_SIZE
  const z0 = tz * TILE_SIZE

  // Probe a deterministic 7x7 jittered grid across the 192m tile (49 fast lookups, cached once per tile).
  const cells = 7
  const step = TILE_SIZE / cells
  const tileCap = 18
  let deerGroups = 0
  let foxCount = 0

  const addFlock = (
    species: Species,
    x: number,
    y: number,
    z: number,
    yaw: number,
    s0: number,
    extra: number,
    spacing: number,
    margin: number,
  ) => {
    out.push({x, y, z, species, yaw, scale: 0.93 + hash01(s0 + 6) * 0.14, seed: s0})
    for (let k = 0; k < extra && out.length < tileCap; k++) {
      const ang = yaw + (k + 1) * 1.95 + hash01(s0 + 20 + k) * 0.6
      const dist = spacing * (0.65 + hash01(s0 + 40 + k) * 0.7)
      const cx = x + Math.cos(ang) * dist
      const cz = z + Math.sin(ang) * dist
      const mate = isSafeWildlifeSpot(ground, cx, cz, margin)
      if (mate.ok) {
        out.push({
          x: cx,
          y: mate.y,
          z: cz,
          species,
          yaw: yaw + (hash01(s0 + 60 + k) - 0.5) * 2.2,
          scale: 0.92 + hash01(s0 + 80 + k) * 0.14,
          seed: s0 + 17 * (k + 1),
        })
      }
    }
  }

  for (let gx = 0; gx < cells && out.length < tileCap; gx++) {
    for (let gz = 0; gz < cells && out.length < tileCap; gz++) {
      const s0 = seed(baseSeed + gx * 31 + gz * 97)
      const x = x0 + (gx + 0.15 + hash01(s0 + 1) * 0.7) * step
      const z = z0 + (gz + 0.15 + hash01(s0 + 2) * 0.7) * step
      const spot = isSafeWildlifeSpot(ground, x, z, 1.4)
      if (!spot.ok) continue

      const roll = hash01(s0 + 3)
      const yaw = hash01(s0 + 4) * TAU
      const water = nearWater(ground, x, z)

      if (FOREST_KINDS.has(spot.kind)) {
        const wideOk = isSafeWildlifeSpot(ground, x, z, 2.2).ok
        const depth = countForestNeighbors(ground, x, z)
        if (wideOk && depth >= 4 && deerGroups < 2 && roll < 0.36) {
          deerGroups++
          // Deep forest: White-tailed Deer family (buck + 1-2 does) or Roe Deer pair!
          if (hash01(s0 + 5) < 0.65) {
            out.push({x, y: spot.y, z, species: 'whitetail_buck', yaw, scale: 0.96 + hash01(s0 + 6) * 0.08, seed: s0})
            for (let k = 0; k < 2 && out.length < tileCap; k++) {
              const ang = yaw + 1.3 + k * 1.4
              const dx = Math.cos(ang) * (2.6 + k * 0.9), dz = Math.sin(ang) * (2.6 + k * 0.9)
              const mate = isSafeWildlifeSpot(ground, x + dx, z + dz, 2.2)
              if (mate.ok) {
                out.push({x: x + dx, y: mate.y, z: z + dz, species: 'whitetail_doe', yaw: yaw + 0.35 - k * 0.4, scale: 0.95 + hash01(s0 + 7 + k) * 0.09, seed: s0 + 11 * (k + 1)})
              }
            }
          } else {
            addFlock('roe_deer', x, spot.y, z, yaw, s0, 1, 2.5, 2.2)
          }
        } else if (wideOk && foxCount < 2 && roll < 0.56) {
          foxCount++
          out.push({x, y: spot.y, z, species: 'fox', yaw, scale: 0.95 + hash01(s0 + 6) * 0.1, seed: s0})
        } else if (roll < 0.88) {
          out.push({x, y: spot.y, z, species: 'squirrel', yaw, scale: 0.94 + hash01(s0 + 6) * 0.12, seed: s0})
        }
        continue
      }

      if (water && (SHORE_KINDS.has(spot.kind) || PARK_KINDS.has(spot.kind) || SQUARE_KINDS.has(spot.kind))) {
        if (roll < 0.48) {
          addFlock('seagull', x, spot.y, z, yaw, s0, 1 + (s0 & 1), 1.7, 1.4)
        } else if (roll < 0.74) {
          addFlock('duck', x, spot.y, z, yaw, s0, 1 + (s0 & 1), 1.3, 1.4)
        } else if (!winter && roll < 0.95) {
          // Lively Helsinki waterfront barnacle goose gaggle (3-4 geese)!
          addFlock('goose', x, spot.y, z, yaw, s0, 2 + (s0 & 1), 1.5, 1.4)
        }
        continue
      }

      if (PARK_KINDS.has(spot.kind)) {
        if (!winter && roll < 0.28) {
          addFlock('goose', x, spot.y, z, yaw, s0, 2 + (s0 & 1), 1.6, 1.4)
        } else if (roll < 0.48) {
          out.push({x, y: spot.y, z, species: 'hare', yaw, scale: 0.94 + hash01(s0 + 6) * 0.12, seed: s0})
        } else if (roll < 0.66) {
          out.push({x, y: spot.y, z, species: 'squirrel', yaw, scale: 0.95 + hash01(s0 + 6) * 0.1, seed: s0})
        } else if (roll < 0.82) {
          addFlock('crow', x, spot.y, z, yaw, s0, 1, 1.4, 1.4)
        } else if (roll < 0.95) {
          addFlock('pigeon', x, spot.y, z, yaw, s0, 2 + (s0 & 1), 1.1, 1.4)
        }
        continue
      }

      if (SQUARE_KINDS.has(spot.kind)) {
        if (roll < 0.42) {
          // Classic Helsinki city-square pigeon flock (3-5 pigeons)!
          addFlock('pigeon', x, spot.y, z, yaw, s0, 2 + (s0 % 3), 1.0, 1.35)
        } else if (roll < 0.62) {
          addFlock('crow', x, spot.y, z, yaw, s0, s0 & 1, 1.5, 1.35)
        }
      }
    }
  }
  return out
}

// Lightweight per-part InstancedMesh pool so all 11 articulated species render in minimal draw calls!
interface PartBatch {
  mesh: THREE.InstancedMesh
  count: number
  cap: number
  castsShadow: boolean
}

const SHADOW_SPECIES = new Set<Species>(['goose', 'fox', 'roe_deer', 'whitetail_buck', 'whitetail_doe'])

class WildlifeRenderer {
  readonly group = new THREE.Group()
  private material = new THREE.MeshLambertMaterial({vertexColors: true})
  private defs: Record<Species, AnimalRigDef>
  private batches = new Map<string, PartBatch>()
  private shadows = true

  // Zero-allocation scratch transforms
  private mRoot = new THREE.Matrix4()
  private mPart = new THREE.Matrix4()
  private mLocal = new THREE.Matrix4()
  private mBody = new THREE.Matrix4()
  private mHead = new THREE.Matrix4()
  private vPos = new THREE.Vector3()
  private vScale = new THREE.Vector3()
  private qRot = new THREE.Quaternion()
  private eRot = new THREE.Euler()

  constructor() {
    this.group.name = 'City wildlife'
    this.defs = createWildlifeRigs()
    for (const sp of ALL_SPECIES) {
      const def = this.defs[sp]
      for (const part of def.parts) {
        this.createBatch(sp, part, 8)
      }
    }
  }

  private createBatch(sp: Species, part: PartDef, cap: number): PartBatch {
    const key = sp + ':' + part.name
    const castsShadow = part.name === 'body' && SHADOW_SPECIES.has(sp)
    const mesh = new THREE.InstancedMesh(part.geometry, this.material, cap)
    mesh.count = 0
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.castShadow = this.shadows && castsShadow
    mesh.receiveShadow = true
    this.group.add(mesh)
    const batch: PartBatch = {mesh, count: 0, cap, castsShadow}
    this.batches.set(key, batch)
    return batch
  }

  private push(key: string, mat: THREE.Matrix4) {
    const b = this.batches.get(key)
    if (!b) return
    if (b.count === b.cap) {
      const nextCap = b.cap * 2
      const next = new THREE.InstancedMesh(b.mesh.geometry, this.material, nextCap)
      next.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      next.frustumCulled = false
      next.matrixAutoUpdate = false
      next.castShadow = this.shadows && b.castsShadow
      next.receiveShadow = true
      next.instanceMatrix.array.set(b.mesh.instanceMatrix.array)
      next.count = b.count
      this.group.remove(b.mesh)
      b.mesh.dispose()
      this.group.add(next)
      b.mesh = next
      b.cap = nextCap
    }
    b.mesh.setMatrixAt(b.count++, mat)
  }

  reset() {
    for (const b of this.batches.values()) b.count = 0
  }

  flush() {
    for (const b of this.batches.values()) {
      b.mesh.count = b.count
      b.mesh.visible = b.count > 0
      if (b.count > 0) {
        b.mesh.instanceMatrix.clearUpdateRanges()
        b.mesh.instanceMatrix.addUpdateRange(0, b.count * 16)
        b.mesh.instanceMatrix.needsUpdate = true
      }
    }
  }

  setShadows(on: boolean) {
    this.shadows = on
    for (const b of this.batches.values()) b.mesh.castShadow = on && b.castsShadow
  }

  dispose() {
    for (const b of this.batches.values()) {
      this.group.remove(b.mesh)
      b.mesh.dispose()
    }
    for (const def of Object.values(this.defs)) {
      for (const p of def.parts) p.geometry.dispose()
    }
    this.material.dispose()
    this.batches.clear()
  }

  private composeLocal(
    px: number, py: number, pz: number,
    rx = 0, ry = 0, rz = 0,
    sx = 1, sy = 1, sz = 1,
    order: THREE.EulerOrder = 'XYZ',
  ) {
    this.eRot.set(rx, ry, rz, order)
    this.qRot.setFromEuler(this.eRot)
    this.vPos.set(px, py, pz)
    this.vScale.set(sx, sy, sz)
    this.mLocal.compose(this.vPos, this.qRot, this.vScale)
  }

  // Emit one animated articulated animal into the instanced batches (zero heap allocations).
  draw(a: LiveAnimal) {
    const def = this.defs[a.species]
    const t = ((a.phase % 1) + 1) % 1
    const moving = a.state === 'move' || a.state === 'flee'
    const flying = a.state === 'fly'
    const sp = a.species

    // Root world transform
    this.eRot.set(0, a.yaw, 0, 'XYZ')
    this.qRot.setFromEuler(this.eRot)
    this.vPos.set(a.x, a.y + a.flyAlt, a.z)
    this.vScale.set(a.scale, a.scale, a.scale)
    this.mRoot.compose(this.vPos, this.qRot, this.vScale)

    // Compute body transform first
    let bodyY = 0, bodyRx = 0, bodyRz = 0
    if (IS_BIRD[sp]) {
      if (flying) {
        const flap = Math.sin(t * TAU * 2)
        const flapCos = Math.cos(t * TAU * 2)
        bodyY = 0.08 - flapCos * 0.032
        bodyRx = 0.22 + flap * 0.06
        bodyRz = Math.sin(t * TAU) * 0.05
      } else if (moving) {
        const stride = Math.sin(t * TAU * 2)
        const waddle = sp === 'duck' || sp === 'goose'
        bodyY = Math.abs(stride) * 0.013
        bodyRz = stride * (waddle ? 0.13 : 0.05)
        bodyRx = waddle ? 0.04 : 0.02
      } else {
        // Gentle idle breathing + occasional peck
        const peck = t > 0.62 && t < 0.88 ? Math.sin(((t - 0.62) / 0.26) * Math.PI) : 0
        bodyRx = peck * 0.22
      }
    } else if (sp === 'squirrel') {
      if (moving) {
        const hop = Math.sin(t * Math.PI)
        bodyY = hop * 0.11
        bodyRx = hop * 0.4
      } else {
        bodyRx = -Math.sin(t * TAU) * 0.04
      }
    } else if (sp === 'hare') {
      if (moving) {
        const hp = (t * 2) % 1
        const air = hp < 0.62 ? Math.sin((hp / 0.62) * Math.PI) : 0
        bodyY = air * 0.14
        bodyRx = hp < 0.62 ? -Math.cos((hp / 0.62) * Math.PI) * 0.3 : 0.04
      }
    } else {
      // Fox & Deer
      if (moving) {
        const ang = t * TAU * 2
        const isFox = sp === 'fox'
        bodyY = Math.abs(Math.cos(ang)) * (isFox ? 0.03 : 0.048)
        bodyRx = Math.sin(ang * 2) * 0.035
        bodyRz = Math.sin(ang) * 0.025
      }
    }

    this.composeLocal(0, bodyY, 0, bodyRx, 0, bodyRz)
    this.mBody.multiplyMatrices(this.mRoot, this.mLocal)
    this.push(sp + ':body', this.mBody)

    // Emit child parts relative to body (or head for hare ears)
    for (let i = 1; i < def.parts.length; i++) {
      const part = def.parts[i]
      const [px, py, pz] = part.pivot
      let rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1
      let dz = 0
      let order: THREE.EulerOrder = 'XYZ'

      if (IS_BIRD[sp]) {
        const stride = moving ? Math.sin(t * TAU * 2) : 0
        const peck = !moving && !flying && t > 0.62 && t < 0.88 ? Math.sin(((t - 0.62) / 0.26) * Math.PI) : 0
        if (part.name === 'head') {
          if (flying) {
            rx = -0.18 - Math.sin(t * TAU * 2) * 0.05
          } else if (moving) {
            const bobber = sp === 'pigeon' || sp === 'crow'
            dz = bobber ? Math.sin(t * TAU * 4) * 0.012 : 0
            rx = bobber ? Math.sin(t * TAU * 4) * 0.12 : 0.04
            ry = Math.sin(t * TAU) * 0.16
          } else {
            rx = peck * (sp === 'goose' ? 0.56 : 0.7)
            ry = Math.sin(t * TAU) * 0.32 * (1 - peck)
          }
        } else if (part.name === 'wingL' || part.name === 'wingR') {
          const left = part.name === 'wingL'
          if (flying) {
            const flap = Math.sin(t * TAU * 2)
            const flapCos = Math.cos(t * TAU * 2)
            const amp = sp === 'goose' ? 0.62 : sp === 'seagull' ? 0.68 : 0.78
            const flapAngle = 0.08 + flap * amp
            order = 'ZYX'
            sx = 0.7; sy = 0.72; sz = 1.48
            rx = flapCos * 0.16
            ry = left ? 1.42 : -1.42
            rz = left ? -flapAngle : flapAngle
          } else if (moving) {
            rz = (left ? -1 : 1) * stride * 0.03
          }
        } else if (part.name === 'legL' || part.name === 'legR') {
          const left = part.name === 'legL'
          if (flying) rx = 1.15
          else if (moving) rx = (left ? stride : -stride) * (sp === 'duck' || sp === 'goose' ? 0.4 : 0.46)
        }
      } else if (sp === 'squirrel') {
        const hop = moving ? Math.sin(t * Math.PI) : 0
        if (part.name === 'head') {
          rx = moving ? -hop * 0.22 : 0.1 + Math.sin(t * TAU * 4) * 0.08
          ry = Math.sin(t * TAU) * 0.26
        } else if (part.name === 'arms') {
          rx = moving ? hop * 0.35 : -0.14 + Math.sin(t * TAU * 4) * 0.14
        } else if (part.name === 'tail') {
          rx = -hop * 0.42 + Math.sin(t * TAU * 2) * 0.22
          rz = Math.sin(t * TAU) * 0.1
        } else if (part.name === 'legBL' || part.name === 'legBR') {
          rx = hop * 0.72
        }
      } else if (sp === 'hare') {
        const hp = (t * 2) % 1
        const air = moving && hp < 0.62 ? Math.sin((hp / 0.62) * Math.PI) : 0
        if (part.name === 'head') {
          rx = moving ? Math.cos((hp / 0.62) * Math.PI) * 0.16 : 0.04
          ry = Math.sin(t * TAU) * 0.22
        } else if (part.name === 'earL' || part.name === 'earR') {
          const left = part.name === 'earL'
          rx = 0.08 - air * 0.46
          rz = (left ? 1 : -1) * (0.12 + Math.sin(t * TAU * 2) * 0.07)
        } else if (part.name === 'legFL' || part.name === 'legFR') {
          rx = -air * 0.62
        } else if (part.name === 'legBL' || part.name === 'legBR') {
          rx = air * 0.85
        }
      } else {
        // Fox, Roe Deer, White-tailed Buck & Doe
        const ang = t * TAU * 2
        const swingA = moving ? Math.sin(ang) : 0
        const swingB = moving ? Math.sin(ang + Math.PI) : 0
        const isFox = sp === 'fox'
        const isWT = sp === 'whitetail_buck' || sp === 'whitetail_doe'
        const legAmp = isFox ? 0.54 : 0.44
        if (part.name === 'head') {
          rx = moving ? -bodyRx * 0.8 + Math.sin(ang) * 0.05 : Math.sin(t * TAU) * 0.08
          ry = Math.sin(t * TAU) * (moving ? 0.14 : 0.28)
        } else if (part.name === 'tail') {
          if (isFox) {
            ry = Math.sin(ang) * (moving ? 0.28 : 0.12)
            rx = 0.06 + Math.cos(ang) * 0.08
          } else if (isWT) {
            // White-tail flag lifts high when startled/fleeing!
            rx = a.state === 'flee' ? -1.15 : moving ? -0.58 - Math.sin(t * TAU) * 0.28 : -0.14
            ry = Math.sin(ang * 1.5) * (moving ? 0.22 : 0.06)
          } else {
            rx = -0.14 + Math.sin(ang) * 0.08
          }
        } else if (part.name === 'legFL' || part.name === 'legBR') {
          rx = swingA * legAmp
        } else if (part.name === 'legFR' || part.name === 'legBL') {
          rx = swingB * legAmp
        }
      }

      this.composeLocal(px, py, pz + dz, rx, ry, rz, sx, sy, sz, order)
      const parentMat = part.parent === 'head' ? this.mHead : this.mBody
      this.mPart.multiplyMatrices(parentMat, this.mLocal)
      if (part.name === 'head') this.mHead.copy(this.mPart)
      this.push(sp + ':' + part.name, this.mPart)
    }
  }
}

export function createWildlife(ground: Ground) {
  const renderer = new WildlifeRenderer()
  const tileCache = new Map<string, LiveAnimal[]>()
  let lastSeason = ''
  let nextId = 1

  function getTileAnimals(tx: number, tz: number, season: string): LiveAnimal[] {
    if (season !== lastSeason) {
      tileCache.clear()
      lastSeason = season
    }
    const key = tx + '_' + tz
    let list = tileCache.get(key)
    if (list) return list

    // Only populate if the terrain tile is actually loaded in Ground
    if (!ground.tiles.has(key)) return []
    const samples = sampleTileHabitats(ground, tx, tz, season)
    list = samples.map(s => ({
      id: nextId++,
      species: s.species,
      homeX: s.x,
      homeZ: s.z,
      x: s.x,
      y: s.y,
      z: s.z,
      yaw: s.yaw,
      scale: s.scale,
      state: hash01(s.seed + 29) < 0.55 ? 'idle' : 'move',
      stateTimer: 1.5 + hash01(s.seed + 31) * 4.5,
      targetX: s.x,
      targetZ: s.z,
      phase: hash01(s.seed + 37),
      flyAlt: 0,
      flyDirX: Math.sin(s.yaw),
      flyDirZ: Math.cos(s.yaw),
      flySpeed: 0,
      seed: s.seed,
    }))

    // Bound cache size so long rides never accumulate memory
    if (tileCache.size > 48) {
      const oldest = tileCache.keys().next().value
      if (oldest !== undefined) tileCache.delete(oldest)
    }
    tileCache.set(key, list)
    return list
  }

  function pickWanderTarget(a: LiveAnimal, tickSeed: number) {
    const rad = IS_BIRD[a.species] ? 5.5 : a.species === 'squirrel' || a.species === 'hare' ? 7.0 : 12.0
    for (let attempt = 0; attempt < 4; attempt++) {
      const ang = hash01(a.seed + tickSeed + attempt * 13) * TAU
      const dist = (0.35 + hash01(a.seed + tickSeed + attempt * 17 + 3) * 0.65) * rad
      const tx = a.homeX + Math.cos(ang) * dist
      const tz = a.homeZ + Math.sin(ang) * dist
      if (isSafeWildlifeSpot(ground, tx, tz).ok) {
        a.targetX = tx
        a.targetZ = tz
        return true
      }
    }
    return false
  }

  function stepAnimal(a: LiveAnimal, dt: number, clock: number, threats: readonly WildlifeThreat[]) {
    const bird = IS_BIRD[a.species]

    // Check nearby trams or walking player for scattering / startling!
    if (a.state !== 'fly') {
      const alertRange = bird ? 11.5 : a.species === 'fox' || a.species === 'roe_deer' || a.species === 'whitetail_buck' || a.species === 'whitetail_doe' ? 16.5 : 8.5
      let threatX = 0, threatZ = 0, closest = Infinity
      for (let i = 0; i < threats.length; i++) {
        const th = threats[i]
        const dx = a.x - th.x
        const dz = a.z - th.z
        const r = alertRange + th.radius + Math.min(6, Math.abs(th.speed) * 0.45)
        const d2 = dx * dx + dz * dz
        if (d2 < r * r && d2 < closest) {
          closest = d2
          threatX = th.x
          threatZ = th.z
        }
      }
      if (closest < Infinity) {
        const d = Math.sqrt(closest) || 0.1
        const awayX = (a.x - threatX) / d
        const awayZ = (a.z - threatZ) / d
        if (bird) {
          a.state = 'fly'
          a.stateTimer = 4.2 + hash01(a.seed + Math.floor(clock)) * 2.2
          a.flyDirX = awayX
          a.flyDirZ = awayZ
          a.flySpeed = a.species === 'goose' || a.species === 'seagull' ? 7.2 : 6.2
          a.yaw = Math.atan2(awayX, awayZ)
        } else {
          a.state = 'flee'
          a.stateTimer = 3.2
          const tx = a.x + awayX * 14
          const tz = a.z + awayZ * 14
          if (isSafeWildlifeSpot(ground, tx, tz).ok) {
            a.targetX = tx
            a.targetZ = tz
          } else {
            pickWanderTarget(a, Math.floor(clock * 7))
          }
        }
      }
    }

    if (a.state === 'fly') {
      a.stateTimer -= dt
      // Gentle banking arc while climbing away, then return smoothly to home perch after a few seconds
      const bank = (a.seed & 1 ? 1 : -1) * 0.42 * dt
      const c = Math.cos(bank), s = Math.sin(bank)
      const nx = a.flyDirX * c - a.flyDirZ * s
      const nz = a.flyDirX * s + a.flyDirZ * c
      a.flyDirX = nx
      a.flyDirZ = nz
      a.x += nx * a.flySpeed * dt
      a.z += nz * a.flySpeed * dt
      a.yaw = Math.atan2(nx, nz)
      a.flyAlt = Math.min(11, a.flyAlt + 3.4 * dt)
      a.phase += dt * 1.45

      if (a.stateTimer <= 0) {
        // Softly reset back near home spot once out of the immediate scatter
        const spot = isSafeWildlifeSpot(ground, a.homeX, a.homeZ)
        a.x = a.homeX
        a.z = a.homeZ
        a.y = spot.ok ? spot.y : a.y
        a.flyAlt = 0
        a.state = 'idle'
        a.stateTimer = 3.0 + hash01(a.seed + Math.floor(clock)) * 3.0
      }
      return
    }

    a.stateTimer -= dt
    if (a.state === 'idle') {
      a.phase += dt * 0.42
      if (a.stateTimer <= 0) {
        if (pickWanderTarget(a, Math.floor(clock * 3))) {
          a.state = 'move'
          a.stateTimer = 3.0 + hash01(a.seed + Math.floor(clock * 5)) * 4.5
        } else {
          a.stateTimer = 2.5
        }
      }
      return
    }

    // Move or flee along safe ground
    const dx = a.targetX - a.x
    const dz = a.targetZ - a.z
    const dist = Math.hypot(dx, dz)
    if (dist < 0.35 || a.stateTimer <= 0) {
      a.state = 'idle'
      a.stateTimer = 2.2 + hash01(a.seed + Math.floor(clock * 11)) * 4.0
      return
    }

    const baseSpeed = MOVE_SPEED[a.species]
    const speed = a.state === 'flee' ? baseSpeed * 1.65 : baseSpeed
    const step = Math.min(dist, speed * dt)
    const nx = a.x + (dx / dist) * step
    const nz = a.z + (dz / dist) * step
    const nextSpot = isSafeWildlifeSpot(ground, nx, nz)
    if (!nextSpot.ok) {
      a.state = 'idle'
      a.stateTimer = 1.8
      return
    }

    a.x = nx
    a.z = nz
    a.y = nextSpot.y
    const targetYaw = Math.atan2(dx, dz)
    const delta = Math.atan2(Math.sin(targetYaw - a.yaw), Math.cos(targetYaw - a.yaw))
    a.yaw += delta * Math.min(1, dt * 7.5)
    a.phase += dt * (a.state === 'flee' ? 1.35 : 0.85)
  }

  return {
    group: renderer.group,
    update(frame: WildlifeFrame) {
      const dt = Math.min(0.1, Math.max(0, frame.dt))
      const maxDist = frame.detail === 0 ? 72 : frame.detail === 1 ? 102 : 136
      const maxDist2 = maxDist * maxDist
      const cap = frame.detail === 0 ? 26 : frame.mobile && frame.detail === 1 ? 42 : frame.detail === 1 ? 52 : 84

      const cx = Math.floor(frame.focus.x / TILE_SIZE)
      const cz = Math.floor(frame.focus.z / TILE_SIZE)
      const span = frame.detail === 0 ? 1 : 1

      renderer.reset()
      let drawn = 0
      for (let tx = cx - span; tx <= cx + span; tx++) {
        for (let tz = cz - span; tz <= cz + span; tz++) {
          const list = getTileAnimals(tx, tz, frame.season)
          for (let i = 0; i < list.length; i++) {
            const a = list[i]
            const dx = a.x - frame.focus.x
            const dz = a.z - frame.focus.z
            const d2 = dx * dx + dz * dz
            if (d2 > maxDist2) continue
            if (dt > 0) stepAnimal(a, dt, frame.clock, frame.threats)
            // Frustum / behind-camera cull
            const along = dx * frame.forward.x + dz * frame.forward.z
            if (along < -10 && d2 > 144) continue
            if (drawn < cap) {
              renderer.draw(a)
              drawn++
            }
          }
        }
      }
      renderer.flush()
    },
    setShadows(on: boolean) {
      renderer.setShadows(on)
    },
    dispose() {
      tileCache.clear()
      renderer.dispose()
    },
  }
}
