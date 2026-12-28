import * as THREE from 'three'
import {isBird, type AnimalRigDef, type AnimClip, type Species} from './models.js'

const reach = new WeakMap<THREE.Group, Float32Array>()

function footArc(geometry: THREE.BufferGeometry) {
  const pos = geometry.getAttribute('position')
  const profile = new Float32Array(33)
  for (let k = 0; k < profile.length; k++) {
    const pitch = (k - 16) * .04
    const c = Math.cos(pitch), s = Math.sin(pitch)
    for (let i = 0; i < pos.count; i++) {
      profile[k] = Math.max(profile[k], pos.getZ(i) * s - pos.getY(i) * c)
    }
  }
  return profile
}

export function instantiateWildlifeRig(def: AnimalRigDef, material: THREE.Material) {
  const root = new THREE.Group()
  const parts: Record<string, THREE.Group> = {}
  const joints = def.parts.map(({name, pivot, geometry}) => {
    const node = new THREE.Group()
    node.name = name
    node.position.set(...pivot)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.matrixAutoUpdate = false
    node.add(mesh)
    if (name.startsWith('leg') && !isBird(def.species)) reach.set(node, footArc(geometry))
    parts[name] = node
    return {node, pivot}
  })
  for (const {name, parent} of def.parts) (parent ? parts[parent] : root).add(parts[name])
  return {root, parts, joints, height: def.height}
}
export type WildlifeRigInstance = ReturnType<typeof instantiateWildlifeRig>

const tau = Math.PI * 2
const pulse = (t: number, a: number, b: number) => t > a && t < b ? Math.sin(Math.PI * (t - a) / (b - a)) ** 2 : 0

export function strideLength(sp: Species) {
  if (sp === 'great_tit') return .12
  if (sp === 'squirrel' || sp === 'rabbit') return .44
  if (sp === 'hare') return .74
  if (sp === 'hedgehog') return .14
  if (sp === 'fox') return .73
  if (!isBird(sp)) return 1.28
  if (sp === 'swan') return .5
  if (sp === 'goose' || sp === 'seagull') return .36
  return .235
}

function stride(leg: THREE.Group, body: THREE.Group, t: number, distance: number, foot?: THREE.Group) {
  const u = t % 1
  const swing = u > .6 ? (u - .6) / .4 : 0
  const weight = swing ? Math.cos(swing * Math.PI) : 2 * u / .6 - 1
  const height = leg.position.y
  const angle = Math.asin(Math.max(-.57, Math.min(.57, weight * distance * .3 / height)))
  leg.rotation.x = angle - body.rotation.x
  const arc = reach.get(leg)
  let length = height
  if (arc) {
    const u = angle / .04 + 16, i = Math.floor(u)
    length = arc[i] + (arc[i + 1] - arc[i]) * (u - i)
  } else if (foot) {
    foot.rotation.x = -angle
    length += foot.position.y * (1 - Math.cos(angle)) + foot.position.z * Math.sin(angle)
  }
  leg.position.y = length + height * .26 * Math.sin(swing * Math.PI) -
    body.position.y - leg.position.x * body.rotation.z
}

const feeding = {
  pigeon: [.67, 1.36], seagull: [.42, 1.43], duck: [.43, 1.25], mallard_hen: [.43, 1.25],
  jackdaw: [.59, 1.26], crow: [.59, 1.26], magpie: [.59, 1.26], great_tit: [.49, 1.27], goose: [.4, 1.51], swan: [.38, 1.21],
}

