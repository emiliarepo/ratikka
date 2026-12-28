import {Color, Vector3, type BufferGeometry} from 'three'
import {shape} from '../people/kit.js'
import {mergeColored, spineLoft} from './geometry.js'
import type {AnimalRigDef, PartDef} from './models.js'

type Point = [xMm: number, yMm: number, zMm: number]
type Section = [y: number, z: number, radiusX: number, radiusY: number, color: number, top?: number, belly?: number]
type Wing = {
  length: number
  depth: number
  span: number
  chord: number
  mantle: number
  primary: number
  secondary: number
}
type Bird = Pick<AnimalRigDef, 'name' | 'species' | 'habitat'> & {
  height: number
  body: BufferGeometry
  neck: BufferGeometry
  face: BufferGeometry
  throat: Point
  skull: Point
  shoulder: Point
  hip: Point
  foot: number
  web: boolean
  wing: Wing
}

const black = 0x161b26, slate = 0x343d4c, white = 0xf6f5ee, silver = 0xc3cbd2
const cobalt = 0x374baa, bronze = 0x66513b

function loft(rows: Section[], sides = 12) {
  return spineLoft(rows.map(([y, z, rx, ry, color, top, belly]) => ({y, z, rx, ry, color, top, belly})), sides)
}

function face(width: number, height: number, depth: number, color: number, crown: number, chin: number,
  iris: number, pupil: number, bill: Section[], markings?: BufferGeometry) {
  const skull = loft([
    [-0.08, -1, 0.21, 0.24, color, crown, chin],
    [-0.05, -0.78, 0.72, 0.69, color, crown, chin],
    [0, -0.33, 0.97, 0.95, color, crown, chin],
    [0, 0.18, 1, 1, color, crown, chin],
    [-0.03, 0.58, 0.85, 0.83, color, crown, chin],
    [-0.09, 0.88, 0.54, 0.48, color, crown, chin],
    [-0.11, 0.97, 0.34, 0.24, color, crown, chin],
  ], 16).scale(width, height, depth)
  const eyes = shape(k => {
    for (const s of [-1, 1]) {
      const x = width * 0.935, y = height * 0.12, z = depth * 0.285
      k.ball(iris, s * x, y, z, pupil * 0.71, pupil * 1.48, pupil * 1.48)
      k.ball(0x080a10, s * (x + pupil * 0.47), y, z + pupil * 0.1, pupil * 0.52, pupil, pupil)
      k.ball(white, s * (x + pupil * 0.93), y + pupil * 0.32, z + pupil * 0.38, pupil * 0.16, pupil * 0.22, pupil * 0.22)
    }
  })
  const parts = [skull, eyes, loft(bill, 10)]
  if (markings) parts.push(markings)
  return mergeColored(parts)
}

function tail(y: number, z: number, length: number, width: number, rise: number, color: number, tips: number, taper = 0.12) {
  const feathers = []
  for (let i = -3; i <= 3; i++) {
    const t = i / 3, end = length * (1 - t * t * taper)
    feathers.push(spineLoft([
      {x: t * width, y: rise - 2, z: -end, rx: width * 0.12, ry: width * 0.036, color: tips},
      {x: t * width * 0.93, y: rise * 0.88, z: -end * 0.9, rx: width * 0.23, ry: width * 0.065, color: tips},
      {x: t * width * 0.65, y: rise * 0.5, z: -end * 0.5, rx: width * 0.26, ry: width * 0.102, color},
      {x: t * width * 0.32, y: 0, z: 0, rx: width * 0.24, ry: width * 0.145, color},
    ], 6).translate(0, y - t * t * width * 0.105, z))
  }
  return mergeColored(feathers)
}

