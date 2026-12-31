import type {DriveInput} from './driver-controls.js'
export type {DriveInput} from './driver-controls.js'
import type {Stock,SceneryStock} from '../vehicles/stock.js'
import type {WorkCars,WorkRun} from './workcars.js'
import type {ActiveRun,Timetable} from './service.js'
import type {Route,Routes} from '../core/route.js'
import {clamp} from '../core/route.js'
import type {DutyRun,Turns} from './duties.js'
import {interpolate,type RailSharing} from './sharing/index.js'
import {inPlace,roomFor,type Crossings} from './trains.js'
import {LONGEST,ahead,behind,type FarRun} from '../vehicles/long-distance/spec.js'
import {isTrain,trains} from '../vehicles/train-type.js'
import {halfTrain,longestReach,type Coupled} from '../vehicles/commuter/coupling.js'

export interface Car {
  key: string
  s: number
  uid?: string
  speed?: number
  parked?: boolean
  stock?:Stock|SceneryStock
  /** The chart time of a car that is off its timetable. */
  local?: number
  run?: FarRun & {live?: boolean}
}
export interface RoadTram extends Car {
  flip?:boolean
  doors?:number
  own?:boolean
  stop?:number
  offset?:number
  run?:FarRun & {live?:boolean;through?:unknown;layover?:unknown;depart?:readonly number[];arrive?:readonly number[];driven?:readonly unknown[]}
  service?:{run:{depart:readonly number[]};offset:number}
}
export interface RoadRoom {
  (t:Car & {flip?:boolean},dir?:number):number
  claim?(t:Car,dir:number):void
  yielding?(t:Car & {flip?:boolean},dir?:number):boolean
  onStall?(car:Car):void
}
export type Projection = (a: Car,b: Car,direction: number)=>number
export interface TrafficEntry extends ActiveRun {
  run: DutyRun
  local?: number
  number?: number
  flip?: boolean
}
export interface HeldEntry extends TrafficEntry {local: number}
export interface SavedCar {
  id: string
  offset: number
  local: number
  speed: number
  staged?: boolean
}
export interface TrafficTable extends Pick<Timetable,'charts'|'routes'|'byId'|'at'> {
  sharing?: RailSharing
  crossings?: Crossings
  turns?: Turns
  sharedTurns?: ReadonlyMap<string,ReadonlySet<string>>
  current?(run: DutyRun,local: number): DutyRun
  works?: WorkCars
}
export interface DrivingCab extends Coupled {
  route: {key:string}
  direction: number
  flip?: boolean
  speed: number
  acceleration: number
  traction: number
  holding: boolean
  open?: boolean
  doors?: number
  interlock?: number
  brake: number
  s: number
  step(dt: number,input: DriveInput): void
  stopping(within?: number): number
  gripping(): number
  emergency?: boolean
}

// Vehicle centres on a directed route, in metres.
export const spacing=39
// Room between the couplers of two trains.
const couplers=4.8
const isRail=(route?: Route)=>route?.vehicle==='sm5'
const front=(route: Route,car: Car)=>ahead(route,car.run,halfTrain(route,car.run),car.s)
const rear=(route: Route,car: Car)=>behind(route,car.run,halfTrain(route,car.run),car.s)
/** From the place of one car to that of the next one ahead, or behind when dir is -1. */
export function spacingTo(routes: Partial<Routes>|undefined,a: Car,b: Car,dir=1){
  const own=routes?.[a.key],other=routes?.[b.key]
  if(!own||!isRail(own))return spacing
  const next=other&&isRail(other)?other:own
  return (dir>0?front(own,a)+rear(next,b):rear(own,a)+front(next,b))+couplers
}

