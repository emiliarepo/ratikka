type Options = Readonly<{
  quality: number
  resolution: number
  shadows: boolean
  reflections: boolean
}>

// The 91% touch preset sits between steps of the manual scale slider.
// A custom scale always wins. Never persist an opportunistic increase.
export function canSharpen(settings: Options, coarse: boolean, dpr: number, area: number): boolean {
  return coarse && settings.quality === 0 && settings.resolution === .91 &&
    !settings.shadows && !settings.reflections && dpr >= 2 && area > 0 && area <= 450000
}

/** Drawing-buffer scale while the frame rate is good, ordinary or poor. */
const scale = {sharp: 1.05, plain: .91, soft: .7}

export function createCadence() {
  let level: keyof typeof scale = 'plain'
  let long = 0
  let elapsed = 0, frames = 0, late = 0, stable = 0, required = 2
  let slow = 0, slowRate = 0, trial = 0, trialRate = 0, helpless = false
  function clearWindow() {
    elapsed = frames = late = 0
  }
  function go(next: keyof typeof scale) {
    level = next
    stable = slow = slowRate = trial = trialRate = 0
    return scale[next]
  }
  return {
    reset() {
      go('plain')
      required = 2
      helpless = false
      clearWindow()
    },
    // Seconds between callbacks. A loading gap or suspension is not evidence
    // of GPU pressure, but a row of long frames is. Count repeated misses as
    // well as mean cadence.
    sample(dt: number): number | undefined {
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
      if (level === 'sharp') {
        if (rate < 48 || misses >= .16) {
          required = Math.min(60, required * 5)
          return go('plain')
        }
      } else if (level === 'plain') {
        if (stable >= required * 2) return go('sharp')
        if (helpless || rate >= 28) {
          slow = slowRate = 0
          return
        }
        // A steady 30 is how phones save power. Slower than that for two
        // seconds may be the GPU, and fewer pixels will tell.
        slowRate += rate / 4
        if (++slow === 4) {
          const before = slowRate
          go('soft')
          slowRate = before
          return scale.soft
        }
      } else {
        if (trial < 4) {
          trialRate += rate / 4
          // The main thread is the limit. Do not trade sharpness for nothing.
          if (++trial === 4 && trialRate < slowRate * 1.12) {
            helpless = true
            return go('plain')
          }
        }
        if (stable >= 40) return go('plain')
      }
    }
  }
}
