// Service trips and physical cars have separate identities. GTFS supplies no
// blocks for this feed. All links below are local simulation decisions.
import {shortPlatforms} from '../vehicles/compact.js'
import {assignRestaurants} from './restaurant.js'
import {protectStarts} from './start-slots.js'
import {Column,Points,Route,angle,mix,smooth,berth} from '../core/route.js'
import {Timetable} from './service.js'
import {checkMeets,crossingsFrom,settleTrains,type Crossings} from './trains.js'
import type {WorkCars} from './workcars.js'
export {bodySections} from '../core/route.js'

import type {Point,Routes} from '../core/route.js'
import type {Run,ActiveRun} from './service.js'
import type {Coupled} from '../vehicles/commuter/coupling.js'
import type {Stock,WorkStock} from '../vehicles/stock.js'
import type {RailSharing} from './sharing/index.js'
import {record,list,numbers} from '../core/rc.js'

export interface Turn {
  to: string
  reverse: boolean
  connector?: boolean
  via?: Point[]
}
export type Turns = Record<string,Turn>
export type DutyRoutes = Record<string,Route & {turn: Turn}>

export interface DutyRun extends Run, Coupled {
  restaurant?: boolean
  work?: {stock:WorkStock,job:'brush'|'grind'|'spray'}
  priorDeparture?: string
  previousId?: string
  next?: DutyRun
  /** The player's trip ends here, because the train goes on as one that nobody can board. */
  ends?: boolean
  reverses?: boolean
  vehicle?: string
  number?: number
  flip?: boolean
  /** The very vehicle that makes this run, where the timetable's own choice does not count. */
  body?: {readonly stock:Stock;readonly number:number}
}
export interface ActiveDuty extends ActiveRun {
  run: DutyRun
  number: number
  flip: boolean
}

export function checkTurns(data: unknown): asserts data is Turns {
  if(!record(data))throw Error('Missing turns')
  for(const [key,t] of Object.entries(data)){
    if(!key||key in Object.prototype||!record(t)||typeof t.to!=='string'||!t.to||t.to in Object.prototype||
       typeof t.reverse!=='boolean'||(t.connector!==undefined&&typeof t.connector!=='boolean'))
      throw Error('Invalid turn for '+key)
    if(t.via!==undefined){
      if(!list(t.via))throw Error('Invalid crossover for '+key)
      for(const point of t.via)if(!numbers(point)||point.length!==3)throw Error('Invalid crossover for '+key)
    }
  }
}

function identity(run: DutyRun){
  const {vehicle:uid,number,flip}=run
  if(uid===undefined||number===undefined||flip===undefined)throw Error('Unassigned duty '+run.uid)
  return {uid,number,flip}
}

export const line12Turns: Turns={
  '12-0':{to:'12-1',reverse:true},
  '12-1':{to:'12-0',reverse:false}
}

// Keilaniemi's switch starts 165 m before arrival and rejoins 142 m
// beyond departure. Never look beyond the neighbouring passenger call.
const switchRange=200
function departureJoin(route: Route,x: number,z: number){
  return route.nearest(x,z,route.first,Math.min(route.first+switchRange,route.stops[1].s))
}