// Trains come in and leave on the same track at Helsinki, over switches that the
// lines don't share. One that comes in waits outside until the last one is well away.
const LEFT=150
/** A train that waits at switches keeps its nose this far from them. */
const NOSE=10
const terminal=(route: Route,end: 0|-1)=>{
  const stop=route.stops.at(end)
  return route.vehicle==='sm5'&&stop&&!stop.edge&&stop.platform?stop.name+'/'+stop.platform:''
}
const oneTrack=new WeakMap<Route,WeakMap<Route,number>>()
/** Whether two lines end or begin on the same track. "2-3" can be the name of two tracks. */
function sameEnd(a: Route,i: 0|-1,b: Route,j: 0|-1){
  const berth=terminal(a,i)
  if(!berth||berth!==terminal(b,j))return false
  let known=oneTrack.get(a)
  if(!known)oneTrack.set(a,known=new WeakMap())
  const slot=(i===0?0:2)+(j===0?0:1),knownBit=1<<(slot*2),valBit=knownBit<<1
  let bits=known.get(b)??0
  if(bits&knownBit)return (bits&valBit)!==0
  const p=a.pose(a.stops.at(i)!.s),q=b.pose(b.stops.at(j)!.s)
  const same=Math.abs((q.x-p.x)*p.tz-(q.z-p.z)*p.tx)<2
  known.set(b,bits|knownBit|(same?valBit:0))
  return same
}
type Places=Partial<Pick<TrafficTable,'routes'|'crossings'>>
const throats=new WeakMap<Route,number>()
/** Where a line comes to the switches of its last platform, which a train that leaves from there needs too. */
function throat({routes,crossings}: Places,key: string){
  const route=routes![key]
  let start=throats.get(route)
  if(start===undefined){
    start=route.last
    for(const [other,places] of crossings?.get(key)??[]){
      const out=routes![other]
      if(!out||!sameEnd(route,-1,out,0))continue
      for(const [mine,theirs] of places)if(theirs[0]<=out.first)start=Math.min(start,mine[0])
    }
    throats.set(route,start)
  }
  return start
}
const yards=new WeakMap<Crossings,Map<string,[from:number,to:number][]>>()
/** The parts of a line with switches that others need too. No train can wait between two places of one part. */
function yardsOf(crossings: Crossings,key: string,route: Route,half: number){
  let known=yards.get(crossings)
  if(!known)yards.set(crossings,known=new Map())
  const id=key+'/'+half
  let parts=known.get(id)
  if(!parts){
    known.set(id,parts=[])
    const length=2*(route.far?LONGEST:half)+2*NOSE
    for(const [from,to] of [...crossings.get(key)?.values()??[]].flat().map(([mine])=>mine).sort((a,b)=>a[0]-b[0])){
      const last=parts.at(-1)
      if(last&&from-last[1]<length)last[1]=Math.max(last[1],to)
      else parts.push([from,to])
    }
  }
  return parts
}
/** Where the last switches of a line begin for a train that comes in. One past this is on its way to the platform. */
function yardStart(table: Places,key: string,half: number){
  const route=table.routes![key],last=table.crossings&&yardsOf(table.crossings,key,route,half).at(-1),inner=throat(table,key)
  return last&&last[1]>=inner?Math.min(last[0],inner):inner
}
/** The way from an incoming train to the one that stands or leaves on the track where its route ends. */
function berthDistance(table: Places,a: Car,b: Car){
  const routes=table.routes!,from=routes[a.key],to=routes[b.key]
  if(from?.vehicle!=='sm5'||to?.vehicle!=='sm5')return Infinity
  const gone=b.s-to.first,left=from.last-a.s
  if(gone<=LEFT&&sameEnd(from,-1,to,0))return left+Math.max(0,gone)
  if(!sameEnd(from,-1,to,-1))return Infinity
  // One that came in late over other switches can still stand there, or be on its way through them.
  const we=inPlace(from,a,[Math.min(from.last-LEFT,yardStart(table,a.key,roomFor(halfTrain(from,a.run)))),from.last])
  const they=inPlace(to,b,[Math.min(to.last-LEFT,yardStart(table,b.key,roomFor(halfTrain(to,b.run)))),to.last])
  const gap=left-(to.last-b.s),first=a.key<b.key
  if(they.before>0){
    if(!they.committed||we.before<=0||we.committed&&(we.before<they.before||we.before===they.before&&first))return Infinity
  }else if(we.before<=0&&(gap<0||gap===0&&first))return Infinity
  // It leaves over the same switches, so the next one waits before them.
  const {before}=inPlace(from,a,[throat(table,a.key),from.last]),wait=Math.max(0,before-NOSE)+spacingTo(routes,a,b)
  return before<=0?Math.max(0,gap):they.before<=0&&gap>0?Math.min(gap,wait):wait
}
const offTimetable=(car: Car)=>car.uid==='own'||car.local!==undefined||!!car.run?.live
/**
 * The way to switches that a train must leave to another one. The timetable keeps trains apart there,
 * so this is only for a late or early train, and those that it meets.
 */
export function crossingDistance(table: Partial<Pick<TrafficTable,'routes'|'crossings'>>,a: Car,b: Car){
  const places=table.crossings?.get(a.key)?.get(b.key)
  if(!places||!table.routes||!offTimetable(a)&&!offTimetable(b))return Infinity
  let room=Infinity
  for(const [mine,theirs] of places){
    const we=inPlace(table.routes[a.key],a,mine),they=inPlace(table.routes[b.key],b,theirs)
    // Two that are both in the switches already can only go on.
    if(we.inside||!Number.isFinite(we.before)||!they.inside&&!they.committed)continue
    if(!they.inside&&we.committed&&(we.before<they.before||we.before===they.before&&a.key<b.key))continue
    room=Math.min(room,Math.max(0,we.before-NOSE))
  }
  return room+spacingTo(table.routes,a,b)
}
/**
 * How far a train goes when it has `room` ahead. It stays out of switches that it can't leave again, or it could
 * block a train that others wait for. So every train that waits stands where no other line needs the track.
 */
export function clearOfSwitches({routes,crossings}: Partial<Pick<TrafficTable,'routes'|'crossings'>>,car: Car,room: number){
  const route=routes?.[car.key]
  if(!route||!crossings||!isRail(route))return room
  const {s}=car,v=Math.abs(car.speed??0),half=roomFor(halfTrain(route,car.run))
  const nose=s+ahead(route,car.run,half,s),tail=behind(route,car.run,half,s)
  for(const [from,to] of yardsOf(crossings,car.key,route,half)){
    if(s-tail>to)continue
    if(nose>=from&&(v>.05||!route.stops.some(stop=>Math.abs(stop.s-s)<3)))continue
    const out=Math.min(to+tail,route.last)-s,left=Math.max(0,from-nose)
    // One that comes too fast to stop has to go on.
    if(out>0&&room<out&&left>=v*v/2)room=Math.min(room,Math.max(0,left-NOSE))
  }
  return room
}
/** Two trains that stand on one track at the end of the line, whichever way they go. */
export function sameBerth(routes: Routes,a: Car,b: Car){
  const at=(car: Car)=>{
    const route=routes[car.key],reach=spacingTo(routes,car,car)
    return car.s-route.first<reach?0:route.last-car.s<reach?-1:undefined
  }
  const i=at(a)
  if(i===undefined||!terminal(routes[a.key],i))return false
  const j=at(b)
  return j!==undefined&&sameEnd(routes[a.key],i,routes[b.key],j)
}
export function distance(a: Car,b: Car){
  return a.key===b.key?b.s-a.s:Infinity
}

