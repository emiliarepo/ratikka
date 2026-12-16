import * as THREE from 'three'
import type {AnimalRigDef, AnimClip, Species} from './models.js'

export interface WildlifeRigInstance {
  root: THREE.Group
  parts: Record<string, THREE.Group>
  basePos: Record<string, readonly [number, number, number]>
}

export function instantiateWildlifeRig(
  def: AnimalRigDef,
  material: THREE.Material,
): WildlifeRigInstance {
  const root = new THREE.Group()
  const parts: Record<string, THREE.Group> = {}
  const basePos: Record<string, readonly [number, number, number]> = {}

  for (const part of def.parts) {
    const g = new THREE.Group()
    g.name = part.name
    g.position.set(part.pivot[0], part.pivot[1], part.pivot[2])
    const mesh = new THREE.Mesh(part.geometry, material)
    g.add(mesh)
    parts[part.name] = g
    basePos[part.name] = part.pivot
  }

  for (const part of def.parts) {
    const g = parts[part.name]
    if (part.parent && parts[part.parent]) {
      parts[part.parent].add(g)
    } else {
      root.add(g)
    }
  }

  return {root, parts, basePos}
}

function resetPose(rig: WildlifeRigInstance) {
  for (const name of Object.keys(rig.parts)) {
    const g = rig.parts[name]
    const b = rig.basePos[name]
    g.position.set(b[0], b[1], b[2])
    g.rotation.set(0, 0, 0)
    g.scale.set(1, 1, 1)
  }
}

const TAU = Math.PI * 2