// Borrow the outgoing path for a half-car either side of the stop, so
// every seat stays put at handoff without changing the compiled alignment.
function approach(incoming: Route,outgoing: Route,turn: Turn,pairedStubs: boolean){
  const {reverse,via:crossover}=turn
  const sign=reverse?-1:1
  const exit=outgoing.first
  let start=incoming.last-90
  let turnbackLength=0
  type Position = {x:number,y:number,z:number}
  const knots: (Position & {s:number})[]=[]
  function append(p: Position){
    const prev=knots.at(-1)
    const s=prev?prev.s+Math.hypot(p.x-prev.x,p.z-prev.z):start
    knots.push({x:p.x,y:p.y,z:p.z,s})
  }
  if(reverse){
    if(!crossover?.length)throw Error('Missing crossover for '+incoming.key)
    const [x,,z]=crossover[0]
    const previous=incoming.stops[incoming.stops.length-2].s
    const entry=incoming.nearest(x,z,Math.max(previous,incoming.last-switchRange),incoming.last)
    if(entry.s<=previous)throw Error('Crossover before final leg on '+incoming.key)
    start=Math.max(previous,Math.min(start,entry.s-1))
    for(let d=start;d<entry.s-.25;d++)append(incoming.pose(d))
    for(const [x,y,z] of crossover)append({x,y,z})
    const [ex,,ez]=crossover[crossover.length-1]
    const link=departureJoin(outgoing,ex,ez)
    if(entry.distance>.02||link.distance>.02||link.s>=outgoing.stops[1].s)throw Error('Detached crossover to '+outgoing.key)
    turnbackLength=link.s-exit
  }else{
    for(let d=start;d<incoming.last-28;d++)append(incoming.pose(d))
    append(outgoing.pose(exit-24))
  }
  const end=knots[knots.length-1].s
  const last=end+(reverse?turnbackLength:24)
  function point(s: number){
    if(s<start)return incoming.pose(s)
    // From the switch onward follow the curved departure rail directly.
    if(s>=end)return outgoing.pose(exit+sign*(s-last))
    const i=knots.findIndex(p=>p.s>s)
    const a=knots[i-1],b=knots[i],f=(s-a.s)/(b.s-a.s)
    return {x:mix(a.x,b.x,f),y:mix(a.y,b.y,f),z:mix(a.z,b.z,f)}
  }
  const step=incoming.step
  const n=Math.ceil((last+Math.min(35,reverse?exit:outgoing.length-exit))/step)
  // The way in stays the shared survey. Only the turn has points of its own.
  const own=Math.max(0,Math.min(incoming.points.length,Math.ceil(start/step)))
  const turned:Point[]=[],speeds:number[]=[]
  for(let i=own;i<=n;i++){
    const p=point(i*step)
    turned.push([p.x,p.y,p.z])
    const limit=incoming.limitAt(i*step)
    speeds.push(reverse?Math.min(limit,18):limit)
  }
  const points=Points.join([incoming.points.slice(0,own),Points.of(turned)])
  const speed=Column.join([incoming.speed.slice(0,own),Column.of(speeds)])
  const stops=incoming.stops.slice()
  // A double-ended line has separate published arrival and departure IDs
  // even when one physical berth serves both. Keep the legacy loop aliases.
  const call=pairedStubs?stops[stops.length-1]:outgoing.stops[0]
  stops[stops.length-1]={...call,s:last,side:sign===outgoing.stops[0].side?1:-1}
  const route=new Route(incoming.key,{...incoming,points,length:n*step,last,stops,speed})
  route.bridgeRanges=incoming.bridgeRanges
  const pose=route.pose.bind(route),run=route.run.bind(route),beyond=route.beyond.bind(route)
  route.run=(s,out)=>s-last<=-26?run(s,out):route.pose(s,0,out)
  route.beyond=(s,x,z,reach)=>s-last<=-26&&beyond(s,x,z,reach)
  route.pose=(s,lateral=0,out)=>{
    const d=s-last
    if(d<=-26)return pose(s,lateral,out)
    const p=outgoing.pose(exit+sign*d,sign*lateral,d>=-23.6?out:undefined)
    if(reverse){
      p.tx*=-1;p.tz*=-1;p.bearing+=Math.PI;p.grade*=-1;p.curvature*=-1
    }
    if(d>=-23.6)return p
    // Ease out the last fraction of a sample and match the stock rail tangent.
    const q=pose(s,lateral),f=smooth((d+26)/2.4)
    const bearing=q.bearing+angle(q.bearing,p.bearing)*f
    return {...q,x:mix(q.x,p.x,f),y:mix(q.y,p.y,f),z:mix(q.z,p.z,f),
      bearing,tx:Math.sin(bearing),tz:-Math.cos(bearing),grade:mix(q.grade,p.grade,f),
      curvature:mix(q.curvature,p.curvature,f)}
  }
  return Object.assign(route,{turn,turnbackLength})
}

