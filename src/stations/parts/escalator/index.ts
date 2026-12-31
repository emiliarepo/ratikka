import {frustumOf} from '../../../render/depth.js'
import {
  BufferGeometry, Color, DataTexture, DoubleSide, DynamicDrawUsage, Float32BufferAttribute,
  type Camera, Frustum, Group, InstancedMesh, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshPhongMaterial, RepeatWrapping,
} from 'three'
import { complete, type Work } from '../../../core/works.js'
import { Batch, type Point } from '../platforms/frame.js'
import { SteelSheets } from './steel.js'
import { standing } from './banks.js'
import { openShaft, shaftMaterial, type Shaft } from './shaft.js'
import { initialLevel } from '../../../render/levels.js'

/** On Ultra the sides mirror the shaft around them. */
export const mirrors = initialLevel.passes === 3

interface Options {
  run: number
  rise: number
  width: number
  quality: 'light' | 'high'
  lanes?: number
  /** `steel` is brushed and mirrors the lamps above it, as on the Ring Rail Line. */
  skirt?: 'metal' | 'bronze' | 'glass' | 'backlit' | 'steel'
  /** Width of the steps. The sides take the rest of each lane. */
  steps?: number
  singleDirection?: -1|1
  /** How much brighter the outer side is at a place along the run, beside lit posters on the wall. */
  glow?: (x: number) => number
  /** Yellow edges on the steps. Some stations have plain metal. */
  edges?: boolean
  /** What the sides mirror on Ultra. */
  shaft?: Shaft
}

const maxRiser = .217, noseDrop = .006
export const treadClearance = maxRiser / 2 + noseDrop
export const landing = (run: number) => Math.min(.55, run * .07)
export const transition = (run: number) => Math.min(1.05, run * .09)
const slope = (run: number, rise: number) => rise / (run - 2 * landing(run) - transition(run))

/** Continuous foot level. Both comb plates are inside the run. */
export function escalatorHeight(x: number, run: number, rise: number) {
  const d = Math.max(0, Math.min(x, run - x) - landing(run))
  const t = transition(run)
  const y = slope(run, rise) * (d < t ? d * d / (2 * t) : d - t / 2)
  return x <= run / 2 ? y : rise - y
}

/** Horizontal metres per second. Reverse the sign in the negative-z lane. */
export function escalatorSpeed(run: number, rise: number) {
  return .65 / Math.hypot(1, slope(run, rise))
}

function ribbedAluminium(high: boolean) {
  const n = 64, pixels = new Uint8Array(n * n * 4)
  const ribs = [65, 99, 242, 210, 192, 184, 142, 78]
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const rib = ribs[x % 8]
      const c = rib + ((x * 19 + y * 31 + x * y) % 13)
      const at = (y * n + x) * 4
      pixels[at] = pixels[at + 1] = pixels[at + 2] = c
      pixels[at + 3] = 255
    }
  }
  const map = new DataTexture(pixels, n, n)
  map.wrapS = map.wrapT = RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = LinearMipmapLinearFilter
  map.anisotropy = high ? 8 : 2
  map.needsUpdate = true
  return map
}

// Only single-eye street frames can exclude treads. Walking probes and
// secondary views need the ordinary unconditional update.
let treadView: Frustum | undefined
export function createEscalatorView(camera: Camera) {
  const view = new Frustum(), matrix = new Matrix4()
  return (update: () => void) => {
    camera.updateWorldMatrix(true, false)
    frustumOf(view,matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),camera)
    const previous = treadView
    treadView = view
    try { update() } finally { treadView = previous }
  }
}