export function poseWildlife(rig: WildlifeRigInstance, sp: Species, clip: AnimClip, u: number, spread = 1, bank = 0) {
  for (const {node, pivot} of rig.joints) {
    node.position.set(...pivot)
    node.rotation.set(0, 0, 0)
    node.visible = true
  }
  const p = rig.parts, {body, head} = p
  const t = u - Math.floor(u)
  const wave = Math.sin(t * tau), beat = Math.cos(t * tau)
  const moving = clip === 'move' || clip === 'flee', alert = clip === 'alert', flee = clip === 'flee'
  const scan = alert ? .1 * wave : .34 * wave + .12 * Math.sin(3 * t * tau)
  if (isBird(sp)) {
    const long = sp === 'goose' || sp === 'swan'
    const duck = sp === 'duck' || sp === 'mallard_hen'
    const waterfowl = long || duck
    const flying = clip === 'fly'
    p.wingL.visible = p.wingR.visible = !flying
    p.flightL.visible = p.flightR.visible = flying
    if (flying) {
      const glide = sp === 'seagull' || sp === 'swan'
      const flap = (.11 + wave * (glide ? .54 : .87)) * spread
      const fold = (1 - spread) * 1.49
      p.flightL.rotation.set(.11 * beat, -fold, -flap, 'ZYX')
      p.flightR.rotation.set(.11 * beat, fold, flap, 'ZYX')
      body.rotation.set(-.19 * (1 - spread) + .032 * wave, 0, bank)
      head.rotation.x = (long ? 1.33 : duck ? .55 : .3) * spread
      p.face.rotation.x = -head.rotation.x - body.rotation.x
      p.legL.rotation.x = p.legR.rotation.x = spread * 1.39
      if (p.footL) p.footL.rotation.x = p.footR.rotation.x = spread * 1.41
    } else if (clip === 'swim') {
      p.legL.visible = p.legR.visible = false
      const dip = pulse(t, .44, .82) * (sp === 'seagull' ? .49 : 1)
      body.position.y += .008 * wave
      body.rotation.set(.032 * wave + dip * .2, 0, .03 * beat)
      head.rotation.set(.08 + dip * (long ? 1.62 : 1.27), scan * (1 - dip), 0)
      p.face.rotation.x = dip * (long ? -.88 : -.4)
    } else if (moving) {
      if (sp === 'great_tit') {
        body.position.y = .036 * Math.sin(t * Math.PI)
        body.rotation.x = .18 * wave
      } else {
        const length = strideLength(sp)
        body.rotation.z = wave * (waterfowl ? .085 : .024)
        body.position.y = Math.abs(wave) * .004
        stride(p.legL, body, t, length, p.footL)
        stride(p.legR, body, t + .5, length, p.footR)
      }
      head.rotation.set(.09 * wave, .12 * beat, 0)
      if (!waterfowl) head.position.z += Math.sin(t * tau * 2) * rig.height * .042
    } else {
      const peck = alert ? 0 : pulse(t, .4, .61) + pulse(t, .67, .84)
      const [lean, dip] = feeding[sp]
      head.rotation.set(dip * peck - (alert ? .24 : 0), scan * (1 - peck), 0)
      p.face.rotation.x = (long ? -.72 : -.23) * peck
      body.rotation.x = peck * lean
      p.legL.rotation.x = p.legR.rotation.x = -body.rotation.x
      const hip = p.legL.position
      body.position.y = hip.y * (1 - Math.cos(body.rotation.x)) + hip.z * Math.sin(body.rotation.x)
    }
    return
  }

  if (sp === 'squirrel' || sp === 'hare' || sp === 'rabbit') {
    const hop = moving ? Math.sin(t * Math.PI) : 0
    const pitch = -.22 * Math.sin(t * tau) * hop
    body.position.y = hop * (sp === 'hare' ? .13 : .067) * (flee ? 1.32 : 1)
    body.rotation.x = pitch
    p.legBL.rotation.x = p.legBR.rotation.x = hop * (.45 + .62 * beat)
    head.rotation.set(-pitch * .5 + (alert ? -.16 : .04), moving ? scan * .23 : scan, 0)
    if (sp === 'squirrel') {
      const nibble = moving || alert ? 0 : Math.sin(t * tau * 5)
      head.rotation.x += .09 * nibble
      p.arms.rotation.x = .48 * hop - .12 * nibble
      p.tail.rotation.set(.19 * wave - .52 * hop, 0, .15 * Math.sin(3 * t * tau))
    } else {
      p.legFL.rotation.x = p.legFR.rotation.x = -.52 * hop
      p.earL.rotation.set(-.84 * hop - .16 * pulse(t, .16, .29), 0, .13 + .08 * wave)
      p.earR.rotation.set(-.84 * hop - .25 * pulse(t, .62, .77), 0, -.16 + .07 * beat)
    }
    return
  }

  if (moving) {
    const length = strideLength(sp)
    body.position.y = Math.abs(wave) * rig.height * .021
    body.rotation.z = wave * .025
    stride(p.legFL, body, t, length)
    stride(p.legFR, body, t + .5, length)
    stride(p.legBL, body, t + .5, length)
    stride(p.legBR, body, t, length)
    head.rotation.x = .055 * beat
  } else head.rotation.y = scan
  if (p.neck) {
    const graze = moving || alert ? 0 : pulse(t, .14, .94)
    p.neck.rotation.x = 1.93 * graze + (moving ? .19 : 0)
    head.rotation.x -= p.neck.rotation.x * .675
    head.rotation.y *= 1 - graze
    p.tail.rotation.set(flee && sp !== 'roe_deer' ? 2.12 : .12 * beat, 0, .22 * wave)
  } else if (sp === 'fox') {
    head.rotation.x += moving ? .13 : alert ? -.17 : .56 * pulse(t, .32, .91)
    p.tail.rotation.x = (flee ? .43 : .15) + wave * .08
    p.tail.rotation.y = (moving ? .28 : .13) * beat
  } else {
    head.rotation.x += alert ? .25 : .1 * Math.sin(t * tau * 3)
    head.rotation.y *= .54
  }
}