// Clipped commuter runs end at the coverage boundary without a tram turn.
export function surfaceRoutes(rails:Routes,turns:unknown):Routes{
  return {...rails,...dutyRoutes(rails,turns)}
}

export function dutyRoutes(rails: Routes,turns: unknown): DutyRoutes {
  checkTurns(turns)
  const routes=Object.fromEntries(Object.entries(rails).filter(([,r])=>r.vehicle!=='sm5'))
  const berths={...routes}
  for(const [key,route] of Object.entries(routes)){
    const turn=turns?.[key]
    if(!turn||!Object.hasOwn(routes,turn.to))throw Error('Missing turn for '+key)
    if(turn.connector)berths[key]=Object.assign(new Route(key,route),route,{serviceCount:route.stops.length-1})
    if(!turn.reverse)continue
    if(!turn.via?.length)throw Error('Missing crossover for '+key+'. Recompile paths.rc.')
    const raw=routes[turn.to],[x,,z]=turn.via[turn.via.length-1]
    const join=departureJoin(raw,x,z)
    // Allow half a car, stopping tolerance and a metre past the switch.
    const first=Math.min(raw.first,join.s-17-6.5-1)
    // H0711 has 20 m behind the origin, leaving 3 m past the X54 tail.
    if(first<20)throw Error('No safe turnback berth at '+turn.to)
    const stops=raw.stops.slice()
    stops[0]={...stops[0],s:first}
    berths[turn.to]=Object.assign(new Route(turn.to,raw),raw,{stops,first})
  }
  const result: DutyRoutes={}
  for(const [key,incoming] of Object.entries(berths)){
    const {to,reverse}=turns[key]
    if(!reverse&&incoming.stops[incoming.stops.length-1].code!==berths[to].stops[0].code)
      throw Error('Missing physical loop from '+key+' to '+to)
    const pairedStubs=reverse&&turns[to].reverse&&turns[to].to===key
    result[key]=approach(incoming,berths[to],turns[key],pairedStubs)
  }
  return result
}

// Each terminal has one usable departure berth. Pair in chronological order.
// A slightly late arrival can delay its departure. Do not steal a departure
// needed by a later, closer arrival when two trips enter and only one leaves.
function arrival(run: Run){
  return run.arrive[run.arrive.length-1]
}

function pair(arrivals: DutyRun[],departures: DutyRun[],reverse: boolean,minimum=-65){
  let j=0
  for(const [i,run] of arrivals.entries()){
    const end=arrival(run)
    while(departures[j]&&(departures[j].start<end+minimum||departures[j].start<=run.start))j++
    run.priorDeparture=departures[j-1]?.uid
    const next=departures[j]
    if(!next||next.start>end+1800||(arrivals[i+1]&&arrival(arrivals[i+1])<next.start-65))continue
    run.next=next
    run.reverses=reverse
    next.previousId=run.uid
    j++
  }
}

// Same code alone is insufficient. Require a common approach and verify the
// full vehicle plus stopping tolerance on the two outbound alignments.
function commonLoop({routes,turns}:DutyTable,a:string,b:string){
  const first=routes[turns[a].to],second=routes[turns[b].to]
  const lead=routes[a].stops.at(-2)?.code
  if(!lead||routes[b].stops.at(-2)?.code!==lead||
      first.stops[0].code!==second.stops[0].code||!first.stops[0].code||
      first.stops[0].side!==second.stops[0].side||
      shortPlatforms(first.line)!==shortPlatforms(second.line)||
      !!first.longTram!==!!second.longTram)return false
  for(let d=-23;d<=23;d++){
    const p=first.pose(first.first+d),q=second.pose(second.first+d)
    if(Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)>.02)return false
  }
  return true
}

