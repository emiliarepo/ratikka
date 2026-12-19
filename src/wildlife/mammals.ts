import * as THREE from 'three'
import {shape} from '../life/kit.js'
import {EYE, NOSE, cone, cyl, mergeColored, spineLoft} from './geometry.js'
import type {AnimalRigDef, Species} from './models.js'

function buildSquirrel(): AnimalRigDef {
  const fur = 0xc65b26, furDark = 0x9c4017, belly = 0xf4ead8, acorn = 0x7c4f28, cap = 0x4f3219

  const body = spineLoft([
    {y: 0.042, z: -0.055, rx: 0.042, ry: 0.036, color: fur, belly},
    {y: 0.088, z: -0.032, rx: 0.064, ry: 0.058, color: fur, belly, flatBottom: 0.3},
    {y: 0.145, z: 0.006, rx: 0.058, ry: 0.054, color: fur, belly},
    {y: 0.195, z: 0.032, rx: 0.042, ry: 0.04, color: fur, belly},
  ], 8)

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

  const tail = spineLoft([
    {y: 0.0, z: 0.0, rx: 0.022, ry: 0.022, color: fur},
    {y: 0.035, z: -0.048, rx: 0.036, ry: 0.038, color: fur, tiltX: -0.5},
    {y: 0.105, z: -0.078, rx: 0.048, ry: 0.052, color: furDark, top: fur, tiltX: -0.2},
    {y: 0.185, z: -0.072, rx: 0.052, ry: 0.056, color: fur, top: furDark, tiltX: 0.25},
    {y: 0.242, z: -0.032, rx: 0.036, ry: 0.038, color: fur, tiltX: 0.7},
    {y: 0.258, z: 0.014, rx: 0.012, ry: 0.012, color: furDark, tiltX: 1.0},
  ], 8)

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

function buildFox(): AnimalRigDef {
  const orange = 0xd45e22, orangeDark = 0xb54b18, dark = 0x242226, white = 0xf5f0e6

  const body = spineLoft([
    {y: 0.315, z: -0.245, rx: 0.068, ry: 0.072, color: orange, belly: white},
    {y: 0.335, z: -0.145, rx: 0.094, ry: 0.092, color: orange, belly: white, flatBottom: 0.3},
    {y: 0.322, z: -0.02, rx: 0.084, ry: 0.082, color: orange, belly: white, flatBottom: 0.35},
    {y: 0.338, z: 0.115, rx: 0.098, ry: 0.102, color: orange, belly: white, flatBottom: 0.25},
    {y: 0.365, z: 0.21, rx: 0.078, ry: 0.088, color: white, top: orange},
    {y: 0.425, z: 0.255, rx: 0.056, ry: 0.062, color: orange, belly: white},
  ], 8)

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
        cone(k, orange, s * 0.052, 0.11, -0.008, 0.03, 0.092, -0.08, 0, -s * 0.2, 5)
        cone(k, dark, s * 0.058, 0.138, -0.011, 0.016, 0.044, -0.08, 0, -s * 0.2, 5)
        cone(k, white, s * 0.05, 0.10, 0.004, 0.016, 0.056, -0.08, 0, -s * 0.2, 5)
      }
    }),
  ])

  const tail = spineLoft([
    {y: 0.0, z: 0.0, rx: 0.036, ry: 0.036, color: orange},
    {y: -0.022, z: -0.095, rx: 0.064, ry: 0.062, color: orange, top: orangeDark},
    {y: -0.052, z: -0.205, rx: 0.072, ry: 0.068, color: orange, top: orangeDark},
    {y: -0.062, z: -0.315, rx: 0.054, ry: 0.052, color: white},
    {y: -0.052, z: -0.395, rx: 0.016, ry: 0.016, color: white},
  ], 8)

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

  const body = mergeColored([
    spineLoft([
      {y: 0.67 * s, z: -0.35 * s, rx: 0.095 * s, ry: 0.105 * s, color: opts.whiteTail ? coat : white, top: coat},
      {y: 0.69 * s, z: -0.22 * s, rx: 0.145 * s, ry: 0.155 * s, color: coat, top: coatDark, belly, flatBottom: 0.25},
      {y: 0.67 * s, z: -0.02 * s, rx: 0.132 * s, ry: 0.145 * s, color: coat, top: coatDark, belly, flatBottom: 0.3},
      {y: 0.69 * s, z: 0.18 * s, rx: 0.148 * s, ry: 0.162 * s, color: coat, top: coatDark, belly, flatBottom: 0.2},
      {y: 0.74 * s, z: 0.31 * s, rx: 0.102 * s, ry: 0.118 * s, color: coat, belly: white},
    ], 8),
  ])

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
        k.box(coat, side * 0.082 * s, 0.415 * s, 0.088 * s, 0.036 * s, 0.125 * s, 0.024 * s, -0.18, side * 0.28, -side * 0.52)
        k.box(white, side * 0.08 * s, 0.412 * s, 0.097 * s, 0.02 * s, 0.092 * s, 0.01 * s, -0.18, side * 0.28, -side * 0.52)

        if (opts.antlers === 'roe') {
          cyl(k, antlerC, side * 0.034 * s, 0.445 * s, 0.112 * s, 0.01 * s, 0.013 * s, 0.145 * s, -0.1, 0, -side * 0.18, 6)
          cyl(k, antlerC, side * 0.056 * s, 0.49 * s, 0.132 * s, 0.007 * s, 0.01 * s, 0.075 * s, 0.35, 0, -side * 0.35, 6)
        } else if (opts.antlers === 'whitetail') {
          const a0 = new THREE.Vector3(side * 0.032 * s, 0.38 * s, 0.115 * s)
          const a1 = new THREE.Vector3(side * 0.095 * s, 0.50 * s, 0.085 * s)
          const a2 = new THREE.Vector3(side * 0.155 * s, 0.575 * s, 0.145 * s)
          const a3 = new THREE.Vector3(side * 0.125 * s, 0.615 * s, 0.245 * s)
          k.rod(antlerC, a0, a1, 0.014 * s, 0.012 * s, 6)
          k.rod(antlerC, a1, a2, 0.012 * s, 0.01 * s, 6)
          k.rod(antlerC, a2, a3, 0.01 * s, 0.006 * s, 6)
          k.rod(antlerC, a0.clone().lerp(a1, 0.42), new THREE.Vector3(side * 0.045 * s, 0.50 * s, 0.175 * s), 0.009 * s, 0.005 * s, 5)
          k.rod(antlerC, a1.clone().lerp(a2, 0.45), new THREE.Vector3(side * 0.135 * s, 0.645 * s, 0.11 * s), 0.009 * s, 0.005 * s, 5)
          k.rod(antlerC, a2, new THREE.Vector3(side * 0.175 * s, 0.695 * s, 0.18 * s), 0.008 * s, 0.004 * s, 5)
        }
      }
    }),
  ])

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

