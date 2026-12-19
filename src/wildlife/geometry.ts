import * as THREE from 'three'
import type {ShapeKit} from '../life/kit.js'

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

export const EYE = 0x15181c
export const NOSE = 0x1c191a

export function spineLoft(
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

export function mergeColored(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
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

export function cone(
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

export function cyl(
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