// A car on the common rail has priority over either approach. Before
// contact, give the closer moving car the road (stable tie by route key).
// A stationary car with its nose clear of the junction can wait off-line.
// Keep the rear protected past a split, including on very short overlaps.
const diamondClearance=29,turnClearance=70,brakingRange=256
// A train at 160 km/h needs a kilometre.
const trainBraking=1100
const endClearance=22 // half a car plus the working margin
// Train switches are long. This far from the point where two tracks join, there is room for a train on each.
const joinClearance=60
function sharedDistance(sharing: RailSharing,a: Car,b: Car,dir: number,space=spacing,stand=endClearance,train=false,spans=sharing.ranges(a.key,b.key)){
  let nearest=Infinity
  for(const knots of spans){
    const [entry,join]=dir>0?knots[0]:knots[knots.length-1]
    const [exit,split]=dir>0?knots[knots.length-1]:knots[0]
    const approach=dir*(entry-a.s),other=dir*(join-b.s)
    const beyond=dir*(b.s-split)
    // Just past the point where two tracks part, there is no room for a train on each either.
    const beside=train?joinClearance:0
    if(dir*(a.s-exit)>beside||beyond>space+beside)continue
    let gap
    if(other>0){
      if(approach<=0||other>approach+1e-6)continue
      if(Math.abs(other-approach)<=1e-6&&a.key<b.key)continue
      if(other>stand&&!b.speed)continue
      // The stop line is on our own approach. The branches do not share
      // chainage before contact and waiting trams must not block both arms.
      gap=train?Math.max(0,approach-joinClearance):approach
    }else if(beyond>0){
      gap=dir*(exit-a.s)+beyond
    }else{
      const mapped=sharing.map(b.key,a.key,b.s)
      if(mapped===null)continue
      gap=dir*(mapped-a.s)
    }
    if(gap>=0)nearest=Math.min(nearest,gap)
  }
  return nearest
}

export function dutyDistance(table: Partial<Pick<TrafficTable,'routes'|'turns'|'sharedTurns'|'sharing'|'crossings'>>,a: Car,b: Car,direction=1){
  if(a.key===b.key)return direction>0&&table.routes?Math.min(distance(a,b),berthDistance(table,a,b)):distance(a,b)
  let room=Infinity
  if(table.sharing){
    const spans=table.sharing.ranges(a.key,b.key)
    if(spans.length){
      const theirs=table.routes?.[b.key],train=isRail(table.routes?.[a.key])
      // A train that stands with its nose this far from the junction is out of the way.
      const stand=train&&theirs?(direction>0?front:rear)(theirs,b)+4.9:endClearance
      room=sharedDistance(table.sharing,a,b,direction,spacingTo(table.routes,a,b,direction),stand,train,spans)
    }
  }
  if(direction>0&&table.routes)room=Math.min(room,berthDistance(table,a,b),crossingDistance(table,a,b))
  const diamonds=table.sharing?.diamonds?.get(a.key)?.get(b.key)
  if(diamonds)for(const [s,t] of diamonds){
    const approach=direction*(s-a.s),other=t-b.s
    // Keep an articulated car stationed clear of both swept ends on the
    // diverging curve. Once past the diamond it has to finish crossing.
    if(approach<=0||other< -diamondClearance||other>approach||
       (other===approach&&a.key<b.key)||other>diamondClearance&&!b.speed)continue
    room=Math.min(room,Math.max(0,approach-32)+spacing)
  }
  // The crossover isn't on the raw alignment. Protect a linked departure
  // until its rear has cleared the switch, also when backing into a berth.
  const incoming=direction>0?a:b,outgoing=direction>0?b:a
  const turn=table.turns?.[incoming.key]
  if(turn&&table.routes&&(turn.to===outgoing.key||table.sharedTurns?.get(incoming.key)?.has(outgoing.key))){
    const exit=outgoing.s-table.routes[outgoing.key].first
    const approach=table.routes[incoming.key].last-incoming.s
    const shared=table.routes[incoming.key].turnbackLength??0
    // Hold outside a long opposing movement until the departing rear clears.
    if(shared+spacing>turnClearance&&exit<=shared+spacing)room=Math.min(room,Math.max(0,approach-shared))
    else if(exit<=turnClearance)room=Math.min(room,approach+(turn.reverse?Math.max(0,exit-30):exit))
  }
  return Number.isFinite(room)?direction*room:Infinity
}

function clearance(car: Car,others: readonly Car[],project: Projection,direction=1,gap:(other:Car)=>number=()=>spacing){
  let room=Infinity
  for(let i=0;i<others.length;i++){
    const other=others[i]
    if(other===car)continue
    const d=project(car,other,direction)*direction
    if(d>=0&&d<Infinity){
      const r=d-gap(other)
      if(r<room)room=r
    }
  }
  return Math.max(0,room)
}

// A stalled road user is diagnostic evidence. Time never grants right of way.
interface RoadWait {key:string;dir:number;s:number;elapsed:number}
const cabWaits=new WeakMap<DrivingCab,RoadWait>()
function observeWait<K extends object|string>(
  waits:{get(k:K):RoadWait|undefined;set(k:K,v:RoadWait):void;delete(k:K):boolean},
  id:K,car:Car,dir:number,dt:number,
  room:RoadRoom,blocked:boolean,
){
  if(!room.onStall||!blocked||Math.abs(car.speed??0)>.08||room.yielding?.(car,dir)){
    waits.delete(id)
    return
  }
  let wait=waits.get(id)
  if(!wait||wait.key!==car.key||wait.dir!==dir||Math.abs(wait.s-car.s)>.6){
    wait={key:car.key,dir,s:car.s,elapsed:0}
    waits.set(id,wait)
  }
  const elapsed=wait.elapsed
  wait.elapsed+=dt
  if(elapsed<30&&wait.elapsed>=30)room.onStall(car)
}

