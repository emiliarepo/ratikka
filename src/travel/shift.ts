import type {Cab} from './drive.js'
import {clamp,kmh,type Route} from '../core/route.js'

export interface ShiftSummary {
  readonly stopsServed: number
  readonly totalStops: number
  readonly hardBrakes: number
  readonly overspeedSeconds: number
  readonly slipSeconds: number
  readonly comfort: number
  readonly grade: 'A' | 'B' | 'C'
  readonly summaryLine: string
}

type Handled = Pick<Cab, 's' | 'speed' | 'acceleration' | 'emergency' | 'slip'>

/** What passengers would notice about the driving right now. */
export function handling(cab: Handled, route: Pick<Route, 'pose'>) {
  return {
    harsh: cab.emergency || cab.acceleration < -1.85,
    fast: kmh(Math.abs(cab.speed)) > route.pose(cab.s).limit + 3,
    slipping: cab.slip > 0.25
  }
}

/**
 * Silent, zero-clutter Drive-mode shift tracker.
 * Accumulates stop discipline, braking smoothness, speed-limit adherence, and
 * low-adhesion wheel slip, surfacing a concise summary only at the terminus.
 */
export class ShiftTracker {
  private readonly served = new Set<number>()
  private totalStops: number
  private hardBrakes = 0
  private inHardBrake = false
  private overspeedSeconds = 0
  private slipSeconds = 0

  constructor(route: Pick<Route, 'serviceCount'>) {
    this.totalStops = Math.max(1, route.serviceCount)
  }

  reset(route: Pick<Route, 'serviceCount'>) {
    this.served.clear()
    this.totalStops = Math.max(1, route.serviceCount)
    this.hardBrakes = 0
    this.inHardBrake = false
    this.overspeedSeconds = 0
    this.slipSeconds = 0
  }

  sample(dt: number, cab: Handled & Pick<Cab, 'doors' | 'stop'>, route: Pick<Route, 'pose' | 'serviceCount'>) {
    if (cab.doors > 0.78 && cab.stop >= 0 && cab.stop < route.serviceCount) {
      this.served.add(cab.stop)
    }
    const { harsh, fast, slipping } = handling(cab, route)
    if (harsh && !this.inHardBrake && Math.abs(cab.speed) > 0.2) {
      this.hardBrakes++
      this.inHardBrake = true
    } else if (!harsh) {
      this.inHardBrake = false
    }
    if (fast) {
      this.overspeedSeconds += dt
    }
    if (slipping) {
      this.slipSeconds += dt
    }
  }

  summary(): ShiftSummary {
    const stopsServed = this.served.size
    const penalty =
      this.hardBrakes * 8 +
      Math.round(this.overspeedSeconds * 1.5) +
      Math.round(this.slipSeconds * 2)
    const comfort = clamp(100 - penalty, 0, 100)
    const grade: ShiftSummary['grade'] = comfort >= 85 ? 'A' : comfort >= 65 ? 'B' : 'C'
    const summaryLine = `${stopsServed}/${this.totalStops} stops · Smoothness ${comfort}% (${grade})`
    return {
      stopsServed,
      totalStops: this.totalStops,
      hardBrakes: this.hardBrakes,
      overspeedSeconds: Math.round(this.overspeedSeconds * 10) / 10,
      slipSeconds: Math.round(this.slipSeconds * 10) / 10,
      comfort,
      grade,
      summaryLine
    }
  }
}