function pairLoops(table:DutyTable,day:number){
  const {runs,routes,turns}=table
  const inbound=new Set<string>()
  const groups:string[][]=[]
  for(const [from,turn] of Object.entries(turns)){
    const {to,reverse}=turn
    if(!runs[from]||!runs[to])continue
    if(inbound.has(to))throw Error('Ambiguous turn into '+to)
    inbound.add(to)
    if(reverse||turn.connector||routes[from].line!==routes[to].line||
        !runs[from][day].length||!runs[to][day].length){
      pair(runs[from][day],runs[to][day],reverse)
      continue
    }
    const group=groups.find(ks=>ks.every(k=>commonLoop(table,k,from)))
    if(group)group.push(from)
    else groups.push([from])
  }
  for(const keys of groups){
    if(keys.length===1){
      pair(runs[keys[0]][day],runs[turns[keys[0]].to][day],false)
      continue
    }
    for(const key of keys){
      const pool=table.sharedTurns.get(key)??new Set<string>()
      for(const other of keys)pool.add(turns[other].to)
      table.sharedTurns.set(key,pool)
    }
    const arrivals=keys.flatMap(k=>runs[k][day]).sort((a,b)=>arrival(a)-arrival(b)||a.uid.localeCompare(b.uid))
    const departures=keys.flatMap(k=>runs[turns[k].to][day]).sort((a,b)=>a.start-b.start||a.uid.localeCompare(b.uid))
    pair(arrivals,departures,false,0)
  }
}

function delay(run: Run,seconds: number){
  if(seconds<=0)return
  run.start+=seconds
  for(let i=0;i<run.arrive.length;i++){
    run.arrive[i]+=seconds
    run.depart[i]+=seconds
  }
}

// Once two services join the same sequence of stops into a terminus,
// they cannot pass. For inverted departure slots, wait with doors open
// on the last independent platform until the earlier car reaches the merge.
function orderInterlinedApproaches(table: Timetable,runs: DutyRun[]){
  const branches=new Map<string,{run:DutyRun,departure:number}[]>()
  for(const run of runs){
    if(!run.next||table.routes[run.key].line===table.routes[run.next.key].line)continue
    const code=table.routes[run.key].stops.at(-1)?.code
    if(!code||table.routes[run.next.key].stops[0].code!==code)continue
    const cars=branches.get(code)??[]
    cars.push({run,departure:run.next.start})
    branches.set(code,cars)
  }
  for(const cars of branches.values()){
    const lines=new Set(cars.map(({run})=>run.key))
    if(lines.size!==2)continue
    const [a,b]=Array.from(lines,k=>table.routes[k].stops)
    let common=1
    while(common<Math.min(a.length,b.length)&&a.at(-common-1)?.code&&
          a.at(-common-1)?.code===b.at(-common-1)?.code)common++
    if(common<2||common+1>=Math.min(a.length,b.length))continue
    cars.sort((a,b)=>a.departure-b.departure)
    for(let i=1;i<cars.length;i++){
      const prior=cars[i-1].run,run=cars[i].run
      if(prior.key===run.key)continue
      const j=run.depart.length-common-1
      const first=prior.arrive[prior.arrive.length-common]
      if(run.arrive[j+1]<first)run.depart[j]=Math.max(run.depart[j],first)
    }
  }
}

