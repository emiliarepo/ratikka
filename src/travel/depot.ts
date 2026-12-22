// Helsinki tram depot runs (halliajo): familiar service leg as <line>H (e.g. 3H),
// then final out-of-service leg to the depot as H (3 -> 3H -> H).
// Non-revenue service codes (H, N, *H) never appear on the playable selector list.
import type {Route} from '../core/route.js'
import type {DutyRun} from './duties.js'

export interface Depot {
  readonly id: 'toolo' | 'koskela' | 'ruskeasuo' | 'roihupelto'
  readonly name: string
  readonly nameSV: string
}

export const DEPOTS: Record<Depot['id'], Depot> = {
  toolo: {id: 'toolo', name: 'Töölön halli', nameSV: 'Tölö hall'},
  koskela: {id: 'koskela', name: 'Koskelan halli', nameSV: 'Forsby hall'},
  ruskeasuo: {id: 'ruskeasuo', name: 'Ruskeasuon halli', nameSV: 'Brunakärr hall'},
  roihupelto: {id: 'roihupelto', name: 'Roihupellon varikko', nameSV: 'Kasbergets depå'}
}

// Map each route direction to the Helsinki depot that receives terminating duties
// from its terminus.
const ROUTE_DEPOT: Record<string, Depot['id']> = {
  '1-0': 'koskela', '1-1': 'toolo',
  '1T-0': 'koskela', '1T-1': 'toolo',
  '2-0': 'koskela', '2-1': 'toolo',
  '3-0': 'toolo', '3-1': 'toolo',
  '4-0': 'toolo', '4-1': 'toolo',
  '5-0': 'toolo', '5-1': 'toolo',
  '5T-0': 'toolo', '5T-1': 'toolo',
  '6-0': 'koskela', '6-1': 'toolo',
  '7-0': 'toolo', '7-1': 'toolo',
  '8-0': 'koskela', '8-1': 'toolo',
  '9-0': 'koskela', '9-1': 'toolo',
  '10-0': 'ruskeasuo', '10-1': 'toolo',
  '11-0': 'koskela', '11-1': 'koskela',
  '12-0': 'koskela', '12-1': 'koskela',
  '13-0': 'koskela', '13-1': 'koskela',
  '15-0': 'roihupelto', '15-1': 'roihupelto'
}

export type ServicePhase = 'service' | 'depot-approach' | 'depot-leg'

export interface ServiceDisplay {
  readonly line: string
  readonly destination: string
  readonly destinationSV?: string
  readonly phase: ServicePhase
  readonly depot?: Depot
}

/** True for non-revenue depot (H, 3H) or night/helper (N) trams excluded from the playable list. The H train is a line like any other. */
export function isNonRevenueLine(line: string | undefined, vehicle?: Route['vehicle']): boolean {
  if (!line || vehicle === 'sm5') return false
  const code = line.trim().toUpperCase()
  return code === 'H' || code === 'N' || /^\d+T?H$/.test(code)
}

/** Depot assigned to a terminating duty on the given route key. */
export function depotFor(key: string): Depot {
  const id = ROUTE_DEPOT[key] ?? 'toolo'
  return DEPOTS[id]
}

/** Format the familiar passenger leg of a depot run (e.g. 3 -> 3H, 1T -> 1H). */
export function depotApproachLine(line: string | undefined): string {
  const base = (line ?? '').trim().toUpperCase()
  if (!base || base === 'H' || base === 'N') return 'H'
  if (base.endsWith('H')) return base
  return base.replace(/T$/, '') + 'H'
}

export interface DisplaySample {
  readonly s: number
  readonly stop?: number
  readonly doors?: number
  readonly until?: number
  readonly active?: boolean
}

/**
 * Resolve the live destination display (3 -> 3H -> H) for a tram.
 *
 * - Normal linked duties (run.next defined) or manual drives show the normal line and terminus.
 * - Terminating duties (run defined, !run.next) show <line>H on the familiar passenger leg,
 *   then switch to H + depot name on the final depot leg after passenger alighting completes
 *   (or past the final passenger stop on a connector loop such as Kuusitie).
 */
export function displayService(
  route: Pick<Route, 'vehicle' | 'key' | 'line' | 'destination' | 'destinationSV' | 'stops' | 'serviceCount'>,
  run?: Partial<Pick<DutyRun, 'next' | 'arrive' | 'depart'>> | null,
  sample?: DisplaySample | null
): ServiceDisplay {
  const baseLine = route.line ?? route.key.split('-')[0]
  const baseDest = route.destination ?? ''
  const baseSV = route.destinationSV

  if (route.vehicle !== 'sm5' && baseLine.toUpperCase() === 'H') {
    const depot = depotFor(route.key)
    return {line: 'H', destination: baseDest || depot.name, destinationSV: baseSV ?? depot.nameSV, phase: 'depot-leg', depot}
  }

  // Only scheduled duties with no onward trip (run.arrive present and !run.next) run to the depot.
  const terminating = route.vehicle !== 'sm5' && !!run && Array.isArray(run.arrive) && !run.next
  if (!terminating) {
    return {line: baseLine, destination: baseDest, destinationSV: baseSV, phase: 'service'}
  }

  const depot = depotFor(route.key)
  const lastPassengerIndex = Math.max(0, route.serviceCount - 1)
  const hasConnector = route.serviceCount < route.stops.length
  const lastPassengerStop = route.stops[lastPassengerIndex]

  let onDepotLeg = false
  if (sample) {
    if (sample.active === false) {
      onDepotLeg = true
    } else if (hasConnector) {
      // On connector loops (e.g. 3-0 at Kuusitie), the non-revenue loop beyond the
      // final passenger stop is the final depot leg.
      const pastPassenger = lastPassengerStop ? sample.s > lastPassengerStop.s + 0.5 : false
      const atConnectorEnd = (sample.stop ?? -1) >= route.serviceCount
      onDepotLeg = pastPassenger || atConnectorEnd
    } else {
      // On direct termini (e.g. 3-1 at Olympiaterminaali), switch to H once passenger
      // alighting at the last stop finishes (last 18 s of terminal dwell or doors closing).
      const atTerminus = (sample.stop ?? -1) >= lastPassengerIndex
      const alightingDone = sample.until !== undefined && sample.until <= 18
      onDepotLeg = atTerminus && alightingDone
    }
  }

  if (onDepotLeg) {
    return {line: 'H', destination: depot.name, destinationSV: depot.nameSV, phase: 'depot-leg', depot}
  }

  return {
    line: depotApproachLine(baseLine),
    destination: baseDest,
    destinationSV: baseSV,
    phase: 'depot-approach',
    depot
  }
}
