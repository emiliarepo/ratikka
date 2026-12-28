import {cellDistance, SIZE, type Ground, type Tile} from '../../town/ground/spatial.js'
import {gathering, sampleTileHabitats, type Habitat} from './habitat.js'
import {trackIndex, type Line} from './tracks.js'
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
}

export function createWildlife(city: Ground, lines: readonly Line[]) {
  const ground: Habitat & Pick<Ground, 'tiles'> = {
    surface: (x, z, y) => city.surface(x, z, y), tiles: city.tiles, meta: city.meta, tracks: trackIndex(lines),
  }
  const renderer = wildlifeRenderer()
  const visible: Animal[] = []
  const crossing: Animal[] = []
  let cache = new WeakMap<Tile, Animal[]>()
  let season = ''
  function update(frame: WildlifeFrame) {
    const period = gathering(frame.season, frame.clock) ? 'autumn dusk' : frame.season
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
    visible.length = 0
    renderer.reset()
    for (let tx = ix - 1; tx <= ix + 1; tx++) for (let tz = iz - 1; tz <= iz + 1; tz++) {
      if (cellDistance(focus.x, focus.z, tx, tz) > range + 18) continue
      const tile = ground.tiles.get(tx + '_' + tz)
      if (!tile) continue
      let list = cache.get(tile)
      if (!list) {
        list = sampleTileHabitats(ground, tx, tz, frame.season, clock, frame.fronts).map(sample => settle(ground, sample))
        cache.set(tile, list)
      }
      for (const a of list) {
        const dx = a.x - focus.x, dz = a.z - focus.z, dy = a.y - focus.y
        a.d2 = dx * dx + dy * dy + dz * dz
        if (a.d2 > range * range) continue
        if (dt > 0) stepAnimal(ground, a, dt, frame.threats, list)
        const along = dx * forward.x + dz * forward.z
        if (along < -10 && a.d2 > 144) continue
        visible.push(a)
      }
    }
    if (visible.length > limit) visible.sort((a, b) => a.d2 - b.d2)
    for (let i = 0; i < Math.min(limit-crossing.length, visible.length); i++) renderer.draw(visible[i], light)
    for(const a of crossing)renderer.draw(a,light)
    renderer.flush()
  }
  return {group: renderer.group, crossing, update, dispose: renderer.dispose}
}
