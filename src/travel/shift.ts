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
  /** How much of the coffee arrived. */
  readonly coffee: string
}

/** What the driver says about the share of a cup that is still in it. */
export const coffeeArrived=(left:number)=>left>.995?'all the coffee arrived':left>.8?'most of the coffee arrived':left>.4?'half the coffee arrived':'the desk drank the coffee'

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
  rough?:number
}

export function isSavedScore(value:unknown,route:Route):value is SavedScore {
  return record(value)&&numbers(value.served)&&value.served.length<=route.serviceCount&&
    value.served.every(i=>Number.isInteger(i)&&i>=0&&i<route.serviceCount)&&
    finite(value.hardBrakes)&&Number.isSafeInteger(value.hardBrakes)&&value.hardBrakes>=0&&
    typeof value.inHardBrake==='boolean'&&finite(value.overspeedSeconds)&&value.overspeedSeconds>=0&&
    finite(value.slipSeconds)&&value.slipSeconds>=0&&(value.rough===undefined||finite(value.rough)&&value.rough>=0)
}

/** Braking in the last half second of a stop, in m/s², that nobody minds, and that throws people about. */
const GENTLE=.6,ROUGH=1.3

/** One trip in this cab, including time spent parked. */
export class ShiftTracker {
  private readonly served: Set<number>
  private readonly totalStops: number
  private hardBrakes: number
  private inHardBrake: boolean
  private overspeedSeconds: number
  private slipSeconds: number
  /** Stops that ended with a jerk, each as a part of the worst that the brake can do. */
  rough: number
  /** How hard the brake has held for the last half second. */
  private braking = 0

  constructor(route: Pick<Route, 'serviceCount'>, score?: SavedScore) {
    this.totalStops = route.serviceCount
    this.served = new Set(score?.served)
    this.hardBrakes = score?.hardBrakes ?? 0
    this.inHardBrake = score?.inHardBrake ?? false
    this.overspeedSeconds = score?.overspeedSeconds ?? 0
    this.slipSeconds = score?.slipSeconds ?? 0
    this.rough = score?.rough ?? 0
  }

  save():SavedScore {
    const {served,hardBrakes,inHardBrake,overspeedSeconds,slipSeconds,rough}=this
    return {served:[...served],hardBrakes,inHardBrake,overspeedSeconds,slipSeconds,rough}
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
    if (cab.speed) this.braking += (Math.abs(cab.acceleration) - this.braking) * -Math.expm1(-dt * 4)
    else {
      this.rough += clamp((this.braking - GENTLE) / (ROUGH - GENTLE), 0, 1)
      this.braking = 0
    }
  }

  summary(left = 1): ShiftSummary {
    const stopsServed = this.served.size
    const penalty =
      this.hardBrakes * 8 +
      Math.round(this.overspeedSeconds * 1.5) +
      Math.round(this.slipSeconds * 2) +
      Math.round(this.rough)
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
      summaryLine,
      coffee: coffeeArrived(left)
    }
  }
}