// Feed the cab's own jerk-limited brake. The final bound also protects a
// reversing driver and covers an already unsafe initial speed or steep grade.
const HELD_MARGIN=40
/** Moves the cab. Returns true while other traffic keeps the driver from going faster. */
export function drive(cab: DrivingCab,dt: number,input: DriveInput,traffic: readonly Car[],project: Projection=distance,roadRoom?:RoadRoom,stock?:Stock,
  gapTo:(car:Car,other:Car,dir:number)=>number=()=>isTrain(stock)?trains[stock].half*2+couplers:spacing,
  signals:(car:Car,room:number)=>number=(_,room)=>room):boolean{
  const dir=cab.direction,v=Math.abs(cab.speed)
  const car={key:cab.route.key,s:cab.s,speed:cab.speed,flip:cab.flip,uid:'own',stock,run:cab}
  const free=clearance(car,traffic,project,dir,other=>gapTo(car,other,dir)),rail=dir>0?signals(car,free):free
  const road=roadRoom?.(car,dir)??Infinity
  const move=(input.power??0)>0&&!input.brake&&!input.emergency&&!cab.open&&!cab.doors&&!cab.interlock
  const demand=move&&road<=2&&rail>road&&rail>.05
  if(demand)roadRoom?.claim?.(car,dir)
  if(roadRoom?.onStall)observeWait(cabWaits,cab,car,dir,dt,roadRoom,demand&&road<=.1)
  else cabWaits.delete(cab)
  const room=Math.min(rail,road)
  const limit=cab.s+dir*room
  // On a bad rail or a steep slope the way is longer. If the service brake cannot do it, the magnets help.
  const stop=room<Infinity?cab.stopping(room):0,plain=v*v/1.8+v*1.6+Math.max(0,cab.acceleration)*2
  // The nearer the tram is to where it must brake, the less it pulls. Otherwise motor and brake would take turns all the way.
  const eased=clamp((room-stop)/(v*2+1),0,1),power=(input.power??0)*eased
  cab.step(dt,room<=stop?{...input,brake:1,emergency:input.emergency||stop>plain+1&&(cab.emergency&&v>.5||room<=cab.gripping())}:
    eased<1&&input.power?{...input,power}:input)
  if(dir*(cab.s-limit)>0){
    cab.s=limit
    cab.speed=cab.acceleration=cab.traction=0
    cab.holding=true
    cab.brake=1
  }
  // A careful driver slows down before the brake takes over.
  return room<=stop+HELD_MARGIN&&!cab.open&&!cab.doors
}

// Each held duty keeps its immutable service-day offset and a separate chart
// clock. Sample the chart even while slowing: doors, dwell and the handoff to
// the next run must all follow the actual car rather than wall time.
/** What slows a tram that rolls without current, in m/s². It takes some forty seconds from the speed of a street. */
const DRAG=.25
function advance(table: TrafficTable,e: TrafficEntry,local: number,dt: number,room: number,fastest=Infinity): HeldEntry{
  const {run}=e,chart=table.charts[e.key]
  const end=local+dt
  const next=chart.sample(run,end)
  const v=e.speed
  const allowed=room<1e-5?0:Math.min(fastest,v+1.2*dt,Math.sqrt(2*Math.max(0,room-v*dt)))
  const travel=Math.min(room,(v+allowed)*.5*dt)
  if(next.s-e.s<=travel+1e-8){
    const current=table.current?.(run,end)??run
    if(current!==run)return {...e,...table.charts[current.key].sample(current,end),
      key:current.key,run:current,flip:current.flip,local:end}
    return {...e,...next,local:end}
  }

  // Invert only this frame's monotone chart segment. Never move a sampled
  // position by hand: that could put open doors between platforms.
  let lo=local,hi=end
  if(travel>1e-8){
    for(let i=0;i<22;i++){
      const mid=(lo+hi)/2
      if(chart.sample(run,mid).s<=e.s+travel)lo=mid
      else hi=mid
    }
  }
  return {...e,...chart.sample(run,lo),local:lo,speed:allowed,acceleration:(allowed-v)/dt}
}

// A reversing car finishes on the departure track. Sharing data describes
// the original surveyed paths, before the final crossover was inserted.
export function turnbackOccupied(table:TrafficTable,incoming:Car,outgoing:Car){
  const turn=table.turns?.[incoming.key]
  if(!turn?.reverse||turn.to!==outgoing.key)return false
  const route=table.routes[incoming.key],shared=route.turnbackLength??0
  const fromSwitch=route.last-incoming.s,toSwitch=outgoing.s-table.routes[outgoing.key].first
  return fromSwitch<shared+spacing&&toSwitch<shared+spacing
}

export function occupied(table: TrafficTable,e: TrafficEntry,own: Car|null|undefined,live: Map<string,TrafficEntry>){
  const same=(other?: Car|null)=>{
    if(!other||other.uid===e.uid)return false
    if(turnbackOccupied(table,other,e)||sameBerth(table.routes,e,other))return true
    // One that goes the other way can also stand here, and go on.
    for(const [mine,theirs] of table.crossings?.get(e.key)?.get(other.key)??[])
      if(inPlace(table.routes[e.key],e,mine).inside&&inPlace(table.routes[other.key],other,theirs).inside)return true
    // One that is already in the switches on its way to this platform comes first.
    const into=table.routes[other.key]
    if(isRail(into)&&sameEnd(into,-1,table.routes[e.key],0)){
      const {before,committed}=inPlace(into,other,[yardStart(table,other.key,roomFor(halfTrain(into,other.run))),into.last])
      if(before<=0||committed)return true
    }
    const s=other.key===e.key?other.s:table.sharing?.map(other.key,e.key,other.s)
    if(s!=null)return Math.abs(e.s-s)<spacingTo(table.routes,e,other,s<e.s?-1:1)
    if(table.turns?.[other.key]?.to===e.key||table.sharedTurns?.get(other.key)?.has(e.key)){
      const incoming=table.routes[other.key]
      return incoming.last-other.s+e.s-table.routes[e.key].first<spacing
    }
    return false
  }
  if(same(own))return true
  for(const other of live.values())if(same(other))return true
  return false
}