function conveyor(run: number, rise: number, span: number, laneCentres: readonly number[], laneDirs: readonly number[], high: boolean, room = false, edges = true) {
  const comb = landing(run) * .63
  const length = run - 2 * comb
  const intervals = Math.ceil(length / Math.min(.395, maxRiser / slope(run, rise), comb))
  const pitch = length / intervals
  const count = intervals + 1
  const positions: number[] = [], colors: number[] = [], uv: number[] = [], indices: number[] = []
  // Unit depth along X. Each nose carries the vertical face down to the previous tread.
  function strip(a: number, h: number, b: number, k: number, tint: number, shade: number) {
    const start = positions.length / 3, color = new Color(tint)
    for (const [x, y, light] of [[a, h, shade], [b, k, 1]]) {
      for (const z of [-span / 2, span / 2]) {
        positions.push(x, y, z)
        colors.push(color.r * light, color.g * light, color.b * light)
        uv.push(z / .078, x + y * 3)
      }
    }
    indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3)
  }
  strip(0, -pitch * slope(run, rise) - .005, 0, -noseDrop, 0x69757c, .35)
  strip(0, -noseDrop, .012, 0, edges ? 0xffc767 : 0x8d9090, .64)
  strip(.012, 0, .057, 0, edges ? 0xffca70 : 0x8d9090, 1)
  strip(.057, 0, .987, 0, 0x797b7b, 1.15)
  strip(.987, 0, 1, 0, 0x252c30, 1)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const map = ribbedAluminium(high)
  // The light of an underground room reaches plain paint only. Everywhere else the walls and sides are painted with the light of their lamps,
  // and so are the steps: the sun of the street above would leave them white in a dark shaft.
  const material = room ? new MeshLambertMaterial({ map, vertexColors: true }) :
    new MeshBasicMaterial({ map, vertexColors: true, fog: false })
  const laneCount = laneCentres.length
  const steps = new InstancedMesh(geometry, material, count * laneCount)
  steps.name = 'Escalator treads'
  steps.instanceMatrix.setUsage(DynamicDrawUsage)
  const transform = new Matrix4().makeScale(pitch, 1, 1), speed = escalatorSpeed(run, rise)
  function update(seconds: number) {
    if (!steps.visible) return
    if (treadView && steps.boundingSphere && steps.frustumCulled && !steps.castShadow) {
      steps.updateWorldMatrix(true, false)
      if (!treadView.intersectsObject(steps)) return
    }
    for (let lane = 0; lane < laneCount; lane++) {
      const sign = laneDirs[lane]
      const centre = laneCentres[lane]
      const distance = sign * seconds * speed
      const offset = distance - Math.floor(distance / pitch) * pitch
      for (let i = 0; i < count; i++) {
        const x = comb + (i - 1) * pitch + offset
        const y = escalatorHeight(x + pitch / 2, run, rise)
        transform.setPosition(x, y, centre)
        steps.setMatrixAt(lane * count + i, transform)
      }
    }
    steps.instanceMatrix.needsUpdate = true
  }
  update(0)
  steps.computeBoundingSphere()
  if (steps.boundingSphere) steps.boundingSphere.radius += pitch * 2
  return { steps, update, dispose() {
    steps.dispose()
    geometry.dispose()
    material.dispose()
    map.dispose()
  } }
}

export function createEscalator(options: Options) {
  return complete(escalatorSteps(options))
}

