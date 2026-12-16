import * as THREE from 'three'
import {shape, type ShapeKit} from '../life/kit.js'

export type Species =
  | 'pigeon'
  | 'seagull'
  | 'duck'
  | 'crow'
  | 'goose'
  | 'squirrel'
  | 'hare'
  | 'fox'
  | 'roe_deer'
  | 'whitetail_buck'
  | 'whitetail_doe'

export type AnimClip = 'idle' | 'move' | 'fly'

export interface PartDef {
  name: string
  parent?: string
  pivot: readonly [number, number, number]
  geometry: THREE.BufferGeometry
}

export interface AnimalRigDef {
  species: Species
  name: string
  habitat: string
  category: 'bird' | 'mammal'
  height: number
  parts: PartDef[]
}

interface SpineRing {
  x?: number
  y: number
  z: number
  rx: number
  ry: number
  color: number
  belly?: number
  top?: number
  flatBottom?: number
  tiltX?: number
}

const EYE = 0x15181c
const NOSE = 0x1c191a

// Continuous sculpted low-poly loft along a 3D spine in the YZ symmetry plane.
// Cross-sections automatically orient perpendicular to the spine tangent (horizontal torsos,
// vertical necks/legs, and S-curved tails all loft cleanly with outward-facing normals).
function spineLoft(
  rings: readonly SpineRing[],
  sides = 8,
  capStart = true,
  capEnd = true,
): THREE.BufferGeometry {
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const cMid = new THREE.Color()
  const cTop = new THREE.Color()
  const cBelly = new THREE.Color()
  const cOut = new THREE.Color()

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r]
    const cx = ring.x ?? 0
    const cy = ring.y
    const cz = ring.z
    const flat = ring.flatBottom ?? 0

    // Compute smooth spine tangent in the YZ plane
    const prev = rings[Math.max(0, r - 1)]
    const next = rings[Math.min(rings.length - 1, r + 1)]
    let ty = next.y - prev.y
    let tz = next.z - prev.z
    const tLen = Math.hypot(ty, tz)
    if (tLen > 1e-5) {
      ty /= tLen
      tz /= tLen
    } else {
      ty = 0
      tz = 1
    }
    // Orthonormal ring "up" in YZ plane perpendicular to tangent (for +Z tangent -> +Y up)
    const uy = tz
    const uz = -ty

    cMid.setHex(ring.color)
    cTop.setHex(ring.top ?? ring.color)
    cBelly.setHex(ring.belly ?? ring.color)

    const base = pos.length / 3
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2
      const sx = Math.sin(a)
      let sy = Math.cos(a)
      if (sy < 0 && flat > 0) sy *= 1 - flat * 0.45

      const lx = sx * ring.rx
      const ly = sy * ring.ry
      const wy = cy + ly * uy
      const wz = cz + ly * uz

      pos.push(cx + lx, wy, wz)

      if (sy > 0.2 && ring.top !== undefined) {
        cOut.copy(cMid).lerp(cTop, Math.min(1, (sy - 0.2) / 0.55))
      } else if (sy < -0.15 && ring.belly !== undefined) {
        cOut.copy(cMid).lerp(cBelly, Math.min(1, (-sy - 0.15) / 0.55))
      } else {
        cOut.copy(cMid)
      }
      col.push(cOut.r, cOut.g, cOut.b)

      if (r > 0) {
        const nextI = base + ((i + 1) % sides)
        const prevI = base - sides + i
        const prevNextI = base - sides + ((i + 1) % sides)
        // Outward-facing CCW winding
        idx.push(prevI, base + i, prevNextI, prevNextI, base + i, nextI)
      }
    }
  }

  if (capStart) {
    const first = rings[0]
    const ci = pos.length / 3
    cMid.setHex(first.color)
    pos.push(first.x ?? 0, first.y, first.z)
    col.push(cMid.r, cMid.g, cMid.b)
    for (let i = 0; i < sides; i++) {
      idx.push(ci, i, (i + 1) % sides)
    }
  }
  if (capEnd) {
    const last = rings[rings.length - 1]
    const base = (rings.length - 1) * sides
    const ci = pos.length / 3
    cMid.setHex(last.color)
    pos.push(last.x ?? 0, last.y, last.z)
    col.push(cMid.r, cMid.g, cMid.b)
    for (let i = 0; i < sides; i++) {
      idx.push(ci, base + ((i + 1) % sides), base + i)
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// Merge indexed vertex-colored BufferGeometries (preserving per-vertex colors from spineLoft + shape).
function mergeColored(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vCount = 0
  let iCount = 0
  for (const g of geoms) {
    vCount += g.attributes.position.count
    iCount += g.index ? g.index.count : g.attributes.position.count
  }
  const pos = new Float32Array(vCount * 3)
  const norm = new Float32Array(vCount * 3)
  const col = new Float32Array(vCount * 3)
  const idx = new Uint32Array(iCount)
  let vOff = 0
  let iOff = 0
  for (const g of geoms) {
    const p = g.attributes.position.array as Float32Array
    const n = g.attributes.normal.array as Float32Array
    const c = g.attributes.color.array as Float32Array
    const vc = g.attributes.position.count
    pos.set(p, vOff * 3)
    norm.set(n, vOff * 3)
    col.set(c, vOff * 3)
    if (g.index) {
      const gi = g.index.array
      for (let i = 0; i < gi.length; i++) idx[iOff + i] = gi[i] + vOff
      iOff += gi.length
    } else {
      for (let i = 0; i < vc; i++) idx[iOff + i] = vOff + i
      iOff += vc
    }
    vOff += vc
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3))
  out.setAttribute('color', new THREE.BufferAttribute(col, 3))
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  return out
}

function cone(
  kit: ShapeKit,
  color: number,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  rx = 0,
  ry = 0,
  rz = 0,
  n = 7,
) {
  kit.add(new THREE.ConeGeometry(r, h, n), color, x, y, z, rx, ry, rz)
}

function cyl(
  kit: ShapeKit,
  color: number,
  x: number,
  y: number,
  z: number,
  rt: number,
  rb: number,
  h: number,
  rx = 0,
  ry = 0,
  rz = 0,
  n = 7,
) {
  kit.add(new THREE.CylinderGeometry(rt, rb, h, n), color, x, y, z, rx, ry, rz)
}

// Sculpted tapered low-poly bird wing pivoted at shoulder (0,0,0), extending smoothly back (-z).
function makeBirdWing(
  side: -1 | 1,
  wingColor: number,
  tipColor: number,
  barColor: number | null,
  len: number,
  chord: number,
  thick: number,
): THREE.BufferGeometry {
  const main = spineLoft([
    {x: side * thick * 0.25, y: -chord * 0.36, z: -len * 1.02, rx: thick * 0.28, ry: chord * 0.14, color: tipColor},
    {x: side * thick * 0.45, y: -chord * 0.26, z: -len * 0.72, rx: thick * 0.55, ry: chord * 0.32, color: tipColor, top: wingColor},
    {x: side * thick * 0.6, y: -chord * 0.14, z: -len * 0.38, rx: thick * 0.75, ry: chord * 0.44, color: wingColor},
    {x: side * thick * 0.45, y: -chord * 0.04, z: -len * 0.1, rx: thick * 0.65, ry: chord * 0.36, color: wingColor},
    {x: side * thick * 0.15, y: 0.0, z: 0.01, rx: thick * 0.32, ry: chord * 0.2, color: wingColor},
  ], 6)
  if (barColor === null) return main
  return mergeColored([
    main,
    shape(k => {
      k.box(barColor, side * (thick * 0.92), -chord * 0.1, -len * 0.36, thick * 0.3, chord * 0.16, len * 0.46, -0.22, side * 0.04, side * 0.08)
      k.box(barColor, side * (thick * 0.88), -chord * 0.24, -len * 0.46, thick * 0.28, chord * 0.14, len * 0.4, -0.22, side * 0.04, side * 0.08)
    }),
  ])
}

function makeBirdLeg(color: number, len: number, webbed: boolean): THREE.BufferGeometry {
  return shape(k => {
    cyl(k, color, 0, -len * 0.48, 0, 0.0085, 0.007, len, 0, 0, 0, 6)
    if (webbed) {
      k.box(color, 0, -len + 0.006, 0.02, 0.036, 0.01, 0.052)
    } else {
      k.box(color, 0, -len + 0.005, 0.018, 0.014, 0.009, 0.044)
      k.box(color, 0.012, -len + 0.005, 0.022, 0.008, 0.008, 0.032, 0, 0.35, 0)
      k.box(color, -0.012, -len + 0.005, 0.022, 0.008, 0.008, 0.032, 0, -0.35, 0)
    }
  })
}

// 1. City Pigeon (Pulu)
function buildPigeon(): AnimalRigDef {
  const bodyC = 0x8d98a6, breast = 0xa9b2bc, neck = 0x3b7d72, neckHi = 0x6b548e
  const wingC = 0x74808e, bar = 0x2b323b, tailC = 0x525b66, foot = 0xc97b7a, beak = 0x4b4a4e

  const body = mergeColored([
    spineLoft([
      {y: 0.088, z: -0.155, rx: 0.032, ry: 0.018, color: tailC},
      {y: 0.118, z: -0.095, rx: 0.066, ry: 0.054, color: bodyC, belly: breast},
      {y: 0.148, z: -0.01, rx: 0.082, ry: 0.072, color: bodyC, belly: breast},
      {y: 0.168, z: 0.062, rx: 0.072, ry: 0.064, color: breast},
      {y: 0.195, z: 0.086, rx: 0.048, ry: 0.044, color: neckHi, top: neck},
    ], 8),
    shape(k => {
      k.box(tailC, 0, 0.096, -0.175, 0.064, 0.014, 0.095, 0.25)
      k.box(bar, 0, 0.085, -0.214, 0.066, 0.013, 0.024, 0.25)
    }),
  ])

  const head = mergeColored([
    spineLoft([
      {y: -0.012, z: -0.005, rx: 0.042, ry: 0.036, color: neck},
      {y: 0.022, z: 0.004, rx: 0.045, ry: 0.044, color: bodyC},
      {y: 0.048, z: 0.008, rx: 0.038, ry: 0.036, color: bodyC},
      {y: 0.054, z: 0.035, rx: 0.022, ry: 0.02, color: bodyC},
    ], 8),
    shape(k => {
      cone(k, beak, 0, 0.045, 0.068, 0.012, 0.036, Math.PI / 2 + 0.14)
      k.ball(0xe8e4dc, 0, 0.054, 0.05, 0.011, 0.008, 0.009)
      for (const s of [-1, 1]) {
        k.ball(0xd98e32, s * 0.035, 0.056, 0.024, 0.01, 0.01, 0.008)
        k.ball(EYE, s * 0.039, 0.056, 0.027, 0.0065, 0.0065, 0.0065)
      }
    }),
  ])

  return {
    species: 'pigeon',
    name: 'Pigeon (Pulu)',
    habitat: 'Squares & streets',
    category: 'bird',
    height: 0.30,
    parts: [
      {name: 'body', pivot: [0, 0, 0], geometry: body},
      {name: 'head', parent: 'body', pivot: [0, 0.205, 0.084], geometry: head},
      {name: 'wingL', parent: 'body', pivot: [-0.072, 0.172, 0.028], geometry: makeBirdWing(-1, wingC, bar, bar, 0.165, 0.082, 0.024)},
      {name: 'wingR', parent: 'body', pivot: [0.072, 0.172, 0.028], geometry: makeBirdWing(1, wingC, bar, bar, 0.165, 0.082, 0.024)},
      {name: 'legL', parent: 'body', pivot: [-0.034, 0.095, 0.004], geometry: makeBirdLeg(foot, 0.095, false)},
      {name: 'legR', parent: 'body', pivot: [0.034, 0.095, 0.004], geometry: makeBirdLeg(foot, 0.095, false)},
    ],
  }
}

// 2. Herring Gull (Lokki)
function buildSeagull(): AnimalRigDef {
  const white = 0xf4f5f7, mantle = 0x8e9ca8, tip = 0x262b31, beak = 0xe8b938, spot = 0xc93b2b, foot = 0xe0b550

  const body = mergeColored([
    spineLoft([
      {y: 0.178, z: -0.195, rx: 0.044, ry: 0.02, color: white},
      {y: 0.196, z: -0.105, rx: 0.078, ry: 0.064, color: white, top: mantle},
      {y: 0.212, z: 0.005, rx: 0.088, ry: 0.076, color: white, top: mantle},
      {y: 0.228, z: 0.095, rx: 0.076, ry: 0.072, color: white},
      {y: 0.275, z: 0.122, rx: 0.048, ry: 0.046, color: white},
    ], 8),
    shape(k => {
      k.box(white, 0, 0.18, -0.215, 0.078, 0.015, 0.095, 0.12)
    }),
  ])

  const head = mergeColored([
    spineLoft([
      {y: -0.01, z: -0.006, rx: 0.044, ry: 0.044, color: white},
      {y: 0.045, z: 0.006, rx: 0.048, ry: 0.046, color: white},
      {y: 0.072, z: 0.02, rx: 0.052, ry: 0.046, color: white},
      {y: 0.068, z: 0.062, rx: 0.028, ry: 0.026, color: white},
    ], 8),
    shape(k => {
      cone(k, beak, 0, 0.062, 0.102, 0.017, 0.074, Math.PI / 2 + 0.06)
      k.ball(spot, 0, 0.053, 0.112, 0.0085, 0.0085, 0.009)
      for (const s of [-1, 1]) {
        k.ball(0xe8d068, s * 0.042, 0.078, 0.036, 0.011, 0.011, 0.009)
        k.ball(EYE, s * 0.046, 0.078, 0.039, 0.007, 0.007, 0.007)
      }
    }),
  ])

  return {
    species: 'seagull',
    name: 'Herring Gull (Lokki)',
    habitat: 'Waterfront & quays',
    category: 'bird',
    height: 0.41,
    parts: [
      {name: 'body', pivot: [0, 0, 0], geometry: body},
      {name: 'head', parent: 'body', pivot: [0, 0.28, 0.122], geometry: head},
      {name: 'wingL', parent: 'body', pivot: [-0.078, 0.238, 0.042], geometry: makeBirdWing(-1, mantle, tip, null, 0.245, 0.088, 0.026)},
      {name: 'wingR', parent: 'body', pivot: [0.078, 0.238, 0.042], geometry: makeBirdWing(1, mantle, tip, null, 0.245, 0.088, 0.026)},
      {name: 'legL', parent: 'body', pivot: [-0.042, 0.138, -0.005], geometry: makeBirdLeg(foot, 0.138, true)},
      {name: 'legR', parent: 'body', pivot: [0.042, 0.138, -0.005], geometry: makeBirdLeg(foot, 0.138, true)},
    ],
  }
}

// 3. Mallard Duck (Sinisorsa)
function buildDuck(): AnimalRigDef {
  const headC = 0x1e6b4c, ring = 0xf5f3ed, breast = 0x7c3f2c, bodyC = 0xb5aba0
  const wingC = 0x7d756d, speculum = 0x2b5fa8, rump = 0x26292e, bill = 0xe8bd38, foot = 0xd9742b

  const body = mergeColored([
    spineLoft([
      {y: 0.156, z: -0.185, rx: 0.038, ry: 0.034, color: rump},
      {y: 0.148, z: -0.115, rx: 0.086, ry: 0.068, color: bodyC, top: wingC},
      {y: 0.146, z: -0.005, rx: 0.102, ry: 0.078, color: bodyC},
      {y: 0.162, z: 0.095, rx: 0.088, ry: 0.072, color: breast},
      {y: 0.215, z: 0.118, rx: 0.048, ry: 0.044, color: breast},
    ], 8),
    shape(k => {
      cone(k, 0xf2efe8, 0, 0.178, -0.215, 0.024, 0.06, -Math.PI / 2 - 0.55)
    }),
  ])

  const head = mergeColored([
    spineLoft([
      {y: 0.0, z: 0.0, rx: 0.044, ry: 0.042, color: ring},
      {y: 0.018, z: 0.002, rx: 0.044, ry: 0.042, color: headC},
      {y: 0.068, z: 0.01, rx: 0.054, ry: 0.05, color: headC},
      {y: 0.088, z: 0.022, rx: 0.046, ry: 0.042, color: headC},
    ], 8),
    shape(k => {
      k.ball(bill, 0, 0.072, 0.085, 0.027, 0.014, 0.046, 0.08)
      for (const s of [-1, 1]) {
        k.ball(EYE, s * 0.043, 0.09, 0.036, 0.0095, 0.0095, 0.0095)
      }
    }),
  ])

  return {
    species: 'duck',
    name: 'Mallard Duck (Sorsa)',
    habitat: 'Parks & shorelines',
    category: 'bird',
    height: 0.35,
    parts: [
      {name: 'body', pivot: [0, 0, 0], geometry: body},
      {name: 'head', parent: 'body', pivot: [0, 0.222, 0.118], geometry: head},
      {name: 'wingL', parent: 'body', pivot: [-0.09, 0.176, 0.035], geometry: makeBirdWing(-1, wingC, rump, speculum, 0.20, 0.082, 0.024)},
      {name: 'wingR', parent: 'body', pivot: [0.09, 0.176, 0.035], geometry: makeBirdWing(1, wingC, rump, speculum, 0.20, 0.082, 0.024)},
      {name: 'legL', parent: 'body', pivot: [-0.046, 0.082, -0.005], geometry: makeBirdLeg(foot, 0.082, true)},
      {name: 'legR', parent: 'body', pivot: [0.046, 0.082, -0.005], geometry: makeBirdLeg(foot, 0.082, true)},
    ],
  }
}

// 4. Hooded Crow (Varis) — iconic Helsinki ash-grey mantle + glossy black head, bib, wings & tail!
function buildCrow(): AnimalRigDef {
  const black = 0x22262c, sheen = 0x2f3640, grey = 0x9aa1a8, greyLight = 0xb3b9bf, foot = 0x26292e

  const body = mergeColored([
    spineLoft([
      {y: 0.155, z: -0.185, rx: 0.036, ry: 0.02, color: black},
      {y: 0.182, z: -0.10, rx: 0.072, ry: 0.06, color: grey, belly: greyLight},
      {y: 0.212, z: 0.0, rx: 0.082, ry: 0.072, color: grey, belly: greyLight},
      {y: 0.242, z: 0.082, rx: 0.068, ry: 0.064, color: grey, top: black},
      {y: 0.278, z: 0.105, rx: 0.048, ry: 0.046, color: black},
    ], 8),
    shape(k => {
      // Glossy black throat bib + sturdy black tail fan
      k.box(black, 0, 0.152, -0.228, 0.074, 0.015, 0.125, 0.24)
      k.ball(black, 0, 0.242, 0.118, 0.048, 0.042, 0.04)
    }),
  ])

  const head = mergeColored([
    spineLoft([
      {y: -0.008, z: -0.004, rx: 0.042, ry: 0.04, color: black},
      {y: 0.038, z: 0.008, rx: 0.048, ry: 0.044, color: sheen},
      {y: 0.056, z: 0.025, rx: 0.044, ry: 0.04, color: black},
      {y: 0.052, z: 0.062, rx: 0.024, ry: 0.022, color: black},
    ], 8),
    shape(k => {
      // Strong corvid bill
      cone(k, 0x1a1d22, 0, 0.046, 0.102, 0.018, 0.076, Math.PI / 2 + 0.12)
      for (const s of [-1, 1]) {
        k.ball(0x3a3e45, s * 0.039, 0.06, 0.036, 0.0095, 0.0095, 0.008)
        k.ball(EYE, s * 0.042, 0.06, 0.039, 0.0065, 0.0065, 0.0065)
      }
    }),
  ])

  return {
    species: 'crow',
    name: 'Hooded Crow (Varis)',
    habitat: 'City & parks',
    category: 'bird',
    height: 0.39,
    parts: [
      {name: 'body', pivot: [0, 0, 0], geometry: body},
      {name: 'head', parent: 'body', pivot: [0, 0.285, 0.105], geometry: head},
      {name: 'wingL', parent: 'body', pivot: [-0.074, 0.228, 0.032], geometry: makeBirdWing(-1, black, sheen, null, 0.225, 0.088, 0.025)},
      {name: 'wingR', parent: 'body', pivot: [0.074, 0.228, 0.032], geometry: makeBirdWing(1, black, sheen, null, 0.225, 0.088, 0.025)},
      {name: 'legL', parent: 'body', pivot: [-0.038, 0.135, 0.0], geometry: makeBirdLeg(foot, 0.135, false)},
      {name: 'legR', parent: 'body', pivot: [0.038, 0.135, 0.0], geometry: makeBirdLeg(foot, 0.135, false)},
    ],
  }
}

// 5. Barnacle Goose (Valkoposkihanhi) — iconic Helsinki summer park/shoreline goose!
function buildGoose(): AnimalRigDef {
  const black = 0x20242a, white = 0xf6f6f2, grey = 0x8f979f, bar = 0x3b4048, belly = 0xe8e8e2

  const body = mergeColored([
    spineLoft([
      {y: 0.262, z: -0.245, rx: 0.046, ry: 0.034, color: white, top: black},
      {y: 0.258, z: -0.135, rx: 0.112, ry: 0.092, color: grey, belly},
      {y: 0.268, z: 0.0, rx: 0.126, ry: 0.105, color: grey, belly},
      {y: 0.295, z: 0.122, rx: 0.104, ry: 0.095, color: black},
      {y: 0.345, z: 0.155, rx: 0.056, ry: 0.054, color: black},
    ], 8),
    shape(k => {
      k.box(black, 0, 0.272, -0.275, 0.084, 0.018, 0.085, 0.18)
    }),
  ])

  const head = mergeColored([
    // Graceful upright black goose neck -> black crown + crisp white face mask!
    spineLoft([
      {y: 0.0, z: 0.0, rx: 0.046, ry: 0.046, color: black},
      {y: 0.095, z: 0.012, rx: 0.036, ry: 0.038, color: black},
      {y: 0.175, z: 0.018, rx: 0.044, ry: 0.044, color: black},
      {y: 0.205, z: 0.036, rx: 0.048, ry: 0.046, color: white, top: black},
      {y: 0.20, z: 0.072, rx: 0.032, ry: 0.03, color: white, top: black},
    ], 8),
    shape(k => {
      // Short neat black goose bill + dark eyes on the white cheeks
      cone(k, black, 0, 0.194, 0.106, 0.016, 0.052, Math.PI / 2 + 0.1)
      for (const s of [-1, 1]) {
        k.ball(EYE, s * 0.038, 0.208, 0.058, 0.0085, 0.0085, 0.0085)
      }
    }),
  ])

  return {
    species: 'goose',
    name: 'Barnacle Goose (Valkoposkihanhi)',
    habitat: 'Parks & waterfronts',
    category: 'bird',
    height: 0.60,
    parts: [
      {name: 'body', pivot: [0, 0, 0], geometry: body},
      {name: 'head', parent: 'body', pivot: [0, 0.345, 0.155], geometry: head},
      {name: 'wingL', parent: 'body', pivot: [-0.112, 0.305, 0.045], geometry: makeBirdWing(-1, grey, black, bar, 0.28, 0.115, 0.03)},
      {name: 'wingR', parent: 'body', pivot: [0.112, 0.305, 0.045], geometry: makeBirdWing(1, grey, black, bar, 0.28, 0.115, 0.03)},
      {name: 'legL', parent: 'body', pivot: [-0.054, 0.185, -0.008], geometry: makeBirdLeg(black, 0.185, true)},
      {name: 'legR', parent: 'body', pivot: [0.054, 0.185, -0.008], geometry: makeBirdLeg(black, 0.185, true)},
    ],
  }
}

// 6. Red Squirrel (Orava) — SCULPTED continuous body + lush tapered S-curved tail (NO BALLS!)
function buildSquirrel(): AnimalRigDef {
  const fur = 0xc65b26, furDark = 0x9c4017, belly = 0xf4ead8, acorn = 0x7c4f28, cap = 0x4f3219

  // Continuous sculpted upright-arched squirrel body
  const body = spineLoft([
    {y: 0.042, z: -0.055, rx: 0.042, ry: 0.036, color: fur, belly},
    {y: 0.088, z: -0.032, rx: 0.064, ry: 0.058, color: fur, belly, flatBottom: 0.3},
    {y: 0.145, z: 0.006, rx: 0.058, ry: 0.054, color: fur, belly},
    {y: 0.195, z: 0.032, rx: 0.042, ry: 0.04, color: fur, belly},
  ], 8)

  // Sculpted cute squirrel head + tufted ears
  const head = mergeColored([
    spineLoft([
      {y: -0.008, z: -0.015, rx: 0.038, ry: 0.034, color: fur},
      {y: 0.018, z: 0.006, rx: 0.048, ry: 0.044, color: fur, belly},
      {y: 0.014, z: 0.048, rx: 0.03, ry: 0.026, color: fur, belly},
      {y: 0.01, z: 0.072, rx: 0.014, ry: 0.012, color: belly},
    ], 8),
    shape(k => {
      k.ball(NOSE, 0, 0.012, 0.078, 0.009, 0.008, 0.008)
      for (const s of [-1, 1]) {
        k.ball(EYE, s * 0.038, 0.028, 0.034, 0.0105, 0.0105, 0.0105)
        cone(k, fur, s * 0.03, 0.068, -0.004, 0.015, 0.042, -0.14, 0, -s * 0.18, 6)
        cone(k, furDark, s * 0.035, 0.09, -0.008, 0.007, 0.024, -0.18, 0, -s * 0.2, 5)
      }
    }),
  ])

  // Continuous sculpted lush S-curved bushy tail (ONE smooth tapered mesh!)
  const tail = spineLoft([
    {y: 0.0, z: 0.0, rx: 0.022, ry: 0.022, color: fur},
    {y: 0.035, z: -0.048, rx: 0.036, ry: 0.038, color: fur, tiltX: -0.5},
    {y: 0.105, z: -0.078, rx: 0.048, ry: 0.052, color: furDark, top: fur, tiltX: -0.2},
    {y: 0.185, z: -0.072, rx: 0.052, ry: 0.056, color: fur, top: furDark, tiltX: 0.25},
    {y: 0.242, z: -0.032, rx: 0.036, ry: 0.038, color: fur, tiltX: 0.7},
    {y: 0.258, z: 0.014, rx: 0.012, ry: 0.012, color: furDark, tiltX: 1.0},
  ], 8)

  // Forepaws holding a cute acorn
  const arms = shape(k => {
    for (const s of [-1, 1]) {
      cyl(k, fur, s * 0.034, -0.012, 0.022, 0.014, 0.012, 0.052, 0.95, 0, -s * 0.25, 6)
    }
    k.ball(acorn, 0, -0.022, 0.052, 0.018, 0.022, 0.018)
    k.ball(cap, 0, -0.006, 0.052, 0.02, 0.009, 0.02)
  })

  const makeHind = (s: -1 | 1) => shape(k => {
    cyl(k, fur, s * 0.012, -0.022, 0.005, 0.026, 0.018, 0.058, 0.35, 0, 0, 6)
    k.box(furDark, s * 0.01, -0.052, 0.028, 0.022, 0.014, 0.054)
  })

  return {
    species: 'squirrel',
    name: 'Red Squirrel (Orava)',
    habitat: 'Parks & woods',
    category: 'mammal',
    height: 0.34,
    parts: [
      {name: 'body', pivot: [0, 0, 0], geometry: body},
      {name: 'head', parent: 'body', pivot: [0, 0.205, 0.035], geometry: head},
      {name: 'tail', parent: 'body', pivot: [0, 0.068, -0.052], geometry: tail},
      {name: 'arms', parent: 'body', pivot: [0, 0.168, 0.038], geometry: arms},
      {name: 'legBL', parent: 'body', pivot: [-0.044, 0.06, -0.015], geometry: makeHind(-1)},
      {name: 'legBR', parent: 'body', pivot: [0.044, 0.06, -0.015], geometry: makeHind(1)},
    ],
  }
}

// 7. City Hare (Citykani) — sculpted continuous body + articulated ears & hopping legs
function buildHare(): AnimalRigDef {
  const fur = 0xa8927c, furLight = 0xc7b6a3, belly = 0xf2ece2, earIn = 0xd99b9b, tailC = 0xf7f5f0

  const body = mergeColored([
    spineLoft([
      {y: 0.095, z: -0.155, rx: 0.055, ry: 0.052, color: fur},
      {y: 0.125, z: -0.065, rx: 0.095, ry: 0.09, color: fur, belly, flatBottom: 0.45},
      {y: 0.138, z: 0.035, rx: 0.082, ry: 0.08, color: fur, belly, flatBottom: 0.4},
      {y: 0.162, z: 0.102, rx: 0.062, ry: 0.064, color: furLight, belly},
    ], 8),
    shape(k => {
      // Fluffy cottontail
      k.ball(tailC, 0, 0.105, -0.172, 0.038, 0.038, 0.038)
    }),
  ])

  const head = mergeColored([
    spineLoft([
      {y: -0.006, z: -0.025, rx: 0.048, ry: 0.046, color: fur},
      {y: 0.018, z: 0.012, rx: 0.058, ry: 0.054, color: fur, belly: furLight},
      {y: 0.012, z: 0.058, rx: 0.038, ry: 0.032, color: furLight},
      {y: 0.008, z: 0.088, rx: 0.018, ry: 0.016, color: furLight},
    ], 8),
    shape(k => {
      k.ball(0xd68989, 0, 0.012, 0.094, 0.011, 0.009, 0.008)
      for (const s of [-1, 1]) {
        k.ball(EYE, s * 0.044, 0.03, 0.036, 0.012, 0.012, 0.011)
      }
    }),
  ])

  const makeEar = (s: -1 | 1) => mergeColored([
    spineLoft([
      {y: 0.0, z: 0.0, rx: 0.016, ry: 0.012, color: fur},
      {y: 0.055, z: -0.014, rx: 0.022, ry: 0.014, color: fur, belly: earIn},
      {y: 0.115, z: -0.032, rx: 0.018, ry: 0.011, color: fur, belly: earIn},
      {y: 0.148, z: -0.042, rx: 0.008, ry: 0.006, color: fur},
    ], 6),
    shape(k => {
      k.box(earIn, 0, 0.072, -0.012, 0.016, 0.088, 0.005, -0.27, 0, -s * 0.05)
    }),
  ])

  const makeFrontLeg = () => shape(k => {
    cyl(k, furLight, 0, -0.042, 0.008, 0.016, 0.014, 0.084, 0.12, 0, 0, 6)
    k.box(furLight, 0, -0.082, 0.022, 0.026, 0.016, 0.038)
  })

  const makeHindLeg = () => shape(k => {
    cyl(k, fur, 0, -0.032, -0.01, 0.038, 0.024, 0.076, -0.25, 0, 0, 7)
    k.box(furLight, 0, -0.078, 0.022, 0.032, 0.018, 0.082)
  })

  return {
    species: 'hare',
    name: 'City Hare (Citykani)',
    habitat: 'Parks & meadows',
    category: 'mammal',
    height: 0.40,
    parts: [
      {name: 'body', pivot: [0, 0, 0], geometry: body},
      {name: 'head', parent: 'body', pivot: [0, 0.195, 0.105], geometry: head},
      {name: 'earL', parent: 'head', pivot: [-0.028, 0.058, -0.004], geometry: makeEar(-1)},
      {name: 'earR', parent: 'head', pivot: [0.028, 0.058, -0.004], geometry: makeEar(1)},
      {name: 'legFL', parent: 'body', pivot: [-0.038, 0.095, 0.095], geometry: makeFrontLeg()},
      {name: 'legFR', parent: 'body', pivot: [0.038, 0.095, 0.095], geometry: makeFrontLeg()},
      {name: 'legBL', parent: 'body', pivot: [-0.068, 0.092, -0.068], geometry: makeHindLeg()},
      {name: 'legBR', parent: 'body', pivot: [0.068, 0.092, -0.068], geometry: makeHindLeg()},
    ],
  }
}

// 8. Red Fox (Kettu) — SCULPTED sleek continuous fox torso, wedge head, flowing brush tail (NO BALLS!)
function buildFox(): AnimalRigDef {
  const orange = 0xd45e22, orangeDark = 0xb54b18, dark = 0x242226, white = 0xf5f0e6

  // One continuous sculpted fox torso from hips -> slender waist -> deep white-bibbed chest -> neck base
  const body = spineLoft([
    {y: 0.315, z: -0.245, rx: 0.068, ry: 0.072, color: orange, belly: white},
    {y: 0.335, z: -0.145, rx: 0.094, ry: 0.092, color: orange, belly: white, flatBottom: 0.3},
    {y: 0.322, z: -0.02, rx: 0.084, ry: 0.082, color: orange, belly: white, flatBottom: 0.35},
    {y: 0.338, z: 0.115, rx: 0.098, ry: 0.102, color: orange, belly: white, flatBottom: 0.25},
    {y: 0.365, z: 0.21, rx: 0.078, ry: 0.088, color: white, top: orange},
    {y: 0.425, z: 0.255, rx: 0.056, ry: 0.062, color: orange, belly: white},
  ], 8)

  // Sculpted stylized wedge fox head with white cheeks & crisp black-tipped ears
  const head = mergeColored([
    spineLoft([
      {y: -0.015, z: -0.03, rx: 0.056, ry: 0.054, color: orange, belly: white},
      {y: 0.025, z: 0.015, rx: 0.082, ry: 0.064, color: orange, belly: white},
      {y: 0.012, z: 0.075, rx: 0.048, ry: 0.04, color: orange, belly: white},
      {y: 0.004, z: 0.145, rx: 0.024, ry: 0.02, color: orange, belly: white},
      {y: 0.002, z: 0.182, rx: 0.013, ry: 0.012, color: NOSE},
    ], 8),
    shape(k => {
      for (const s of [-1, 1]) {
        k.ball(EYE, s * 0.048, 0.04, 0.058, 0.012, 0.012, 0.012)
        // Crisp triangular ears with black tips and cream inner ear
        cone(k, orange, s * 0.052, 0.11, -0.008, 0.03, 0.092, -0.08, 0, -s * 0.2, 5)
        cone(k, dark, s * 0.058, 0.138, -0.011, 0.016, 0.044, -0.08, 0, -s * 0.2, 5)
        cone(k, white, s * 0.05, 0.10, 0.004, 0.016, 0.056, -0.08, 0, -s * 0.2, 5)
      }
    }),
  ])

  // One continuous flowing sculpted brush tail with crisp white tip (ZERO balls!)
  const tail = spineLoft([
    {y: 0.0, z: 0.0, rx: 0.036, ry: 0.036, color: orange},
    {y: -0.022, z: -0.095, rx: 0.064, ry: 0.062, color: orange, top: orangeDark},
    {y: -0.052, z: -0.205, rx: 0.072, ry: 0.068, color: orange, top: orangeDark},
    {y: -0.062, z: -0.315, rx: 0.054, ry: 0.052, color: white},
    {y: -0.052, z: -0.395, rx: 0.016, ry: 0.016, color: white},
  ], 8)

  // Slender tapered fox leg with seamless upper thigh & iconic black sock!
  const makeLeg = (hind: boolean) => mergeColored([
    spineLoft([
      {y: 0.025, z: 0.0, rx: hind ? 0.046 : 0.04, ry: 0.038, color: orange},
      {y: -0.045, z: hind ? -0.012 : 0.004, rx: 0.032, ry: 0.032, color: orange},
      {y: -0.145, z: hind ? -0.022 : 0.0, rx: 0.022, ry: 0.022, color: orange},
      {y: -0.165, z: hind ? -0.018 : 0.0, rx: 0.02, ry: 0.02, color: dark},
      {y: -0.275, z: 0.004, rx: 0.017, ry: 0.017, color: dark},
    ], 7),
    shape(k => {
      k.box(dark, 0, -0.288, 0.016, 0.034, 0.022, 0.048)
    }),
  ])

  return {
    species: 'fox',
    name: 'Red Fox (Kettu)',
    habitat: 'Forests & parks',
    category: 'mammal',
    height: 0.60,
    parts: [
      {name: 'body', pivot: [0, 0, 0], geometry: body},
      {name: 'head', parent: 'body', pivot: [0, 0.435, 0.258], geometry: head},
      {name: 'tail', parent: 'body', pivot: [0, 0.318, -0.238], geometry: tail},
      {name: 'legFL', parent: 'body', pivot: [-0.062, 0.298, 0.145], geometry: makeLeg(false)},
      {name: 'legFR', parent: 'body', pivot: [0.062, 0.298, 0.145], geometry: makeLeg(false)},
      {name: 'legBL', parent: 'body', pivot: [-0.064, 0.298, -0.155], geometry: makeLeg(true)},
      {name: 'legBR', parent: 'body', pivot: [0.064, 0.298, -0.155], geometry: makeLeg(true)},
    ],
  }
}

// Shared sculpted deer builder for Roe Deer, White-tailed Buck, and White-tailed Doe (ZERO BALLS!)
function buildDeerFamily(opts: {
  species: Species
  name: string
  habitat: string
  scale: number
  coat: number
  coatDark: number
  belly: number
  antlers: 'none' | 'roe' | 'whitetail'
  whiteTail: boolean
}): AnimalRigDef {
  const s = opts.scale
  const {coat, coatDark, belly} = opts
  const white = 0xf4efe6
  const hoof = 0x2a2522
  const antlerC = 0xdfd4bf

  // Continuous sculpted deer torso + graceful neck base
  const body = mergeColored([
    spineLoft([
      {y: 0.67 * s, z: -0.35 * s, rx: 0.095 * s, ry: 0.105 * s, color: opts.whiteTail ? coat : white, top: coat},
      {y: 0.69 * s, z: -0.22 * s, rx: 0.145 * s, ry: 0.155 * s, color: coat, top: coatDark, belly, flatBottom: 0.25},
      {y: 0.67 * s, z: -0.02 * s, rx: 0.132 * s, ry: 0.145 * s, color: coat, top: coatDark, belly, flatBottom: 0.3},
      {y: 0.69 * s, z: 0.18 * s, rx: 0.148 * s, ry: 0.162 * s, color: coat, top: coatDark, belly, flatBottom: 0.2},
      {y: 0.74 * s, z: 0.31 * s, rx: 0.102 * s, ry: 0.118 * s, color: coat, belly: white},
    ], 8),
  ])

  // Graceful sculpted neck + wedge head + big expressive ears + optional antlers
  const head = mergeColored([
    spineLoft([
      {y: -0.03 * s, z: -0.04 * s, rx: 0.088 * s, ry: 0.092 * s, color: coat, belly: white},
      {y: 0.12 * s, z: 0.02 * s, rx: 0.068 * s, ry: 0.072 * s, color: coat, belly: white},
      {y: 0.26 * s, z: 0.075 * s, rx: 0.062 * s, ry: 0.064 * s, color: coat, belly: white},
      {y: 0.32 * s, z: 0.115 * s, rx: 0.074 * s, ry: 0.068 * s, color: coat, top: coatDark},
      {y: 0.295 * s, z: 0.215 * s, rx: 0.044 * s, ry: 0.04 * s, color: coat, belly: white},
      {y: 0.275 * s, z: 0.285 * s, rx: 0.026 * s, ry: 0.024 * s, color: white, top: coatDark},
    ], 8),
    shape(k => {
      k.ball(NOSE, 0, 0.275 * s, 0.295 * s, 0.019 * s, 0.016 * s, 0.016 * s)
      for (const side of [-1, 1]) {
        k.ball(EYE, side * 0.056 * s, 0.335 * s, 0.155 * s, 0.014 * s, 0.014 * s, 0.014 * s)
        // Sculpted large expressive deer ears
        k.box(coat, side * 0.082 * s, 0.415 * s, 0.088 * s, 0.036 * s, 0.125 * s, 0.024 * s, -0.18, side * 0.28, -side * 0.52)
        k.box(white, side * 0.08 * s, 0.412 * s, 0.097 * s, 0.02 * s, 0.092 * s, 0.01 * s, -0.18, side * 0.28, -side * 0.52)

        if (opts.antlers === 'roe') {
          // Petite forked Nordic roe deer antlers
          cyl(k, antlerC, side * 0.034 * s, 0.445 * s, 0.112 * s, 0.01 * s, 0.013 * s, 0.145 * s, -0.1, 0, -side * 0.18, 6)
          cyl(k, antlerC, side * 0.056 * s, 0.49 * s, 0.132 * s, 0.007 * s, 0.01 * s, 0.075 * s, 0.35, 0, -side * 0.35, 6)
        } else if (opts.antlers === 'whitetail') {
          // Handsome sweeping forward-curved white-tailed buck antlers with tines!
          const a0 = new THREE.Vector3(side * 0.032 * s, 0.38 * s, 0.115 * s)
          const a1 = new THREE.Vector3(side * 0.095 * s, 0.50 * s, 0.085 * s)
          const a2 = new THREE.Vector3(side * 0.155 * s, 0.575 * s, 0.145 * s)
          const a3 = new THREE.Vector3(side * 0.125 * s, 0.615 * s, 0.245 * s)
          k.rod(antlerC, a0, a1, 0.014 * s, 0.012 * s, 6)
          k.rod(antlerC, a1, a2, 0.012 * s, 0.01 * s, 6)
          k.rod(antlerC, a2, a3, 0.01 * s, 0.006 * s, 6)
          // Brow tine + two upright crown tines
          k.rod(antlerC, a0.clone().lerp(a1, 0.42), new THREE.Vector3(side * 0.045 * s, 0.50 * s, 0.175 * s), 0.009 * s, 0.005 * s, 5)
          k.rod(antlerC, a1.clone().lerp(a2, 0.45), new THREE.Vector3(side * 0.135 * s, 0.645 * s, 0.11 * s), 0.009 * s, 0.005 * s, 5)
          k.rod(antlerC, a2, new THREE.Vector3(side * 0.175 * s, 0.695 * s, 0.18 * s), 0.008 * s, 0.004 * s, 5)
        }
      }
    }),
  ])

  // Tail: white-tailed deer gets the iconic fluffy brown-top / bright-white-underside flag tail!
  const tail = opts.whiteTail
    ? spineLoft([
        {y: 0.0, z: 0.0, rx: 0.028 * s, ry: 0.022 * s, color: coat, belly: white},
        {y: -0.065 * s, z: -0.032 * s, rx: 0.048 * s, ry: 0.032 * s, color: coat, belly: white},
        {y: -0.145 * s, z: -0.045 * s, rx: 0.038 * s, ry: 0.024 * s, color: white, top: coatDark},
        {y: -0.20 * s, z: -0.038 * s, rx: 0.014 * s, ry: 0.012 * s, color: white},
      ], 7)
    : spineLoft([
        {y: 0.0, z: 0.0, rx: 0.025 * s, ry: 0.022 * s, color: white},
        {y: -0.032 * s, z: -0.025 * s, rx: 0.02 * s, ry: 0.018 * s, color: white},
      ], 6)

  // Sculpted graceful tapered deer leg (seamless thigh/shoulder -> knee/hock -> slender cannon -> dark hoof)
  const makeLeg = (hind: boolean) => mergeColored([
    spineLoft([
      {y: 0.055 * s, z: 0.0, rx: (hind ? 0.064 : 0.052) * s, ry: (hind ? 0.072 : 0.058) * s, color: coat},
      {y: -0.095 * s, z: (hind ? -0.022 : 0.008) * s, rx: (hind ? 0.044 : 0.036) * s, ry: (hind ? 0.052 : 0.04) * s, color: coat},
      {y: -0.26 * s, z: (hind ? -0.042 : 0.0) * s, rx: 0.026 * s, ry: 0.028 * s, color: coat},
      {y: -0.44 * s, z: (hind ? -0.018 : 0.0) * s, rx: 0.021 * s, ry: 0.022 * s, color: belly},
      {y: -0.56 * s, z: 0.005 * s, rx: 0.019 * s, ry: 0.02 * s, color: belly},
      {y: -0.615 * s, z: 0.012 * s, rx: 0.022 * s, ry: 0.025 * s, color: hoof},
    ], 7),
  ])

  return {
    species: opts.species,
    name: opts.name,
    habitat: opts.habitat,
    category: 'mammal',
    height: (opts.antlers === 'whitetail' ? 1.52 : 1.24) * s,
    parts: [
      {name: 'body', pivot: [0, 0, 0], geometry: body},
      {name: 'head', parent: 'body', pivot: [0, 0.74 * s, 0.295 * s], geometry: head},
      {name: 'tail', parent: 'body', pivot: [0, 0.695 * s, -0.345 * s], geometry: tail},
      {name: 'legFL', parent: 'body', pivot: [-0.088 * s, 0.615 * s, 0.195 * s], geometry: makeLeg(false)},
      {name: 'legFR', parent: 'body', pivot: [0.088 * s, 0.615 * s, 0.195 * s], geometry: makeLeg(false)},
      {name: 'legBL', parent: 'body', pivot: [-0.092 * s, 0.615 * s, -0.22 * s], geometry: makeLeg(true)},
      {name: 'legBR', parent: 'body', pivot: [0.092 * s, 0.615 * s, -0.22 * s], geometry: makeLeg(true)},
    ],
  }
}

export const ALL_SPECIES: readonly Species[] = [
  'pigeon',
  'seagull',
  'duck',
  'crow',
  'goose',
  'squirrel',
  'hare',
  'fox',
  'roe_deer',
  'whitetail_buck',
  'whitetail_doe',
]

export function createWildlifeRigs(): Record<Species, AnimalRigDef> {
  return {
    pigeon: buildPigeon(),
    seagull: buildSeagull(),
    duck: buildDuck(),
    crow: buildCrow(),
    goose: buildGoose(),
    squirrel: buildSquirrel(),
    hare: buildHare(),
    fox: buildFox(),
    roe_deer: buildDeerFamily({
      species: 'roe_deer',
      name: 'Roe Deer (Metsäkauris)',
      habitat: 'Forests & woods',
      scale: 0.96,
      coat: 0xb98554,
      coatDark: 0x996b40,
      belly: 0xd9b791,
      antlers: 'roe',
      whiteTail: false,
    }),
    whitetail_buck: buildDeerFamily({
      species: 'whitetail_buck',
      name: 'White-tailed Buck (Pukki)',
      habitat: 'Deep forests',
      scale: 1.18,
      coat: 0xa47c56,
      coatDark: 0x826040,
      belly: 0xe6dac8,
      antlers: 'whitetail',
      whiteTail: true,
    }),
    whitetail_doe: buildDeerFamily({
      species: 'whitetail_doe',
      name: 'White-tailed Doe (Naaras)',
      habitat: 'Forests & clearings',
      scale: 1.08,
      coat: 0xb08963,
      coatDark: 0x8f6b49,
      belly: 0xebe0cf,
      antlers: 'none',
      whiteTail: true,
    }),
  }
}