/** A train whose first stations are cancelled joins on the way, whenever that becomes known. */
const halfway=({run}:TrafficEntry)=>!!run?.live&&!!run.part?.[0]

interface IndexedCar {car:Car;s:number;front:number;rear:number;stand:number;off:boolean;rail:boolean;group:IndexedGroup}
interface IndexedGroup {cars:IndexedCar[];minS:number;maxS:number;approaches:Map<number,Approach[]>}
interface ApproachTurn {reverse:boolean;shared:number;inLast:number;outFirst:number}
interface Approach {
  group:IndexedGroup
  min:number
  max:number
  sameKey:boolean
  otherRail:boolean
  keyLess:boolean
  spans:readonly [number,number][][]|null
  revSpans:readonly [number,number][][]|null
  diamonds:readonly [number,number][]|null
  berthOutMax:number
  berthInStart:number
  hasBerth:boolean
  hasCrossings:boolean
  turn:ApproachTurn|null
}

export class Separation{
  stockFor?:(entry:TrafficEntry)=>Stock|SceneryStock
  /** The overhead wire has no current. Trams roll out, stand where they stop and hold their place in the queue. */
  dead=false
  table: TrafficTable
  time: number
  project: Projection
  held=new Map<string,HeldEntry>()
  staged=new Map<string,HeldEntry>()
  private roadWaits=new Map<string,RoadWait>()
  initial: boolean
  previous: TrafficEntry[]=[]
  /** Maintenance cars now on the network, by uid. */
  private readonly crews=new Map<string,TrafficEntry>()
  private fresh=true

  private readonly networkProjection: Projection
  // Keep the buckets themselves stable so cached approaches can point
  // straight at them. Their contents belong to one update only.
  private readonly groups=new Map<string,IndexedGroup>()
  private readonly activeGroups:IndexedGroup[]=[]
  private readonly carPool:IndexedCar[]=[]
  private readonly live=new Map<string,TrafficEntry>()
  private readonly prevIds=new Set<string>()
  private readonly tramScratch:{key:string;uid:string;s:number;speed:number;flip:boolean|undefined;stock:Stock|SceneryStock}={key:'',uid:'',s:0,speed:0,flip:undefined,stock:'x54'}
  private group(key:string){
    let g=this.groups.get(key)
    if(!g)this.groups.set(key,g={cars:[],minS:Infinity,maxS:-Infinity,approaches:new Map()})
    return g
  }
  private routeKeys?:string[]

  // Only for ordinary forward scheduled traffic. Group leaders by the
  // lines that can reach this 150 m segment within braking range. Shared
  // and diamond distances still use their full, exact chainage mappings.
  // A slow tram asks for less than that, and may miss what lies beyond.
  private approaches(key:string,route:Map<number,Approach[]>,s:number,reach=brakingRange){
    const block=Math.floor(s/150),near=reach<brakingRange
    const id=block*3+(reach===8?0:reach===64?1:2)
    const saved=route.get(id)
    if(saved)return saved
    const sharing=this.table.sharing!
    const own=this.table.routes[key],train=isRail(own),room=train?2*LONGEST+couplers:spacing
    const lo=block*150,hi=lo+150+(train?trainBraking:reach)+room
    const result:Approach[]=[]
    this.routeKeys??=Object.keys(this.table.routes)
    const ownTurn=this.table.turns?.[key],ownSharedTurns=this.table.sharedTurns?.get(key)
    const ownCrossings=this.table.crossings?.get(key),ownDiamonds=sharing.diamonds?.get(key)
    for(const other of this.routeKeys){
      if(other===key){
        const sameOut=train&&sameEnd(own,-1,own,0)
        const sameIn=train&&sameEnd(own,-1,own,-1)
        const berthOutMax=sameOut?own.first+LEFT:-Infinity
        const berthInStart=sameIn?Math.min(own.last-LEFT,yardStart(this.table,own.key,roomFor(longestReach(own)))):Infinity
        result.push({group:this.group(other),min:lo,max:hi,sameKey:true,otherRail:train,keyLess:false,
          spans:null,revSpans:null,diamonds:null,berthOutMax,berthInStart,hasBerth:sameOut||sameIn,hasCrossings:false,turn:null})
        continue
      }
      // Reject leaders which cannot reach this block on their own route.
      // Keep the entire mapped span, the earliest possible competing
      // approach (including the tie tolerance), and the rear clearance.
      let min=Infinity,max=-Infinity
      const theirs=this.table.routes[other],otherRail=isRail(theirs)
      const isTurn=!!(ownTurn&&(ownTurn.to===other||ownSharedTurns?.has(other)))
      if(isTurn){
        const shared=own.turnbackLength??0
        if(!near||own.last-shared<=hi){
          min=-Infinity
          max=theirs.first+Math.max(turnClearance,shared+spacing)
        }
      }
      const sameOut=train&&otherRail&&sameEnd(own,-1,theirs,0)
      const sameIn=train&&otherRail&&sameEnd(own,-1,theirs,-1)
      if(own.last<hi&&sameOut){
        min=-Infinity
        max=theirs.first+LEFT
      }
      if(sameIn&&yardStart(this.table,key,roomFor(longestReach(own)))<hi){
        min=Math.min(min,theirs.last-LEFT,yardStart(this.table,other,roomFor(longestReach(theirs))))-LONGEST-trainBraking
        max=Infinity
      }
      const crossings=ownCrossings?.get(other)
      if(crossings)for(const [[from,to],[start,end]] of crossings){
        if(from-LONGEST>hi||to+LONGEST<lo)continue
        min=Math.min(min,start-LONGEST-trainBraking)
        max=Math.max(max,end+LONGEST)
      }
      const ranges=sharing.ranges(key,other)
      for(const knots of ranges){
        const [entry,join]=knots[0],[exit,split]=knots[knots.length-1]
        if(entry>hi||exit+(train?joinClearance:0)<lo)continue
        min=Math.min(min,join-Math.max(0,entry-lo)-1e-5)
        // Along a shared track, whoever is past the far end is also too far ahead.
        const end=near&&exit>hi?interpolate(knots,hi):null
        max=Math.max(max,end===null?split+(train?room+joinClearance:spacing):end+.01)
      }
      const diamonds=ownDiamonds?.get(other)
      if(diamonds)for(const [at,join] of diamonds){
        if(at<lo||at>hi)continue
        min=Math.min(min,join-(at-lo)-1e-5)
        max=Math.max(max,join+diamondClearance)
      }
      if(min!==Infinity){
        const berthOutMax=sameOut?theirs.first+LEFT:-Infinity
        const berthInStart=sameIn?Math.min(theirs.last-LEFT,yardStart(this.table,other,roomFor(longestReach(theirs)))):Infinity
        result.push({
          group:this.group(other),min,max,sameKey:false,otherRail,keyLess:key<other,
          spans:ranges.length?ranges:null,
          revSpans:ranges.length?sharing.ranges(other,key):null,
          diamonds:diamonds&&diamonds.length?diamonds:null,
          berthOutMax,berthInStart,hasBerth:sameOut||sameIn,
          hasCrossings:!!(crossings&&crossings.length),
          turn:isTurn?{reverse:ownTurn!.reverse,shared:own.turnbackLength??0,inLast:own.last,outFirst:theirs.first}:null,
        })
      }
    }
    route.set(id,result)
    return result
  }