/** The same escalator, made in steps. */
export function* escalatorSteps({ run, rise, width, quality, lanes = 2, singleDirection = 1, skirt = 'glass', steps, glow, shaft = openShaft, edges = true }: Options):
  Work<{ group: Group, update: (seconds: number) => void, dispose: () => void }> {
  const group = new Group(), high = quality === 'high'
  const frame = new Batch(p => p), panes: number[] = []
  const height = (x: number) => escalatorHeight(x, run, rise)
  const laneCount = Math.max(1, Math.min(4, Math.round(lanes)))
  const lanePitch = width / laneCount
  const steel = skirt === 'steel' ? new SteelSheets() : undefined, solid = skirt !== 'glass'
  const shiny = mirrors && skirt === 'metal' ? new SteelSheets(shaftMaterial(shaft, 'steel')) : undefined
  const [face, ledge, rail, deck, newel, lid] = skirt === 'bronze'
    ? [0x57493c, 0x8a6c42, 0xb08a52, 0x2f2822, 0x3d3229, 0xa88350]
    : [0xaaa9a1, 0xacb0ac, 0xf5f3e8, 0x424443, 0x797875, 0xc3bdb3]
  const span = steps ?? lanePitch - (solid ? .53 : .32), half = (lanePitch - span) / 2, comb = landing(run) * .63
  const laneCentres: number[] = []
  const laneDirs: number[] = []
  if (laneCount === 1) {
    laneCentres.push(0)
    laneDirs.push(singleDirection)
  } else if (laneCount === 4) {
    // Inner pair at ±0.9 m preserves walkable lane centres; outer pair flanks at ±2.7 m.
    laneCentres.push(-lanePitch * 1.5, -lanePitch * .5, lanePitch * .5, lanePitch * 1.5)
    laneDirs.push(-1, -1, 1, 1)
  } else if (laneCount === 3) {
    // Three parallel escalators (two up, one down) keeping walkable lanes aligned at ±0.9 m.
    laneCentres.push(-lanePitch * .5, lanePitch * .5, lanePitch * 1.5)
    laneDirs.push(-1, 1, 1)
  } else {
    laneCentres.push(-lanePitch * .5, lanePitch * .5)
    laneDirs.push(-1, 1)
  }
  const belt = conveyor(run, rise, span, laneCentres, laneDirs, high, !!steel, edges)
  yield
  group.add(belt.steps)
  const segments = Math.ceil(run / (steel ? 2.7 : 1.35))
  const nose = .218
  const stations = new Set([0, nose, run - nose, run])
  // Even steel needs no more corners where the steps run straight.
  if (!steel) for (let i = 1; i < segments; i++) stations.add(run * i / segments)
  for (let i = 0; i <= 8; i++) {
    const x = landing(run) + transition(run) * i / 8
    stations.add(x)
    stations.add(run - x)
  }
  if (glow) for (let x = nose; x < run - nose; x += .37) stations.add(x)
  const tilt = Math.hypot(1, slope(run, rise))
  const samples = [...stations].sort((a, b) => a - b)
  for (let idx = 0; idx < laneCount; idx++) {
    const centre = laneCentres[idx]
    const outside = laneCount === 1 ? singleDirection : idx === 0 ? -1 : idx === laneCount - 1 ? 1 : 0
    for (const end of [0, run]) {
      const sign = end ? -1 : 1, y = height(end)
      frame.box(end + sign * comb / 2, y - .085, centre, comb, .088, span, 0x8b9599)
      frame.box(end + sign * (comb - .02), y + .003, centre, .04, .002, span, edges ? 0xdfad56 : 0x9da1a1)
      for (let j = 1; j < 11; j++) {
        frame.box(end + sign * (comb - .05) * j / 11, y + .003, centre, .005, .001, span, 0x505c63)
      }
    }
    for (const side of [-1, 1]) {
      yield
      const edge = centre + side * span / 2
      const point = (x: number, h: number, w: number): Point => [x, height(x) + h, edge + side * w]
      for (let i = 1; i < samples.length; i++) {
        const a = samples[i - 1], b = samples[i]
        function band(h: number, w: number, k: number, v: number, color: number, shade = 1) {
          frame.quad(point(a,h,w), point(b,h,w), point(b,k,v), point(a,k,v), color, [shade,shade,1,1])
        }
        function sheet(h: number, w: number, k: number, v: number, low: number, high: number) {
          steel?.sheet([point(a,h,w), point(b,h,w), point(b,k,v), point(a,k,v)], a * tilt, b * tilt, h, k, [low, high])
        }
        if (steel) {
          band(-.28, 0, .13, 0, 0x34383a, .3)
          band(.13, 0, .145, .012, 0x15181a)
          sheet(.145, .012, .225, .084, .34, .4)
        } else {
          band(-.28, 0, .145, 0, 0x637079, .16)
          band(.145, 0, .16, .01, 0xffe6b2)
          band(.16, .01, .225, .055, 0xa2adb2, .38)
          band(.225, .055, .225, .16, 0xbec9cb)
        }
        if (side === outside) band(.225, .16, -.28, .16, 0x505962)
        if (a < nose || b > run - nose) continue
        const A = point(a,.225,.084), B = point(b,.225,.084)
        const C = point(b,.91,.084), D = point(a,.91,.084)
        if (steel) {
          sheet(.225, .084, .91, .084, .4, .74)
          sheet(.91, .084, .91, half, .9, .82)
          if (side > 0 || idx === 0) band(.91, half, -.25, half, 0x4a4e50)
        } else if (solid) {
          const near = glow && side === outside ? glow : () => 1
          const g = (x: number) => (.58 + Math.cos(x * 2.61) * .19 + Math.sin(x * 3.86) * .11) * near(x)
          const reflection = (l: number, k: number, tint: number) => frame.quad(
            point(a,.91,l), point(b,.91,l), point(b,.91,k), point(a,.91,k), tint,
            [g(a),g(b),g(b)+.39,g(a)+.39])
          if (skirt === 'backlit') {
            band(.225, .084, .812, .084, 0xf5f2eb, .3)
            band(.812, .084, .91, .084, 0xfffcf4, 1.53)
          } else if (shiny) shiny.sheet([A,B,C,D], a * tilt, b * tilt, .225, .91, [.07, .2])
          else frame.quad(A,B,C,D,face,[.19,.25,g(b),g(a)])
          if (shiny) shiny.sheet([point(a,.91,.084), point(b,.91,.084), point(b,.91,.265), point(a,.91,.265)], a * tilt, b * tilt, .91, .91,
            [near(a) * .22, near(b) * .22, near(b) * .3, near(a) * .3])
          else {
            reflection(.084,.153,ledge)
            reflection(.153,.258,rail)
          }
          band(.91,.258,.91,.265,0x363636)
          // Neighbouring lanes meet at .265 m. The divider is double-sided.
          if (side > 0 || idx === 0) band(.91,.265,-.25,.265,deck)
        } else panes.push(...A,...B,...C,...C,...D,...A)
        band(.89, .061, .922, .061, 0xffefd0, .83)
        band(.89, .061, .89, .112, 0xe9ffff)
        band(.89, .112, .922, .112, 0xbacacc)
        band(.922, .035, .96, .035, 0x23282d, .42)
        band(.96, .035, .975, .049, 0x51575b)
        band(.975, .049, .975, .123, 0x292f33)
        band(.975, .123, .96, .137, 0x444c50)
        band(.96, .137, .922, .137, 0x191f24)
        band(.922, .137, .922, .035, 0x171d20)
      }
      for (let j = 0; j <= segments; j++) {
        const x = Math.max(nose, Math.min(run - nose, run * j / segments))
        if (steel) {
          frame.box(x, height(x) + .223, edge + side * .083, .012, .69, .006, 0xa9aaa6)
          // Bars across the sides keep people from sliding down.
          if (j % 2 === 0 && j && j < segments) frame.box(x, height(x) + .895, edge + side * (half + .15) / 2, .085, .055, Math.min(.34, half - .16), 0x83776a)
          continue
        }
        if (solid) {
          frame.box(x, height(x) + .223, edge + side * .083, .009, .69, .006, 0x484742)
          if (j % 2 === 0) frame.box(x, height(x) + .879, edge + side * .20, .094, .068, .128, 0x727069)
          continue
        }
        frame.box(x, height(x) + .22, edge + side * .084, .016, .69, .022, 0x89a6a7)
        if (high) frame.box(x, height(x) + .20, edge + side * .084, .095, .09, .038, 0x818e94)
      }
      for (const end of [0, run]) {
        const sign = end ? -1 : 1, y = height(end), z = edge + side * .086
        frame.box(end + sign * .07, y - .10, z, .14, .32, .14, 0x627179)
        frame.box(end + sign * .044, y + .22, z, .082, .31, .082, 0x839399)
        if (solid) {
          frame.box(end+sign*.13, y, edge+side*(half+.037)/2, .16, .73, half-.055, newel)
          frame.box(end+sign*.13, y+.73, edge+side*(half+.037)/2, .16, .025, half-.055, lid)
          // Close the hollow deck behind the newel.
          const cap = (h: number, w: number): Point => [end + sign * nose, y + h, edge + side * w]
          frame.quad(cap(-.25,.061), cap(-.25,half), cap(.91,half), cap(.91,.061), newel, [.6,.6,1,1])
        }
        // The rubber belt curls back into the newel above the lane indicator.
        const arc = (angle: number, radius: number, w: number): Point => [
          end + sign * (nose - radius * Math.sin(angle)), y + .759 + radius * Math.cos(angle), z + w,
        ]
        const slices = high ? 12 : 7
        for (let j = 0; j < slices; j++) {
          const a = j * Math.PI / (2 * slices), b = (j + 1) * Math.PI / (2 * slices)
          frame.quad(arc(a,.216,-.051),arc(b,.216,-.051),arc(b,.216,.051),arc(a,.216,.051),0x2d3338)
          for (const w of [-.051,.051]) {
            frame.quad(arc(a,.163,w),arc(b,.163,w),arc(b,.216,w),arc(a,.216,w),0x191f24)
            frame.quad(arc(a,0,w*.7),arc(b,0,w*.7),arc(b,.163,w*.7),arc(a,.163,w*.7),0x84959b)
          }
        }
        frame.box(end + sign * .0285, y + .719, z, .053, .04, .102, 0x24292d)
        frame.box(end + sign * .137, y + .72, z, .163, .039, .071, 0x84959b)
        frame.box(end + sign * .042, y + .53, z, .08, .19, .145, 0x101a1f)
        const led = (h: number, w: number): Point => [end + sign * .001, y + .625 + h, z + w]
        if (sign === laneDirs[idx]) {
          for (const s of [-1, 1]) frame.quad(led(.065,0),led(.012,s*.052),led(-.014,s*.052),led(.036,0),0x51ffad)
          // Follow the underside of each wing up to the centre of the arrow.
          const shoulder = .036 - .05 * .011 / .052
          for (const s of [-1, 1]) frame.quad(led(-.058,0),led(-.058,s*.011),led(shoulder,s*.011),led(.036,0),0x51ffad)
        } else frame.quad(led(-.015,-.05),led(-.015,.05),led(.015,.05),led(.015,-.05),0xff5843)
      }
    }
  }
  const releaseFrame = frame.finish(group), releaseSteel = steel?.hang(group), releaseShiny = shiny?.hang(group)
  yield
  const glass = new BufferGeometry()
  glass.setAttribute('position', new Float32BufferAttribute(panes, 3))
  glass.computeVertexNormals()
  const material = new MeshPhongMaterial({
    color: 0x75afb6, transparent: true, opacity: .31, side: DoubleSide,
    depthWrite: false, shininess: 54, specular: 0xbadade, forceSinglePass: true,
  })
  if (!solid) group.add(new Mesh(glass, material))
  const leave = standing({ group, run, rise, half: width / 2, lanes: laneCentres, height: x => escalatorHeight(x, run, rise) })
  return { group, update: belt.update, dispose() {
    leave()
    group.removeFromParent()
    releaseFrame()
    releaseSteel?.()
    releaseShiny?.()
    glass.dispose()
    material.dispose()
    belt.dispose()
  } }
}
