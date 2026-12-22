import type { Route, routesFrom } from '../../src/core/route.js'
import type { RunningChart, Timetable } from '../../src/travel/service.js'
import type { RouteData } from '../../src/core/route.js'
import type { Run, Sample, Trip } from '../../src/travel/service.js'

type Check<T extends true> = T
type Rejected<Input, Value> = [Value] extends [Input] ? false : true
type Typed<T> = 0 extends (1 & T) ? false : true

// Passing paths.routes[key] straight into RunningChart would lose pose().
type ChartRoute = ConstructorParameters<typeof RunningChart>[0]
type RawPathRejected = Check<Rejected<ChartRoute, RouteData>>
type LoadedPathAccepted = Check<ReturnType<typeof routesFrom>[string] extends ChartRoute ? true : false>

// Only a bound plan has the physical arrival and departure arrays.
type SampleInput = Parameters<RunningChart['sample']>[0]
type TableRun = ReturnType<Timetable['at']>[number]['run']
type TripRejected = Check<Rejected<SampleInput, Trip>>
type SampleRejected = Check<Rejected<SampleInput, Sample>>
type RunAccepted = Check<TableRun extends Run & SampleInput ? true : false>
type Lookup = ReturnType<Timetable['byId']['get']>
type MissingRun = Check<undefined extends Lookup ? true : false>
type CheckedValues = Check<Typed<TableRun | Lookup | Sample['speed'] | ReturnType<Route['pose']>['limit']>>
type SideRejected = Check<Rejected<Sample['doorSide'], 0>>
type ValidatedId = Check<TableRun['id'] extends string ? true : false>
type InvalidTime = Check<Rejected<Parameters<RunningChart['bind']>[0], {arrivals: string[], departures: number[]}>>
type MissingBridge = Check<undefined extends ReturnType<Route['bridgeAt']> ? true : false>
type BoardRow = ReturnType<Timetable['nextAt']>[number]
type CheckedBoard = Check<Typed<BoardRow | BoardRow['run'] | BoardRow['scheduled']>>