// Pose a wildlife rig cleanly at normalized loop phase u in [0, 1) for seamless looping.
export function poseWildlife(
  rig: WildlifeRigInstance,
  species: Species,
  clip: AnimClip,
  u: number,
) {
  resetPose(rig)
  const t = ((u % 1) + 1) % 1
  const p = rig.parts
  const body = p.body
  const head = p.head
  const tail = p.tail

  if (species === 'pigeon' || species === 'seagull' || species === 'duck' || species === 'crow' || species === 'goose') {
    const wingL = p.wingL
    const wingR = p.wingR
    const legL = p.legL
    const legR = p.legR

    if (clip === 'fly') {
      // Two full wingbeats per seamless loop
      const flap = Math.sin(t * TAU * 2)
      const flapCos = Math.cos(t * TAU * 2)
      const amp = species === 'goose' ? 0.62 : species === 'seagull' ? 0.68 : 0.78
      body.position.y += 0.16 - flapCos * 0.032
      body.rotation.x = 0.24 + flap * 0.06
      body.rotation.z = Math.sin(t * TAU) * 0.05
      if (head) {
        head.rotation.x = -0.18 - flap * 0.05
      }
      if (wingL && wingR) {
        // Unfold wings outward along +/-X (rotation.y = +/-1.42 maps -Z to -X/+X) and flap smoothly around Z!
        const flapAngle = 0.08 + flap * amp
        const pitch = flapCos * 0.16
        wingL.rotation.order = 'ZYX'
        wingR.rotation.order = 'ZYX'
        wingL.scale.set(0.7, 0.72, 1.48)
        wingR.scale.set(0.7, 0.72, 1.48)
        wingL.rotation.set(pitch, 1.42, -flapAngle)
        wingR.rotation.set(pitch, -1.42, flapAngle)
      }
      if (legL && legR) {
        // Tuck legs neatly behind body in flight
        legL.rotation.x = 1.15
        legR.rotation.x = 1.15
      }
      return
    }

    // Ground foraging / strutting loop (2 stride cycles + cute peck/look)
    const stride = Math.sin(t * TAU * 2)
    const stepLift = Math.abs(stride)
    const isWaddler = species === 'duck' || species === 'goose'
    const isBobber = species === 'pigeon' || species === 'crow'

    body.position.y += stepLift * (isWaddler ? 0.014 : 0.012)
    body.rotation.z = stride * (isWaddler ? 0.13 : 0.05)
    body.rotation.x = isWaddler ? 0.04 : 0.02

    if (legL && legR) {
      const legAmp = isWaddler ? 0.42 : 0.48
      legL.rotation.x = stride * legAmp
      legR.rotation.x = -stride * legAmp
    }

    // Periodic cute peck dip during the second half of the loop
    const peckWindow = t > 0.56 && t < 0.88 ? Math.sin(((t - 0.56) / 0.32) * Math.PI) : 0
    if (head) {
      const bob = isBobber ? Math.sin(t * TAU * 4) * 0.012 : 0
      head.position.z += bob
      head.rotation.x = (isBobber ? Math.sin(t * TAU * 4) * 0.12 : 0.04) + peckWindow * (species === 'goose' ? 0.58 : 0.72)
      head.rotation.y = Math.sin(t * TAU) * 0.22 * (1 - peckWindow)
    }
    if (peckWindow > 0) {
      body.rotation.x += peckWindow * 0.24
    }
    if (wingL && wingR) {
      const rustle = Math.sin(t * TAU * 2) * 0.03
      wingL.rotation.z = -rustle
      wingR.rotation.z = rustle
    }
    return
  }

  if (species === 'squirrel') {
    const arms = p.arms
    const legBL = p.legBL
    const legBR = p.legBR
    // First half: playful bounding hop; second half: upright acorn nibble + lively S-tail flick!
    const hopU = t < 0.48 ? t / 0.48 : 0
    const hopArc = hopU > 0 ? Math.sin(hopU * Math.PI) : 0
    const nibbleU = t >= 0.48 ? (t - 0.48) / 0.52 : 0

    body.position.y += hopArc * 0.11
    body.rotation.x = hopArc * 0.42 - (nibbleU > 0 ? Math.sin(nibbleU * Math.PI) * 0.08 : 0)

    if (head) {
      head.rotation.x = -hopArc * 0.24 + (nibbleU > 0 ? 0.14 + Math.sin(nibbleU * TAU * 4) * 0.1 : 0)
      head.rotation.y = Math.sin(t * TAU) * 0.24
    }
    if (arms) {
      arms.rotation.x = hopArc * 0.35 + (nibbleU > 0 ? -0.18 + Math.sin(nibbleU * TAU * 4) * 0.16 : 0)
    }
    if (tail) {
      tail.rotation.x = -hopArc * 0.45 + Math.sin(t * TAU * 3) * 0.24
      tail.rotation.z = Math.sin(t * TAU * 2) * 0.12
    }
    if (legBL && legBR) {
      const kick = hopArc * 0.75
      legBL.rotation.x = kick
      legBR.rotation.x = kick
    }
    return
  }

  if (species === 'hare') {
    const earL = p.earL
    const earR = p.earR
    const legFL = p.legFL
    const legFR = p.legFR
    const legBL = p.legBL
    const legBR = p.legBR

    // Two adorable bunny hops per seamless loop!
    const hopPhase = (t * 2) % 1
    const airborne = hopPhase < 0.62 ? Math.sin((hopPhase / 0.62) * Math.PI) : 0
    const pitch = hopPhase < 0.62 ? Math.cos((hopPhase / 0.62) * Math.PI) * 0.32 : -0.05

    body.position.y += airborne * 0.15
    body.rotation.x = -pitch

    if (head) {
      head.rotation.x = pitch * 0.55
      head.rotation.y = Math.sin(t * TAU) * 0.14
    }
    if (earL && earR) {
      const sweep = -0.1 + airborne * 0.48
      earL.rotation.x = -sweep
      earR.rotation.x = -sweep
      earL.rotation.z = 0.12 + Math.sin(t * TAU * 2) * 0.08
      earR.rotation.z = -0.12 - Math.sin(t * TAU * 2) * 0.08
    }
    if (legFL && legFR) {
      const reach = -airborne * 0.65
      legFL.rotation.x = reach
      legFR.rotation.x = reach * 0.92
    }
    if (legBL && legBR) {
      const kick = airborne * 0.88
      legBL.rotation.x = kick
      legBR.rotation.x = kick
    }
    return
  }

  // Quadrupeds: Red Fox, Roe Deer, White-tailed Buck & Doe — smooth graceful diagonal trot!
  const legFL = p.legFL
  const legFR = p.legFR
  const legBL = p.legBL
  const legBR = p.legBR

  const isFox = species === 'fox'
  const isWhiteTail = species === 'whitetail_buck' || species === 'whitetail_doe'
  const cycles = 2
  const a = t * TAU * cycles
  const swingA = Math.sin(a)
  const swingB = Math.sin(a + Math.PI)
  const bounce = Math.abs(Math.cos(a))

  const legAmp = isFox ? 0.56 : 0.46
  body.position.y += bounce * (isFox ? 0.032 : 0.052)
  body.rotation.x = Math.sin(a * 2) * (isFox ? 0.045 : 0.035)
  body.rotation.z = Math.sin(a) * 0.03

  // Diagonal trot pairs: FL + BR together, FR + BL together
  if (legFL && legFR && legBL && legBR) {
    legFL.rotation.x = swingA * legAmp
    legBR.rotation.x = swingA * legAmp * 0.95
    legFR.rotation.x = swingB * legAmp
    legBL.rotation.x = swingB * legAmp * 0.95
  }

  if (head) {
    head.rotation.x = -body.rotation.x * 0.8 + Math.sin(a) * 0.05
    head.rotation.y = Math.sin(t * TAU) * (isFox ? 0.16 : 0.14)
  }

  if (tail) {
    if (isFox) {
      tail.rotation.y = Math.sin(a) * 0.28
      tail.rotation.x = 0.08 + Math.cos(a) * 0.1
    } else if (isWhiteTail) {
      // Iconic white-tailed deer flag tail lifting & wagging!
      const flag = 0.72 + Math.sin(t * TAU) * 0.42
      tail.rotation.x = -flag
      tail.rotation.y = Math.sin(a * 1.5) * 0.24
    } else {
      tail.rotation.x = -0.18 + Math.sin(a) * 0.12
    }
  }
}