// Reserve a shared berth once per visit. A paired arrival and departure
// occupy one slot. Stage long layovers on the approach only where other
// services need the platform, including the Nihti loop.
function reservePlatforms(table: Timetable,runs: DutyRun[],shared: Set<string>,visits: Map<string,number>){
  orderInterlinedApproaches(table,runs)
  const events: {run:DutyRun,i:number,at:number,ready:number,code:string,next?:DutyRun}[]=[]
  const clear=new Map<string,number>(),queue=new Map<string,number[]>(),approach=new Map<string,number>()
  // Only release a visit once its incoming departure is final, including
  // the first leg after a paired terminal visit.
  function enqueue(run: DutyRun,i: number){
    const route=table.routes[run.key],code=berth(route,route.stops[i])
    const next=i===run.arrive.length-1?run.next:undefined
    let at=run.arrive[i]
    if(i)at=Math.max(at,run.depart[i-1]+table.charts[run.key].legs[i-1].minimum)
    const ready=at
    // At Olympia the only two visits are the arrival and the same car's
    // outbound start. Keep its scheduled approach and wait with doors open.
    // The clear time below still protects against the previous vehicle.
    if(next&&shared.has(code)&&(visits.get(code)!==2||table.routes[next.key].stops[0].code!==code))
      at=Math.max(at,next.start-40)
    // Cars enter each loop in departure order from its single upstream berth.
    if(i===run.arrive.length-1&&shared.has(code)){
      at=Math.max(at,(approach.get(code)??0)+1)
      approach.set(code,at)
    }
    // Keep the earliest visit at the end. Insert after equal entries so
    // pop still takes the newest visit when even the UIDs collate equally.
    let lo=0,hi=events.length
    while(lo<hi){
      const mid=(lo+hi)>>>1,other=events[mid]
      if((other.at-at||other.run.uid.localeCompare(run.uid))<0)hi=mid
      else lo=mid+1
    }
    events.splice(lo,0,{run,i,at,ready,code,next})
  }
  for(const run of runs)if(!run.previousId)enqueue(run,0)
  while(events.length){
    const event=events.pop()
    if(!event)break
    const {run,i,at,code,next}=event
    // Keep the reservation order even with a depot start in the queue.
    // Board at the berth as soon as both the car and the platform are ready.
    const paired=next&&table.routes[next.key].stops[0].code===code
    let arrival=Math.max(paired?event.ready:at,clear.get(code)??0)
    if(i===run.arrive.length-1&&shared.has(code)&&(!paired||arrival>event.ready+.001))
      arrival=table.charts[run.key].layover(run,arrival,queue)
    // Both charts must see the same instant after converting the weekly
    // clock back to service-day seconds, even for fractional arrivals.
    // A staged approach already has an exact endpoint from its last leg.
    if(next&&!run.layover){
      const offset=run.day*86400
      arrival=(offset+arrival)-offset
    }
    run.arrive[i]=arrival
    if(next){
      next.arrive[0]=arrival
      next.start=next.depart[0]=run.depart[i]=Math.max(next.start,arrival+25)
    }else{
      const dwell=i===0?25:i===run.arrive.length-1?38:14
      run.depart[i]=Math.max(run.depart[i],arrival+dwell)
      if(!i)run.start=run.depart[0]
    }
    if(shared.has(code))clear.set(code,run.depart[i]+22)
    if(next)enqueue(next,1)
    else if(i+1<run.arrive.length)enqueue(run,i+1)
  }
}

/** One list for all equal ones. Most runs keep the same times on several days of the week. */
function oneOfEach(){
  const known=new Map<number,number[][]>()
  return (list:number[])=>{
    let hash=list.length
    for(let i=0;i<list.length;i++)hash=Math.imul(hash^list[i]*16,16777619)
    const alike=known.get(hash)
    const same=alike?.find(l=>l===list||l.length===list.length&&l.every((v,i)=>v===list[i]))
    if(same)return same
    // A list that grew has room to spare. A copy has none.
    const own=list.slice()
    if(alike)alike.push(own)
    else known.set(hash,[own])
    return own
  }
}

export class DutyTable extends Timetable{
  works?: WorkCars
  turns: Turns
  readonly sharedTurns=new Map<string,Set<string>>()
  sharing?: RailSharing
  readonly crossings: Crossings
  declare runs: Record<string,DutyRun[][]>
  declare byId: Map<string,DutyRun>

