import type {DutyTable, DutyRun, dutyRoutes} from '../../src/travel/duties.js'
import type {Separation, TrafficTable, Car, drive} from '../../src/travel/separation.js'
import type {Timetable} from '../../src/travel/service.js'
import type {RailSharing} from '../../src/travel/sharing/index.js'

type Check<T extends true> = T
type Typed<T> = 0 extends (1 & T) ? false : true
type Live = ReturnType<Separation['at']>[number]
type Held = NonNullable<ReturnType<Separation['held']['get']>>
type Saved = ReturnType<Separation['save']>[number]
type Turn = ReturnType<typeof dutyRoutes>[string]['turn']
type Active = ReturnType<DutyTable['at']>[number]
type PrivateClock = Check<Held['local'] extends number ? true : false>
type OptionalClock = Check<undefined extends Live['local'] ? true : false>
type Assigned = Check<Active extends {number:number,flip:boolean,run:DutyRun} ? true : false>
type PlainOrPaired = Check<Timetable | DutyTable extends TrafficTable ? true : false>
type Parked = Check<{key:string,s:number,parked:true} extends Car ? true : false>
type Restorable = Check<Saved[] extends ConstructorParameters<typeof Separation>[2] ? true : false>
type MissingMapping = Check<null extends ReturnType<RailSharing['map']> ? true : false>
type TypedValues = Check<Typed<Held | Live | Saved | Turn | Active | Active['run']['next'] |
  Parameters<typeof drive>[0] | ReturnType<RailSharing['ranges']>[number][number]>>