function leg({hip, web, foot}: Bird) {
  const h = hip[1], r = h * (web ? 0.068 : 0.05), reach = h * (web ? 0.62 : 0.48)
  const knee = new Vector3(0, -h * 0.42, -h * 0.13)
  const ankle = new Vector3(0, -h + r, h * 0.045)
  const shin = shape(k => {
    k.rod(foot, new Vector3(0, h * 0.22, h * 0.06), knee, r * 1.85, r * 1.13)
    k.rod(foot, knee, ankle, r, r * 0.82)
    k.ball(foot, 0, knee.y, knee.z, r * 1.34, r * 1.6, r * 1.45)
  })
  const toes = shape(k => {
    k.ball(foot, 0, 0, 0, r, r, r)
    if (!web) k.rod(foot, new Vector3(), new Vector3(0, -r * 0.58, -reach * 0.42), r * 0.7, r * 0.38, 5)
    for (const s of [-1, 0, 1]) {
      const toe = new Vector3(s * reach * 0.4, -r * 0.68, reach * (s ? 0.78 : 1))
      k.rod(foot, new Vector3(), toe, r * 0.8, r * 0.32, 6)
    }
  })
  const pad = web ? mergeColored([toes, loft([
    [0, 0, r, r * 0.84, foot],
    [-r * 0.42, reach * 0.74, reach * 0.41, r * 0.53, foot],
    [-r * 0.61, reach * 0.95, reach * 0.12, r * 0.3, foot],
  ], 8)]) : toes
  return {shin, pad, ankle: ankle.toArray()}
}

type Band = [distanceFromShoulder: number, color: number]

function covertBands({species, wing: {mantle, secondary, primary}}: Bird): Band[] {
  switch (species) {
    case 'pigeon':
      return [[0.72, secondary], [0.63, black], [0.56, black], [0.54, mantle], [0.47, mantle],
        [0.445, black], [0.39, black], [0.37, mantle]]
    case 'great_tit':
      return [[0.62, secondary], [0.43, secondary], [0.4, white], [0.335, white], [0.31, mantle]]
    case 'duck':
    case 'mallard_hen': {
      const speculum: Band[] = [[0.74, primary], [0.72, white], [0.68, white], [0.66, black], [0.62, cobalt],
        [0.49, cobalt], [0.465, black], [0.445, white], [0.405, white], [0.38, mantle]]
      if (species === 'mallard_hen') speculum.push([0.34, 0x482f21], [0.32, 0xe7be82], [0.30, 0x482f21],
        [0.27, bronze], [0.23, 0xe7be82], [0.21, 0x482f21], [0.17, bronze], [0.14, 0xe7be82])
      return speculum
    }
    case 'goose':
      return [[0.72, primary], [0.65, secondary], [0.63, black], [0.61, white], [0.595, white],
        [0.57, slate], [0.52, mantle], [0.48, black], [0.46, white], [0.44, slate], [0.36, mantle],
        [0.32, black], [0.3, white], [0.28, slate], [0.21, mantle], [0.17, black], [0.15, white], [0.13, slate]]
    case 'seagull':
      return [[0.939, primary], [0.91, primary], [0.88, primary], [0.72, primary], [0.67, secondary], [0.37, mantle]]
    default:
      return [[0.88, primary], [0.72, primary], [0.65, secondary], [0.43, secondary], [0.39, secondary], [0.22, mantle]]
  }
}

function foldedWing(def: Bird, side: number) {
  const {species, wing, web} = def
  const {mantle, primary, depth, length} = wing
  const mallard = species === 'duck' || species === 'mallard_hen'
  const swan = species === 'swan'
  const rows: Band[] = [[1, primary], ...covertBands(def), [0.1, mantle], [0, mantle], [-0.06, mantle]]
  const wingtip = swan ? 0.39 : web ? -0.02 : -0.45
  const sides = 16
  const panel = spineLoft(rows.map(([t, color]) => {
    const curve = Math.max(0, Math.sin(Math.PI * Math.pow(t + 0.065, 0.7)))
    return {x: side * depth * (-0.08 - t * t * 0.35), y: depth * (wingtip * t + curve * 0.08),
      z: -t * length, rx: depth * (0.054 + curve * 0.407), ry: depth * (0.039 + curve * 0.46),
      color, top: mallard && t < 0.68 ? mantle : color}
  }), sides)
  const {position, color} = panel.attributes
  const shade = new Color()
  for (let i = 0; i < rows.length * sides; i++) {
    const [t, pigment] = rows[Math.floor(i / sides)]
    const a = i % sides * 2 * Math.PI / sides
    const vertical = Math.cos(a), lateral = Math.sin(a) * side
    const lean = vertical * 0.21 + (1 - lateral) * 0.08
    position.setX(i, position.getX(i) - side * depth * lean * (1 - Math.abs(t)) * 0.83)
    const scallop = i % 2 ? 0.006 : -0.004
    if (t > 0 && t < 0.84) {
      position.setZ(i, position.getZ(i) + length * (vertical * 0.038 + scallop))
      position.setX(i, position.getX(i) + side * depth * scallop)
    }
    if (species === 'magpie' && t < 0.42 && vertical > -0.06 && lateral > -0.4) shade.setHex(white)
    else if (species === 'seagull' && t === 0.91 && i % 3 === 1) shade.setHex(white)
    else if (swan && i % 2) shade.setHex(white)
    else shade.fromBufferAttribute(color, i).multiplyScalar(i % 2 && pigment !== white ? 0.84 : 1)
    color.setXYZ(i, shade.r, shade.g, shade.b)
  }
  panel.computeVertexNormals()
  return panel
}

