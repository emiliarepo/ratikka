import {gooseFamily} from './family.js'
import {perches} from './roost.js'
import {cellDistance, SIZE, type Ground, type Tile} from '../../town/ground/spatial.js'
import {gathering, sampleTileHabitats, type Habitat} from './habitat.js'
import type {Finished} from '../../core/works.js'
import {trackIndex, type Line} from './tracks.js'
import {isBird} from './models.js'
import {settle, stepAnimal, type Animal, type WildlifeThreat} from './motion.js'
import {maxVisible, wildlifeRenderer} from './renderer.js'

export {isSafeWildlifeSpot, sampleTileHabitats, type HabitatSample} from './habitat.js'
export type {WildlifeThreat} from './motion.js'

export interface WildlifeFrame {
  dt: number
  clock: number
  focus: {x: number; y: number; z: number}
  forward: {x: number; z: number}
  season: string
  detail: number
  mobile: boolean
  fronts?: unknown
  threats: readonly WildlifeThreat[]
  /** The way that a storm blows, while one is over the street. Whoever has wings leaves before it. */
  gale?: {x: number; z: number}
}
/** Seconds in which the birds of a street leave one after another, and after which one is out of sight. */
const LEAVE = 5, AWAY = 11

export type Wildlife = Finished<typeof wildlifeSteps>

/** The animals of the city, in two steps. */
export function* wildlifeSteps(city: Ground, lines: readonly Line[]) {
  const ground: Habitat & Pick<Ground, 'tiles'> = {
    surface: (x, z, y) => city.surface(x, z, y), tiles: city.tiles, meta: city.meta, tracks: trackIndex(lines),
  }
  yield
  const family=gooseFamily(ground)
  const renderer = wildlifeRenderer()
  const visible: Animal[] = []
  const crossing: Animal[] = []
  /** Birds that somebody else moves, such as those between the rails. */
  const guests: {birds: readonly Animal[]} = {birds: []}
  let cache = new WeakMap<Tile, Animal[]>()
  let season = ''
  function update(frame: WildlifeFrame) {
    const period = gathering(frame.season, frame.clock) ? 'autumn dusk' : frame.season + (frame.clock%86400 >= 19*3600 || frame.clock%86400 < 6*3600 ? ' night' : '')
    if (season !== period) {
      cache = new WeakMap()
      season = period
    }
    const {focus, forward, detail, mobile, clock} = frame
    const light = detail === 0 || mobile
    const limit = detail === 0 ? 32 : mobile ? 44 : detail === 1 ? 60 : maxVisible
    const range = detail === 0 ? 72 : detail === 1 ? 103 : 136
    const dt = Math.min(.125, frame.dt)
    const ix = Math.floor(focus.x / SIZE), iz = Math.floor(focus.z / SIZE)
    let roost:ReturnType<typeof perches>|undefined, best=150**2
    visible.length = 0
    renderer.reset()
    for (let tx = ix - 1; tx <= ix + 1; tx++) for (let tz = iz - 1; tz <= iz + 1; tz++) {
      if (cellDistance(focus.x, focus.z, tx, tz) > range + 18) continue
      const tile = ground.tiles.get(tx + '_' + tz)
      if (!tile) continue
      if (period === 'autumn dusk') {
        const seats = perches(tile)
        if (seats.length >= 80) {
          const d = (seats[0].x-focus.x)**2 + (seats[0].z-focus.z)**2
          if (d < best) { best=d; roost=seats }
        }
      }
      let list = cache.get(tile)
      if (!list) {
        list = sampleTileHabitats(ground, tx, tz, frame.season, clock, frame.fronts).map(sample => settle(ground, sample))
        cache.set(tile, list)
      }
      for (const a of list) {
        const dx = a.x - focus.x, dz = a.z - focus.z, dy = a.y - focus.y
        a.d2 = dx * dx + dy * dy + dz * dz
        if (a.d2 > range * range) continue
        const {gale} = frame
        if (!gale || a.swimming || !isBird(a.species)) a.left = undefined
        else {
          const t = (a.left = (a.left ?? -LEAVE * (a.seed * 7.31 % 1)) + dt)
          if (t > AWAY) continue
          if (t > 0) {
            // Up against the wind first, and then away with it.
            const run = t * t * .9 - 2 * t * Math.exp(-t), side = Math.sin(a.seed * 40) * t * 1.6, up = t * 2.1 * Math.min(1, t)
            visible.push({...a, x: a.x + gale.x * run - gale.z * side, y: a.y + up, z: a.z + gale.z * run + gale.x * side, yaw: Math.atan2(gale.x * (run > 0 ? 1 : -1), gale.z * (run > 0 ? 1 : -1)),
              spread: Math.min(1, t * 5), pitch: -.2, roll: Math.sin(t * 1.7 + a.seed * 9) * .3, phase: a.phase + t * 5})
            continue
          }
        }
        if (dt > 0) stepAnimal(ground, a, dt, frame.threats, list)
        const along = dx * forward.x + dz * forward.z
        if (along < -10 && a.d2 > 144) continue
        visible.push(a)
      }
    }
    if (visible.length > limit) visible.sort((a, b) => a.d2 - b.d2)
    for (let i = 0; i < Math.min(limit-crossing.length-family.birds.length-guests.birds.length, visible.length); i++) renderer.draw(visible[i], light)
    for(const a of family.birds)renderer.draw(a,light)
    for(const a of crossing)renderer.draw(a,light)
    for(const a of guests.birds)renderer.draw(a,light)
    if (roost) renderer.roost(roost,clock)
    renderer.flush()
  }
  return {group: renderer.group, visible: visible as readonly Animal[], family, crossing, guests, update, dispose: renderer.dispose}
}
