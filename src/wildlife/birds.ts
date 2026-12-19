import * as THREE from 'three'
import {shape} from '../life/kit.js'
import {EYE, cone, cyl, mergeColored, spineLoft} from './geometry.js'
import type {AnimalRigDef} from './models.js'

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
    spineLoft([
      {y: 0.0, z: 0.0, rx: 0.046, ry: 0.046, color: black},
      {y: 0.095, z: 0.012, rx: 0.036, ry: 0.038, color: black},
      {y: 0.175, z: 0.018, rx: 0.044, ry: 0.044, color: black},
      {y: 0.205, z: 0.036, rx: 0.048, ry: 0.046, color: white, top: black},
      {y: 0.20, z: 0.072, rx: 0.032, ry: 0.03, color: white, top: black},
    ], 8),
    shape(k => {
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

export const birds = {
  pigeon: {speed: 0.72, rig: buildPigeon},
  seagull: {speed: 0.85, rig: buildSeagull},
  duck: {speed: 0.68, rig: buildDuck},
  crow: {speed: 0.88, rig: buildCrow},
  goose: {speed: 0.78, rig: buildGoose},
}