function flightWing({wing, shoulder, species}: Bird, side: number) {
  const {mantle, primary, secondary, chord} = wing
  const length = wing.span / 2 - shoulder[0]
  const pointed = species === 'seagull' || species === 'duck' || species === 'mallard_hen'
  const forewing = spineLoft([
    {x: 0.16, y: 0, z: -0.115, rx: 0.32, ry: 0.076, color: mantle},
    {x: 0.14, y: 0.06, z: 0.2, rx: 0.4, ry: 0.108, color: mantle},
    {x: 0.29, y: 0.11, z: 0.46, rx: 0.42, ry: 0.085, color: mantle},
    {x: 0.34, y: 0.09, z: 0.61, rx: 0.32, ry: 0.062, color: mantle},
    {x: 0.165, y: 0.05, z: 0.715, rx: 0.285, ry: 0.052, color: primary},
    {x: 0.028, y: 0.024, z: 0.79, rx: 0.123, ry: 0.056, color: primary},
  ].map(r => ({...r, x: -side * r.x * chord, y: r.y * chord, z: r.z * length, rx: r.rx * chord, ry: r.ry * chord})), 10)
  const parts = [forewing.rotateY(side * Math.PI / 2)]
  for (let i = 0; i < 14; i++) {
    const t = i / 13, hand = Math.max(0, (i - 7) / 6)
    const base = 0.02 + 0.65 * t, end = base + 0.075 + 0.259 * Math.sin(hand * 1.87)
    const root = 0.21 + 0.17 * t
    const tip = -0.56 - 0.12 * Math.sin(Math.PI * t) + hand * (pointed ? 0.32 : 0.75)
    const color = i < 8 ? secondary : primary
    const marked = i < 8 && (species === 'mallard_hen' || species === 'duck')
    const markedTip = species === 'seagull' ? white : color
    const bands: [number, number, number][] = marked
      ? [[1, 0.39, white], [0.93, 0.85, white], [0.86, 1, black], [0.8, 1, cobalt], [0.55, 1, cobalt], [0.47, 1, white]]
      : [[1, 0.27, markedTip], [0.92, 0.85, markedTip], [0.82, 1, color], [0.53, 1.05, color]]
    bands.push([0, 0.68, mantle])
    const dx = (end - base) * length, dz = (root - tip) * chord
    const feather = spineLoft(bands.map(([u, w, shade]) => ({
      y: (0.03 + 0.046 * t - u * 0.092) * chord, z: -u * Math.hypot(dx, dz),
      rx: (0.061 - hand * 0.02) * w * length, ry: 0.019 * w * chord,
      color: species === 'magpie' && i >= 8 && u < 0.9 ? white : shade,
    })), 6)
    parts.push(feather.rotateY(-side * Math.atan2(dx, dz)).translate(side * base * length, 0, root * chord))
  }
  return mergeColored(parts)
}

function bird(def: Bird): AnimalRigDef {
  const parts: PartDef[] = []
  function part(name: string, geometry: BufferGeometry, [x, y, z]: Point, parent?: string) {
    parts.push({name, parent, pivot: [x / 1000, y / 1000, z / 1000], geometry: geometry.scale(0.001, 0.001, 0.001)})
  }
  part('body', def.body, [0, 0, 0])
  part('head', def.neck, def.throat, 'body')
  part('face', def.face, def.skull, 'head')
  for (const side of [-1, 1]) {
    const suffix = side < 0 ? 'L' : 'R'
    const mirror = ([x, y, z]: Point): Point => [x * side, y, z]
    part('wing' + suffix, foldedWing(def, side), mirror(def.shoulder), 'body')
    part('flight' + suffix, flightWing(def, side), mirror(def.shoulder), 'body')
    const {shin, pad, ankle} = leg(def)
    part('leg' + suffix, shin, mirror(def.hip), 'body')
    part('foot' + suffix, pad, ankle, 'leg' + suffix)
  }
  return {species: def.species, name: def.name, category: 'bird', habitat: def.habitat, height: def.height / 1000, parts}
}

