import {finite,numbers,record} from '../core/rc.js'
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

export interface SavedScore {
  served:number[]
  hardBrakes:number
  inHardBrake:boolean
  overspeedSeconds:number
  slipSeconds:number
}

export function isSavedScore(value:unknown,route:Route):value is SavedScore {
  return record(value)&&numbers(value.served)&&value.served.length<=route.serviceCount&&
    value.served.every(i=>Number.isInteger(i)&&i>=0&&i<route.serviceCount)&&
    finite(value.hardBrakes)&&Number.isSafeInteger(value.hardBrakes)&&value.hardBrakes>=0&&
    typeof value.inHardBrake==='boolean'&&finite(value.overspeedSeconds)&&value.overspeedSeconds>=0&&
    finite(value.slipSeconds)&&value.slipSeconds>=0
}

/** One trip in this cab, including time spent parked. */
export class ShiftTracker {
  private readonly served: Set<number>
  private readonly totalStops: number
  private hardBrakes: number
  private inHardBrake: boolean
  private overspeedSeconds: number
  private slipSeconds: number

  constructor(route: Pick<Route, 'serviceCount'>, score?: SavedScore) {
    this.totalStops = route.serviceCount
    this.served = new Set(score?.served)
    this.hardBrakes = score?.hardBrakes ?? 0
    this.inHardBrake = score?.inHardBrake ?? false
    this.overspeedSeconds = score?.overspeedSeconds ?? 0
    this.slipSeconds = score?.slipSeconds ?? 0
  }

  save():SavedScore {
    const {served,hardBrakes,inHardBrake,overspeedSeconds,slipSeconds}=this
    return {served:[...served],hardBrakes,inHardBrake,overspeedSeconds,slipSeconds}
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
