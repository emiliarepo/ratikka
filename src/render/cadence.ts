import {sharpness,type Level} from './levels.js'

export function canSharpen(level:Level,dpr:number,area:number){
  return level.sharpen&&dpr>=2&&area>0&&area<=450000
}

export function drawingRatio(level:Level,dpr:number,area:number,pace:number){
  if(canSharpen(level,dpr,area))return pace
  return Math.min(Math.sqrt(level.pixels/area),Math.min(dpr,level.ratio)*level.resolution)
}

/** Drawing-buffer scales, from poor to good frame rates. The second is the
 * plain one that every phone should manage. */
const light = [sharpness[0], sharpness[1], 1.05], rich = sharpness
const SOFT = 0, PLAIN = 1

/** Steps the sharpness of a phone with its frame rate. A phone with sun
 * shadows starts one step up. Each step up may fail twice, then it is over,
 * so the picture never keeps going back and forth. */
export function createCadence() {
  let scale:readonly number[] = light, level = PLAIN, top = 2
  let long = 0
  let elapsed = 0, frames = 0, late = 0, stable = 0, required = 2, failures = 0
  let slow = 0, slowRate = 0, trial = 0, trialRate = 0, helpless = false
  /** A phone that saves power stays at 30 frames whatever it draws. */
  let capped = false, fallen = 0, rest = 0
  function clearWindow() {
    elapsed = frames = late = 0
  }
  function go(next: number) {
    level = next
    stable = slow = slowRate = trial = trialRate = fallen = 0
    return scale[next]
  }
  return {
    get ratio() { return scale[level] },
    reset(shadows = false) {
      scale = shadows ? rich : light
      top = scale.length - 1
      required = 2
      failures = 0
      helpless = capped = false
      clearWindow()
      return go(shadows ? PLAIN + 1 : PLAIN)
    },
    /** A new trip. Loading says nothing about the ride, so earlier failures no
     * longer count, and neither do the first seconds. */
    forgive() {
      top = scale.length - 1
      required = 2
      failures = 0
      helpless = capped = false
      rest = 5
    },
    // Seconds between callbacks. A loading gap or suspension is not evidence
    // of GPU pressure, but a row of long frames is. Count repeated misses as
    // well as mean cadence. Leave fewer pixels to the last while something
    // else in the picture may still be left out. A larger picture waits until
    // the ride is `calm`: it is made anew, and streets that load need the room.
    sample(dt: number, last = true, calm = true): number | undefined {
      if (rest > 0) {
        rest -= Math.max(0, dt)
        clearWindow()
        return
      }
      long = dt >= .25 ? long + 1 : 0
      if (!(dt > 0) || long > 0 && long < 4) {
        stable = slow = slowRate = 0
        clearWindow()
        return
      }
      elapsed += dt
      frames++
      if (dt > .024) late++
      if (elapsed < .5) return
      const rate = frames / elapsed, misses = late / frames
      clearWindow()
      stable = rate >= 56 && misses <= .04 ? stable + 1 : 0
      if (level > PLAIN) {
        if (capped ? rate < 28 : rate < 48 || misses >= .16) {
          required = Math.min(60, required * 5)
          if (capped || ++failures > 1) {
            top = level - 1
            failures = 0
          }
          capped = false
          const before = rate
          go(level - 1)
          if (scale === rich && level === PLAIN) fallen = before
          return scale[level]
        }
        if (level < top && !capped && calm && stable >= required * 2) return go(level + 1)
      } else if (level === PLAIN) {
        if (fallen) {
          trialRate += rate / 4
          if (++trial < 4) return
          const before = fallen, now = trialRate
          trial = trialRate = fallen = 0
          if (now >= 28 && now < before * 1.12) {
            capped = true
            return go(PLAIN + 1)
          }
        }
        if (level < top && calm && stable >= required * 2) return go(level + 1)
        if (helpless || rate >= 28 || !last) {
          slow = slowRate = 0
          return
        }
        // A steady 30 is how phones save power. Slower than that for two
        // seconds may be the GPU, and fewer pixels will tell.
        slowRate += rate / 4
        if (++slow === 4) {
          const before = slowRate
          go(SOFT)
          slowRate = before
          return scale[SOFT]
        }
      } else {
        if (trial < 4) {
          trialRate += rate / 4
          // The main thread is the limit. Do not trade sharpness for nothing.
          if (++trial === 4 && trialRate < slowRate * 1.12) {
            helpless = true
            return go(PLAIN)
          }
        }
        if (stable >= 40) return go(PLAIN)
      }
    }
  }
}