  constructor(routes: Routes,source: unknown,turns?: unknown,meets: unknown=[],opposed: unknown=[]){
    super(routes,source)
    if(turns==null){
      const defaults: Record<string,unknown>={}
      for(const [key,r] of Object.entries(routes)){
        const turn=('turn' in r?r.turn:undefined)??line12Turns[key]
        if(turn)defaults[key]=turn
      }
      turns=defaults
    }
    checkTurns(turns)
    checkMeets(meets)
    checkMeets(opposed)
    this.crossings=crossingsFrom([...meets,...opposed])
    this.turns=turns
    for(let day=0;day<7;day++){
      const lines=new Map<string,string|undefined>(),shared=new Set<string>(),visits=new Map<string,number>()
      for(const route of Object.values(routes))if(route.vehicle!=='sm5'&&this.runs[route.key][day].length)for(const stop of route.stops){
        const code=berth(route,stop)
        if(!code)continue
        visits.set(code,(visits.get(code)??0)+1)
        if(lines.has(code)&&lines.get(code)!==route.line)shared.add(code)
        lines.set(code,route.line)
      }
      const runs=Object.values(this.runs).flatMap(week=>week[day]).sort((a,b)=>a.start-b.start||a.uid.localeCompare(b.uid))
      pairLoops(this,day)
      const [trains,trams]=[true,false].map(rail=>runs.filter(run=>(routes[run.key].vehicle==='sm5')===rail))
      settleTrains(this,trains,meets)
      let number=638
      for(const first of runs){
        if(first.previousId)continue
        let flip=false
        for(let run: DutyRun|undefined=first;run;run=run.next){
          run.vehicle=first.uid
          run.number=number
          run.flip=flip
          if(run.reverses)flip=!flip
        }
        number++
      }
      // Propagate actual times forward. Extend the last leg where the berth
      // is occupied, never freeze a moving tram or board through a closed door.
      for(const run of runs){
        const to=turns[run.key]?.to
        if(!this.runs[to])continue
        const before=run.priorDeparture===undefined?undefined:this.byId.get(run.priorDeparture)
        const last=run.arrive.length-1
        if(before)run.arrive[last]=Math.max(run.arrive[last],before.start+55)
        const arrival=run.arrive[last]
        if(run.next){
          delay(run.next,arrival+25-run.next.start)
          // Both charts share one door cycle. Only the outbound chart owns
          // this car from the instant it reaches the platform.
          run.next.arrive[0]=arrival
          run.depart[last]=run.next.start
        }else run.depart[last]=arrival+38
      }
      if(shared.size)reservePlatforms(this,trams,shared,visits)
      protectStarts(this,trams)
      assignRestaurants(runs,routes)
    }
    // The times are settled. From here on a change gives a run lists of its own.
    const one=oneOfEach()
    for(const run of this.byId.values()){
      run.arrive=one(run.arrive)
      run.depart=one(run.depart)
      const {trip}=run
      trip.arrivals=one(trip.arrivals)
      trip.departures=one(trip.departures)
    }
  }

  current(run: DutyRun,local: number){
    while(run.next&&local>=arrival(run))run=run.next
    return run
  }

  at(time: number){
    const active: ActiveDuty[]=[]
    const entries=this.activeEntries(time)
    for(let i=0;i<entries.length;i++){
      const {key,chart,offset}=entries[i],run=entries[i].run as DutyRun
      const t=time-offset
      const end=run.depart[run.depart.length-1]
      if(end===undefined)throw Error('Missing departure for '+run.id)
      if(t < -60 || t>86400+21600 || run.absent || t<run.arrive[0] || t>end)continue
      if(run.next&&t>=arrival(run))continue
      const {vehicle:uid,number,flip}=run
      if(uid===undefined||number===undefined||flip===undefined)throw Error('Unassigned duty '+run.uid)
      active.push(chart.sampleInto(run,t,{s:0,speed:0,acceleration:0,doors:0,doorSide:1,stop:-1,until:0,active:true,key,run,offset,uid,number,flip}))
    }
    return active
  }

  ride(...args: Parameters<Timetable['ride']>){
    const e=super.ride(...args)
    const run: DutyRun=e.run
    return {...e,run,...identity(run)}
  }
}