function pigeon() {
  const ash = 0x8794a2, breast = 0x697888, jade = 0x177968, violet = 0x704f80
  return bird({
    species: 'pigeon', name: 'Rock Pigeon (Pulu)', habitat: 'Squares & streets', height: 236,
    body: mergeColored([loft([
      [98, -125, 19, 13, slate], [106, -85, 39, 38, ash, ash, silver],
      [119, -25, 55, 55, silver, ash], [133, 26, 57, 64, ash, ash, silver],
      [150, 65, 50, 57, breast, violet, ash], [157, 88, 34, 39, breast, violet],
      [156, 106, 16, 16, breast],
    ]), tail(113, -74, 120, 35, -35, 0x596574, black)]),
    throat: [0, 157, 58], skull: [0, 51, 24],
    neck: loft([
      [-24, -4, 24, 21, breast], [0, 3, 39, 40, violet, violet, breast],
      [17, 9, 36, 38, jade, 0x386577, violet], [34, 15, 29, 33, 0x2d846e],
      [55, 23, 24, 23, breast],
    ]),
    face: face(25, 28, 33, 0x536378, 0x657388, 0x35585f, 0xf29724, 3.6,
      [[-3, 21, 8, 8, slate], [-6, 39, 7, 6, 0x5b5260], [-9, 51, 4, 4, black], [-13, 57, 1, 1, black]],
      shape(k => k.ball(0xebe4da, 0, 0, 33, 8, 5, 9, 0.41))),
    shoulder: [42, 144, 41], hip: [20, 84, -7], foot: 0xc8595e, web: false,
    wing: {length: 195, depth: 77, span: 655, chord: 134, mantle: 0xb5c2d1, primary: slate, secondary: 0x6d8093},
  })
}

function corvid(magpie: boolean, jackdaw = false) {
  const grey = 0x939594, hood = 0x10151e, navy = 0x1b2b42
  const side = magpie ? white : jackdaw ? 0x303644 : grey, back = magpie ? black : jackdaw ? 0x232933 : 0x868788
  const length = magpie ? 264 : 175
  const body = mergeColored([loft([
    [142, -135, 23, 18, black], [153, -88, 49, 45, side, back],
    [170, -34, 65, 65, side, back], [183, 15, 68, 72, side, back],
    [196, 60, 61, 64, side, back], [202, 90, 50, 53, hood, back],
    [203, 115, 34, 37, hood], [208, 126, 16, 16, hood],
  ]), tail(149, -94, length, magpie ? 34 : 51, magpie ? -22 : -59, magpie ? 0x155f61 : navy, magpie ? navy : black, magpie ? 0.34 : 0.14)])
  const head = face(35, 39, 49, hood, jackdaw ? 0x92969d : 0x232c37, black, jackdaw ? 0xd8eff2 : 0x584638, 5,
    [[-4, 30, 17, 18, black], [-6, 55, 13, 14, 0x252a30, slate], [-9, 78, 8, 9, black],
      [-13, 93, 4, 4, black], [-17, 98, 1, 1, black]],
    shape(k => {
      for (const s of [-1, 1]) k.ball(0x080c10, s * 10, -1, 61, 3.6, 2, 8, 0.12, -s * 0.25)
    }))
  const neck = loft([
    [-31, -8, 24, 24, hood, back], [-15, -3, 43, 46, hood, back], [0, 0, 46, 46, hood, back],
    [25, 11, 41, 43, hood, 0x292f39], [56, 22, 32, 35, hood],
  ])
  const size = magpie ? 0.79 : jackdaw ? .74 : 1
  return bird({
    species: magpie ? 'magpie' : jackdaw ? 'jackdaw' : 'crow', name: jackdaw ? 'Jackdaw (Naakka)' : magpie ? 'Eurasian Magpie (Harakka)' : 'Hooded Crow (Varis)',
    habitat: 'Parks & streets', height: 299 * size,
    body: body.scale(size, size, size), neck: neck.scale(size, size, size), face: head.scale(size, size, size),
    throat: [0, 201 * size, 81 * size], skull: [0, 59 * size, 26 * size],
    shoulder: [50 * size, 204 * size, 55 * size], hip: [27 * size, 131 * size, -9 * size], foot: 0x2b2c33, web: false,
    wing: {length: 268 * size, depth: 98 * size, span: magpie ? 588 : 960, chord: magpie ? 138 : 205,
      mantle: magpie ? navy : 0x2e333f, primary: black, secondary: magpie ? 0x25549a : 0x252c3b},
  })
}