export const mammals = {
  squirrel: {speed: 1.55, rig: buildSquirrel},
  hare: {speed: 1.85, rig: buildHare},
  fox: {speed: 2.35, rig: buildFox},
  roe_deer: {speed: 2.55, rig: (): AnimalRigDef => buildDeerFamily({
      species: 'roe_deer',
      name: 'Roe Deer (Metsäkauris)',
      habitat: 'Forests & woods',
      scale: 0.96,
      coat: 0xb98554,
      coatDark: 0x996b40,
      belly: 0xd9b791,
      antlers: 'roe',
      whiteTail: false,
    })},
  whitetail_buck: {speed: 2.65, rig: (): AnimalRigDef => buildDeerFamily({
      species: 'whitetail_buck',
      name: 'White-tailed Buck (Pukki)',
      habitat: 'Deep forests',
      scale: 1.18,
      coat: 0xa47c56,
      coatDark: 0x826040,
      belly: 0xe6dac8,
      antlers: 'whitetail',
      whiteTail: true,
    })},
  whitetail_doe: {speed: 2.6, rig: (): AnimalRigDef => buildDeerFamily({
      species: 'whitetail_doe',
      name: 'White-tailed Doe (Naaras)',
      habitat: 'Forests & clearings',
      scale: 1.08,
      coat: 0xb08963,
      coatDark: 0x8f6b49,
      belly: 0xebe0cf,
      antlers: 'none',
      whiteTail: true,
    })},
}