  constructor(table: TrafficTable,time: number,saved: readonly SavedCar[]=[],project?: Projection){
    this.table=table
    this.time=time
    this.networkProjection=(a,b,dir)=>dutyDistance(table,a,b,dir)
    this.project=project??this.networkProjection
    this.initial=!saved.length
    for(const {id,offset,local,speed,staged} of saved){
      const run: DutyRun|undefined=table.byId.get(id)??table.works?.find(id)
      if(!run)continue
      const uid=run.vehicle??run.uid
      const storage=staged?this.staged:this.held
      storage.set(uid,{...table.charts[run.key].sample(run,local),run,uid,key:run.key,
        offset,local,speed,number:run.number,flip:run.flip})
    }
  }
  save(){
    const result: SavedCar[]=Array.from(this.held.values(),e=>({id:e.run.uid,offset:e.offset,local:e.local,speed:e.speed}))
    for(const e of this.staged.values())result.push({id:e.run.uid,offset:e.offset,local:e.local,speed:0,staged:true})
    return result
  }
  at(time: number,own?: Car|null,displaced?: string|null,roadRoom?:RoadRoom): TrafficEntry[]{
    // Waiting on an island can skip several minutes. Step through arrivals
    // during the skip so an approaching car cannot leap past a parked cab.
    // A seek to another part of the service week starts a fresh snapshot.
    if(time<this.time||time-this.time>3600){
      this.roadWaits.clear()
      this.held.clear()
      this.staged.clear()
      this.initial=true
      this.previous=[]
      this.crews.clear()
      this.fresh=true
      this.time=time
    }
    if(this.initial){
      this.initial=false
      if(this.table.sharing?.diamonds?.size){
        // Recreate the approach to a junction on a time jump. Otherwise
        // trips whose posted times overlap are born inside each other.
        const end=this.time,{dead}=this
        this.dead=false
        this.time=end-180
        this.update(this.time,null,null)
        while(this.time<end)this.update(Math.min(end,this.time+.5),null,null)
        this.dead=dead
      }
    }
    while((roadRoom||own||this.held.size||this.table.sharing||this.dead)&&time-this.time>.5)
      this.update(this.time+.5,own,displaced,roadRoom)
    return this.update(time,own,displaced,roadRoom)
  }
  // A maintenance car joins and leaves the network out of sight. One that is
  // delayed gives up its run at the first chance, before it meets a tram.
  private sendCrews(time:number,all:TrafficEntry[],own?:Car|null){
    const {works,routes}=this.table
    if(!works?.season){this.crews.clear();return}
    const fresh=this.fresh,now=works.at(time),home=own&&routes[own.key].pose(own.s)
    this.fresh=false
    for(const e of now){
      const p=routes[e.key].pose(e.s)
      if(!this.crews.has(e.uid)&&(fresh?!home||Math.hypot(p.x-home.x,p.z-home.z)>spacing+6:!works.seen(e)&&!works.leaving(e)))
        this.crews.set(e.uid,e)
    }
    for(const [uid,known] of this.crews){
      const held=this.held.get(uid)
      const e=now.find(n=>n.uid===uid)??works.sample(known.run as WorkRun,known.offset,time)
      const at=held??e
      const late=held?time-held.offset-held.local:0
      if(!at||!works.seen(at)&&(works.leaving(at)||late>45||!now.some(n=>n.uid===uid))){
        this.crews.delete(uid)
        this.held.delete(uid)
      }else if(e){
        this.crews.set(uid,e)
        all.push(e)
      }
    }
  }
  update(time: number,own?: Car|null,displaced?: string|null,roadRoom?:RoadRoom): TrafficEntry[]{
    const dt=time-this.time
    this.time=time
    const all=this.table.at(time)
    this.sendCrews(time,all,own)
    if(!roadRoom)this.roadWaits.clear()
    if(!roadRoom&&!own&&!this.held.size&&!this.table.sharing&&!this.dead){
      this.previous=displaced?all.filter(e=>e.uid!==displaced):all
      return this.previous
    }
    const live=this.live
    live.clear()
    for(let i=0;i<all.length;i++){
      const e=all[i]
      if(e.uid!==displaced)live.set(e.uid,e)
    }
    if(displaced!=null){
      this.roadWaits.delete(displaced)
      this.held.delete(displaced)
      this.staged.delete(displaced)
    }
    const prev=this.previous,routes=this.table.routes
    const prevIds=this.prevIds
    prevIds.clear()
    if(dt>0){
      const traffic=own?[...prev,own]:prev
      // Even nominal runs can converge at a merge. Legacy tables only
      // need to check for delays introduced by the driver or the queue.
      const leaders: Car[]=this.table.sharing?traffic:[...this.held.values()]
      if(!this.table.sharing&&own)leaders.push(own)
      const indexed=!!this.table.sharing&&this.project===this.networkProjection&&traffic.length>12
      if(indexed){
        for(let i=0;i<this.activeGroups.length;i++){
          const g=this.activeGroups[i]
          g.cars.length=0
          g.minS=Infinity
          g.maxS=-Infinity
        }
        this.activeGroups.length=0
        const pool=this.carPool
        for(let i=0;i<traffic.length;i++){
          const car=traffic[i],s=car.s,route=routes[car.key],rail=isRail(route)
          let f=0,r=0,stand=endClearance
          if(rail){
            const h=halfTrain(route,car.run)
            f=ahead(route,car.run,h,s)
            r=behind(route,car.run,h,s)
            stand=f+4.9
          }
          const g=this.group(car.key)
          let ic=pool[i]
          if(!ic)pool[i]=ic={car,s,front:f,rear:r,stand,off:false,rail,group:g}
          else{ic.car=car;ic.s=s;ic.front=f;ic.rear=r;ic.stand=stand;ic.rail=rail;ic.group=g}
          ic.off=offTimetable(car)
          if(!g.cars.length)this.activeGroups.push(g)
          g.cars.push(ic)
          if(s<g.minS)g.minS=s
          if(s>g.maxS)g.maxS=s
        }
      }
      const stockFor=roadRoom?this.stockFor:undefined,scratch=this.tramScratch
      for(let idx=0;idx<prev.length;idx++){
        const e=prev[idx]
        prevIds.add(e.uid)
        if(e.uid===displaced)continue
        const held=this.held.get(e.uid)
        let rail=Infinity,leader:Car|undefined
        const need=e.speed*dt+(e.speed+1.2*dt)**2/2,train=indexed?this.carPool[idx].rail:isRail(routes[e.key])
        if(indexed&&need<(train?trainBraking:brakingRange)){
          // Room beyond the need changes nothing for a tram on time, nor beside a road that is taken within 2 m.
          const reach=held||train||need>=64?brakingRange:need<8?8:64
          const es=e.s,eInfo=this.carPool[idx],eFront=eInfo.front,eOff=eInfo.off
          const list=this.approaches(e.key,eInfo.group.approaches,es,reach)
          for(let ai=0;ai<list.length;ai++){
            const a=list[ai],g=a.group,cars=g.cars
            if(!cars.length||g.maxS<a.min||g.minS>a.max)continue
            for(let oi=0;oi<cars.length;oi++){
              const o=cars[oi],other=o.car
              if(other===e||o.s<a.min||o.s>a.max)continue
              const space=!train?spacing:a.otherRail?eFront+o.rear+couplers:spacingTo(routes,e,other)
              let d:number
              if(a.sameKey){
                d=o.s-es
                if(a.hasBerth&&(o.s<=a.berthOutMax||(a.berthInStart<Infinity&&o.s+LONGEST+(Math.abs(other.speed??0)**2/1.8+Math.abs(other.speed??0)*1.6+10)>=a.berthInStart))){
                  const bd=berthDistance(this.table,e,other)
                  if(bd<d)d=bd
                }
              }else{
                d=Infinity
                if(a.spans!==null){
                  const spans=a.spans,rev=a.revSpans
                  const stand=train?(a.otherRail?o.stand:front(routes[other.key],other)+4.9):endClearance
                  const beside=train?joinClearance:0
                  for(let si=0;si<spans.length;si++){
                    const knots=spans[si],first=knots[0],last=knots[knots.length-1]
                    const entry=first[0],join=first[1],exit=last[0],split=last[1]
                    const approachDist=entry-es,otherDist=join-o.s,beyond=o.s-split
                    if(es-exit>beside||beyond>space+beside)continue
                    let gap:number
                    if(otherDist>0){
                      if(approachDist<=0||otherDist>approachDist+1e-6)continue
                      if(Math.abs(otherDist-approachDist)<=1e-6&&a.keyLess)continue
                      if(otherDist>stand&&!other.speed)continue
                      gap=train?Math.max(0,approachDist-joinClearance):approachDist
                    }else if(beyond>0){
                      gap=exit-es+beyond
                    }else{
                      let mapped:number|null=null
                      if(Number.isFinite(o.s)&&rev!==null){
                        for(let ri=0;ri<rev.length;ri++){
                          const t=interpolate(rev[ri],o.s)
                          if(t!==null){mapped=t;break}
                        }
                      }
                      if(mapped===null)continue
                      gap=mapped-es
                    }
                    if(gap>=0&&gap<d)d=gap
                  }
                }
                if(a.hasBerth&&(o.s<=a.berthOutMax||(a.berthInStart<Infinity&&o.s+LONGEST+(Math.abs(other.speed??0)**2/1.8+Math.abs(other.speed??0)*1.6+10)>=a.berthInStart))){
                  const bd=berthDistance(this.table,e,other)
                  if(bd<d)d=bd
                }
                if(a.hasCrossings&&(eOff||o.off)){
                  const cd=crossingDistance(this.table,e,other)
                  if(cd<d)d=cd
                }
                if(a.diamonds!==null){
                  const ds=a.diamonds
                  for(let di=0;di<ds.length;di++){
                    const dm=ds[di],approachDist=dm[0]-es,otherDist=dm[1]-o.s
                    if(approachDist<=0||otherDist< -diamondClearance||otherDist>approachDist||
                      (otherDist===approachDist&&a.keyLess)||otherDist>diamondClearance&&!other.speed)continue
                    const cand=Math.max(0,approachDist-32)+spacing
                    if(cand<d)d=cand
                  }
                }
                if(a.turn!==null){
                  const tn=a.turn,exit=o.s-tn.outFirst,approachDist=tn.inLast-es
                  if(tn.shared+spacing>turnClearance&&exit<=tn.shared+spacing){
                    const cand=Math.max(0,approachDist-tn.shared)
                    if(cand<d)d=cand
                  }else if(exit<=turnClearance){
                    const cand=approachDist+(tn.reverse?Math.max(0,exit-30):exit)
                    if(cand<d)d=cand
                  }
                }
              }
              const room=d<0?Infinity:Math.max(0,d-space)
              if(room>=rail)continue
              rail=room
              leader=other
            }
          }
        }else rail=clearance(e,held?traffic:leaders,this.project,1,other=>spacingTo(this.table.routes,e,other))
        // The timetable already keeps trains on time out of each other's way.
        if(train&&rail<Infinity&&(offTimetable(e)||leader&&offTimetable(leader)))rail=clearOfSwitches(this.table,e,rail)
        let road=Infinity
        if(roadRoom){
          if(stockFor){
            scratch.key=e.key;scratch.uid=e.uid;scratch.s=e.s;scratch.speed=e.speed;scratch.flip=e.flip;scratch.stock=stockFor(e)
            road=roadRoom(scratch)
          }else road=roadRoom(e)
        }
        const available=Math.min(rail,road),rolls=this.dead&&!train
        // Whoever cannot move asks for no way, so that a dark junction stays free for the others.
        if(!rolls&&roadRoom&&road<=2&&e.active&&e.doors===0&&rail>road&&rail>.05){
          const local=e.local??(time-dt-e.offset)
          const moving=e.stop<0&&!e.run.layover||this.table.charts[e.key].sample(e.run,local+dt).s>e.s+1e-10
          const tram=stockFor?{key:scratch.key,uid:scratch.uid,s:scratch.s,speed:scratch.speed,flip:scratch.flip,stock:scratch.stock}:e
          if(moving)roadRoom.claim?.(tram,1)
          if(roadRoom.onStall)observeWait(this.roadWaits,e.uid,tram,1,dt,roadRoom,moving&&road<=.1)
        }else this.roadWaits.delete(e.uid)
        if(!rolls&&!held&&available>need)continue
        if(held&&available<1e-5&&!e.speed&&e.stop<0&&!e.run.layover){
          if(e.acceleration)this.held.set(e.uid,{...e,local:held.local,acceleration:0})
          continue
        }
        const local=e.local??(time-dt-e.offset)
        const next=advance(this.table,e,local,dt,available,rolls?Math.max(0,e.speed-DRAG*dt):Infinity)
        // Once the doors are fully open, spend only surplus dwell on
        // recovery. Keep the closing cycle and never depart ahead of time.
        if(held&&next.doors===1&&e.doors<1&&next.stop<next.run.arrive.length-1){
          const i=next.stop,arrival=next.run.arrive[i]
          const minimum=next.run.stands?.[i]??(i===0?25:14)
          const spare=next.run.depart[i]-arrival-minimum
          const saved=Math.min(spare,time-next.offset-next.local)
          if(saved>0){
            next.local+=saved
            next.until-=saved
          }
        }
        // A maintenance car makes up time while it waits to go back.
        if(held&&next.run.through&&next.run.next&&!next.speed&&next.local>=next.run.start+next.run.through.duration)
          next.local=Math.max(next.local,Math.min(time-next.offset,next.run.arrive[1]))
        // Recover delay inside a closed-door layover. Each interval
        // ends at the next movement, never skip a leg or a platform call.
        if(held&&next.run.layover&&next.stop<0&&!next.speed){
          const stages=next.run.layover
          for(let i=1;i<stages.length;i++){
            const {leg,start}=stages[i-1]
            if(next.local>=start+leg.minimum&&next.local<stages[i].start){
              next.local=Math.min(time-next.offset,stages[i].start)
              break
            }
          }
        }
        if(!next.active)this.held.delete(e.uid)
        else if(held||next.local<local+dt)this.held.set(e.uid,next)
      }
    }else{
      for(let i=0;i<prev.length;i++)prevIds.add(prev[i].uid)
    }
    for(const [uid,e] of this.held)live.set(uid,e)
    // A depot start has no predecessor. Admit it to the network once its
    // first berth is free. Never withdraw a car which is already in play.
    if(own||this.staged.size||this.held.size||all.some(e=>e.run?.live)){
      for(const [uid,e] of live){
        const joins=halfway(e)
        if(!e.run||!joins&&(e.run.previousId||e.stop!==0||time-e.offset-e.run.arrive[0]>dt+1e-6)||
           this.held.has(uid)||this.staged.has(uid)||prevIds.has(uid))continue
        if(occupied(this.table,e,own,live)){
          this.staged.set(uid,{...e,local:joins?time-e.offset:e.run.arrive[0],speed:0,doors:0})
        }
      }
      for(const [uid,e] of this.staged){
        live.delete(uid)
        if(occupied(this.table,e,own,live))continue
        this.staged.delete(uid)
        this.held.set(uid,e)
        live.set(uid,e)
      }
    }
    for(const id of this.roadWaits.keys())if(!live.has(id))this.roadWaits.delete(id)
    this.previous=Array.from(live.values())
    return this.previous.slice()
  }
}