function greatTit() {
  const yellow = 0xf3cb2f, olive = 0x858d36, blue = 0x556b82
  const body = loft([
    [40, -44, 8, 7, 0xcaba79, olive], [41, -29, 15, 14, yellow, olive],
    [47, -10, 22, 21, yellow, olive], [51, 7, 24, 25, yellow, olive],
    [55, 22, 22, 23, yellow, olive], [56, 33, 16, 17, yellow, black],
    [57, 38, 7, 9, black],
  ], 32)
  const bib = new Color(black)
  for (let i = 32; i < body.attributes.color.count; i++) {
    const row = Math.floor(i / 32), middle = Math.abs(i % 32 - 16)
    if (middle <= (row >= 5 ? 3 : 1)) body.attributes.color.setXYZ(i, bib.r, bib.g, bib.b)
  }
  return bird({
    species: 'great_tit', name: 'Great Tit (Talitiainen)', habitat: 'Gardens & parks', height: 91,
    body: mergeColored([body, tail(40, -26, 61, 10, -6, blue, slate, 0.045)]),
    throat: [0, 57, 20], skull: [0, 17, 9],
    neck: loft([[-8, -3, 15, 15, black, olive], [2, 0, 19, 19, black], [16, 7, 15, 16, black]]),
    face: face(17, 17, 20, black, 0x1f2c3b, black, 0x4c3b2e, 2.4,
      [[-1, 15, 4, 4, black], [-2, 23, 3, 3, slate], [-3, 31, 0.4, 0.5, black]],
      shape(k => {
        for (const s of [-1, 1]) k.ball(white, s * 12.9, -4, -2, 5.3, 7.3, 14, 0.26, -s * 0.07)
      })),
    shoulder: [18, 56, 12], hip: [9, 36, -4], foot: 0x536172, web: false,
    wing: {length: 69, depth: 31, span: 236, chord: 53, mantle: blue, primary: slate, secondary: 0x455975},
  })
}

function gull() {
  const mantle = 0x9caab9, gold = 0xf2bd26
  return bird({
    species: 'seagull', name: 'Herring Gull (Harmaalokki)', habitat: 'Shoreline & market squares', height: 377,
    body: mergeColored([loft([
      [193, -209, 35, 17, white], [199, -149, 62, 44, white, mantle],
      [208, -62, 82, 71, white, mantle], [218, 17, 90, 88, white, mantle],
      [231, 84, 74, 74, white], [237, 130, 53, 54, white], [237, 154, 22, 25, white],
    ]), tail(202, -138, 139, 55, -12, white, white)]),
    throat: [0, 238, 92], skull: [0, 93, 48],
    neck: loft([[-28, -11, 42, 42, white], [4, 2, 53, 56, white],
      [39, 19, 47, 49, white], [75, 35, 40, 43, white], [97, 44, 32, 33, white]]),
    face: face(43, 46, 61, white, white, white, 0xd7ad39, 4.5,
      [[-6, 42, 17, 17, gold], [-8, 71, 13, 13, gold], [-10, 94, 11, 12, gold],
        [-13, 107, 9, 11, gold], [-23, 117, 4, 5, gold], [-29, 118, 1, 1, gold]],
      shape(k => {
        for (const s of [-1, 1]) {
          k.ball(0xd64420, s * 8, -19, 98, 3, 5.5, 8)
          k.ball(0xaf6b25, s * 11.7, -4, 72, 2, 2.1, 7, 0.08, -s * 0.12)
        }
      })),
    shoulder: [64, 232, 67], hip: [44, 161, -5], foot: 0xd99585, web: true,
    wing: {length: 412, depth: 119, span: 1430, chord: 228, mantle, primary: black, secondary: mantle},
  })
}

