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

export function createCadence() {
  let sharp = false
  let elapsed = 0, frames = 0, late = 0, stable = 0, required = 2
  function clearWindow() {
    elapsed = frames = late = 0
  }
  return {
    reset() {
      sharp = false
      required = 2
      stable = 0
      clearWindow()
    },
    // Seconds between callbacks. A loading gap or suspension is not evidence
    // of GPU pressure. Count repeated misses as well as mean cadence.
    sample(dt: number): number | undefined {
      if (!(dt > 0 && dt < .25)) {
        stable = 0
        clearWindow()
        return
      }
      elapsed += dt
      frames++
      if (dt > .024) late++
      if (elapsed < .5) return
      const rate = frames / elapsed, misses = late / frames
      clearWindow()
      if (sharp) {
        if (rate < 48 || misses >= .16) {
          sharp = false
          required = Math.min(60, required * 5)
          return .91
        }
      } else {
        stable = rate >= 56 && misses <= .04 ? stable + 1 : 0
        if (stable >= required * 2) {
          sharp = true
          stable = 0
          return 1.05
        }
      }
    }
  }
}