function mallard(hen: boolean) {
  const jade = 0x096048, teal = 0x143d43, down = 0xc49962, chocolate = 0x503329
  const breast = hen ? down : 0x71372a, flank = hen ? 0xb48c59 : 0xc6c4ba
  const back = hen ? bronze : 0x72685f, cheek = hen ? 0xdfbb84 : jade
  const bill = hen ? 0xd58637 : 0xe7bd32
  const body = loft([
    [156, -208, 35, 18, hen ? down : black, back, white], [157, -155, 61, 43, flank, back],
    [156, -111, 73, 58, flank, back], [156, -75, 79, 70, flank, back],
    [159, -38, 84, 79, flank, back], [163, -10, 87, 84, flank, back], [166, 12, 88, 85, flank, back],
    [170, 45, 85, 84, flank, back], [173, 68, 80, 80, breast, back], [176, 93, 73, 75, breast],
    [179, 118, 63, 66, breast], [179, 134, 54, 57, breast],
    [178, 149, 43, 45, breast], [176, 158, 31, 33, breast], [175, 166, 14, 14, breast],
  ], hen ? 32 : 12)
  const plumage = [body, tail(169, -148, 112, 50, 16, hen ? down : white, hen ? bronze : white)]
  if (hen) {
    const {color, position} = body.attributes
    const fleck = new Color(chocolate), buff = new Color(down)
    for (let i = 0; i < color.count; i++) {
      const row = Math.floor(i / 32), lateral = Math.abs(i % 32 - 16)
      const speckled = (lateral + row * 2) % 4 === 1 || (row % 3 === 0 && lateral % 4 === 3)
      if (row > 1 && speckled && position.getY(i) < 225) {
        const shade = row > 11 ? fleck.clone().lerp(buff, (row - 11) * 0.23) : fleck
        color.setXYZ(i, shade.r, shade.g, shade.b)
      }
    }
  } else {
    plumage.push(loft([[177, -222, 19, 8, black], [192, -169, 50, 25, black], [187, -124, 54, 35, black]]),
      loft([[200, -172, 12, 7, black], [211, -197, 10, 5, black], [222, -200, 8, 4, black],
        [232, -192, 7, 4, black], [233, -180, 6, 2, black], [226, -174, 4, 1, black]], 8))
  }
  return bird({
    species: hen ? 'mallard_hen' : 'duck', name: hen ? 'Mallard Hen (Sinisorsa)' : 'Mallard Drake (Sinisorsa)',
    habitat: 'Ponds & sheltered bays', height: 344,
    body: mergeColored(plumage),
    throat: [0, 225, 100], skull: [0, 73, 39],
    neck: loft([
      [-29, -7, 56, 57, breast], [0, 0, 51, 53, breast], [12, 6, 48, 47, breast],
      [14, 7, 47, 46, hen ? down : white], [24, 11, 43, 43, hen ? down : white],
      [26, 12, 42, 42, hen ? down : teal], [48, 20, 38, 42, cheek, hen ? bronze : teal],
      [73, 31, 34, 36, cheek, hen ? bronze : teal],
    ]),
    face: face(43, 46, 55, cheek, hen ? chocolate : teal, hen ? down : 0x0b5949, 0x70472e, 6,
      [[-9, 30, 21, 21, bill], [-14, 59, 16, 11, bill, hen ? bronze : bill],
        [-20, 83, 18, 8, bill, hen ? bronze : bill], [-22, 103, 20, 7, bill],
        [-24, 110, 13, 5, bill], [-25, 115, 6, 3, black]],
      shape(k => {
        k.ball(black, 0, -21, 110, 7, 3, 5)
        for (const s of [-1, 1]) {
          k.ball(bronze, s * 10, -5, 64, 3, 2, 6, 0.24)
          if (hen) {
            k.ball(chocolate, s * 35, 3, -12, 8, 5, 37, -0.07, s * 0.28)
            k.ball(0xf4d095, s * 35.5, 13.5, -8, 7.5, 6, 30, -0.02, s * 0.15)
          }
        }
      })),
    shoulder: [66, 197, 70], hip: [37, 112, -21], foot: 0xee7421, web: true,
    wing: {length: 285, depth: 93, span: 875, chord: 172, mantle: back, secondary: cobalt, primary: 0x423e3e},
  })
}

function goose() {
  const ash = 0x778292
  return bird({
    species: 'goose', name: 'Barnacle Goose (Valkoposkihanhi)', habitat: 'Coastal lawns & islands', height: 523,
    body: mergeColored([loft([
      [226, -241, 53, 21, white, black], [225, -188, 81, 64, white, ash],
      [235, -104, 108, 91, silver, ash, white], [238, -9, 117, 108, silver, ash, white],
      [243, 88, 109, 104, silver, ash, white], [249, 119, 96, 95, black],
      [259, 171, 75, 74, black], [258, 207, 42, 49, black], [258, 218, 16, 17, black],
    ]), tail(241, -172, 119, 67, -4, black, black)]),
    throat: [0, 280, 136], skull: [0, 191, 55],
    neck: loft([
      [-43, -14, 55, 55, black], [0, 0, 75, 77, black],
      [49, 18, 55, 62, black], [101, 29, 42, 45, black],
      [150, 34, 38, 42, black], [191, 50, 39, 43, black],
    ]),
    face: face(44, 52, 60, 0xfff4dd, black, 0xfff4dd, bronze, 6,
      [[-7, 39, 21, 21, black], [-10, 65, 16, 13, slate], [-15, 87, 12, 9, black], [-20, 94, 6, 5, black]],
      shape(k => {
        k.ball(black, 0, -1, -31, 44, 49, 35)
        for (const s of [-1, 1]) k.ball(black, s * 34, 1, 31, 6, 5, 21, 0.28, -s * 0.55)
      })),
    shoulder: [88, 267, 84], hip: [55, 178, -17], foot: 0x292831, web: true,
    wing: {length: 353, depth: 138, span: 1320, chord: 273, mantle: ash, primary: black, secondary: slate},
  })
}

function swan() {
  const snow = 0xf5f4ed, shade = 0xd4dae2, orange = 0xe97228
  return bird({
    species: 'swan', name: 'Mute Swan (Kyhmyjoutsen)', habitat: 'Bays & sheltered shores', height: 965,
    body: mergeColored([loft([
      [380, -421, 57, 34, shade], [360, -313, 122, 91, white], [354, -189, 170, 144, snow],
      [357, -31, 195, 176, snow], [372, 125, 180, 177, snow],
      [394, 236, 136, 139, snow], [388, 310, 87, 97, snow], [385, 344, 37, 42, snow],
    ], 16), tail(371, -295, 226, 93, 65, white, shade, 0.38)]),
    throat: [0, 410, 216], skull: [0, 493, 113],
    neck: loft([
      [-58, -32, 88, 87, snow], [0, 0, 80, 90, snow], [73, 52, 66, 70, snow],
      [143, 84, 54, 58, snow], [212, 81, 47, 48, snow], [290, 55, 43, 44, snow],
      [363, 34, 39, 43, snow], [423, 35, 38, 43, snow], [471, 57, 39, 44, snow],
      [497, 99, 40, 41, snow],
    ], 14),
    face: face(53, 62, 82, snow, white, snow, 0x483633, 7,
      [[-16, 44, 27, 24, black], [-31, 76, 22, 21, black], [-35, 83, 22, 18, orange],
        [-54, 115, 20, 14, orange, orange, black], [-69, 139, 20, 11, orange, orange, black],
        [-78, 151, 14, 9, black], [-84, 155, 7, 4, black]],
      shape(k => {
        k.ball(black, 0, 1, 78, 24, 25, 24)
        for (const s of [-1, 1]) {
          k.ball(black, s * 38, -3, 47, 12, 12, 45, 0.36, -s * 0.45)
          k.ball(black, s * 16, -35, 105, 4, 4, 10, 0.42)
        }
      })),
    shoulder: [131, 410, 168], hip: [82, 253, -60], foot: black, web: true,
    wing: {length: 618, depth: 247, span: 2260, chord: 442, mantle: snow, primary: white, secondary: shade},
  })
}

export const birds = {
  pigeon: {speed: 0.72, rig: pigeon},
  seagull: {speed: 0.85, rig: gull},
  duck: {speed: 0.68, rig: () => mallard(false)},
  jackdaw: {speed: .83, rig: () => corvid(false, true)},
  crow: {speed: 0.88, rig: () => corvid(false)},
  goose: {speed: 0.78, rig: goose},
  magpie: {speed: 0.76, rig: () => corvid(true)},
  great_tit: {speed: 0.4, rig: greatTit},
  swan: {speed: 0.73, rig: swan},
  mallard_hen: {speed: 0.68, rig: () => mallard(true)},
}
