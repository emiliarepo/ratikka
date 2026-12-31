import {berth,clamp,lineKey,mod,type Pose,type Route,type Routes,type Stop} from '../core/route.js'
import {finite,list,numbers,record} from '../core/rc.js'

// A chart can also bind bare timings in a simulation without a GTFS identity.
export interface Timings {
  trip_id?: string
  arrivals: number[]
  departures: number[]
  /** Seconds that a train stands at the first stop before it leaves, and at the last one before it goes to the depot. */
  ready?: number
  stay?: number
}
export interface Trip extends Timings {
  date: string
  trip_id: string
  /** The run that the same train makes after this one. */
  next?: string
  /** The train goes on in the same direction, so its driver stays in the same cab. */
  through?: boolean
  /** A long-distance train: what the signs call it, where it goes or comes from, and its vehicles from the front. */
  name?: string
  town?: [fi:string,sv:string]
  cars?: string
  /** Metres. */
  length?: number
}
export interface Schedule {
  week: string
  routes: Record<string,Trip[]>
}
export interface LayoverStep {
  start: number
  leg: RunSection
}
export interface BoundRun<T extends Timings = Timings> {
  id: T['trip_id']
  start: number
  arrive: number[]
  depart: number[]
  trip: T
  layover?: LayoverStep[]
  /** One run from end to end that calls nowhere. */
  through?: {leg: RunSection, duration: number}
  /** How this driver goes from each stop to the next one, where it is not as everybody does. */
  driven?: readonly (RunSection|undefined)[]
  /** Seconds that this driver stands at a stop at least, also with time to make up. */
  stands?: readonly (number|undefined)[]
}
export interface Run extends BoundRun<Trip> {
  key: string
  day: number
  uid: string
  /** The real train does not run today. */
  absent?: boolean
  /** It runs at other times than the stored timetable, which keeps trains apart at switches. */
  live?: boolean
  /** The first and the last stop, when the real train runs only a part of its way today. */
  part?: readonly [from: number,to: number]
}
export interface Sample {
  s: number
  speed: number
  acceleration: number
  doors: number
  doorSide: Stop['side']
  stop: number
  until: number
  active: boolean
}
export interface Platform {
  key: string
  index: number
}
export interface Departure extends Platform {
  line: string | undefined
  destination: string | undefined
  departure: number
  scheduled: number
  run: Run
  offset: number
  minutes: number
}

/** Give the player time to board, even when a train stands at Helsinki for a long time. */
export function boardingTime({run,index,departure}:Departure){
  const dwell=Math.min(30,run.depart[index]-run.arrive[index])
  return departure-Math.min(11,dwell*.72)
}

export interface ActiveRun extends Sample {
  key: string
  run: Run
  offset: number
  uid: string
}

function lastDeparture(run: BoundRun) {
  const time = run.depart[run.depart.length - 1]
  if (time === undefined) throw Error('Missing departure for '+run.id)
  return time
}

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value+'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value
}

function checkTimes(row: unknown, key: string, count: number): asserts row is Timings {
  if (!record(row) || (row.trip_id !== undefined && typeof row.trip_id !== 'string'))
    throw Error('timetable.rc '+key+' needs a trip record')
  for (const times of [row.arrivals,row.departures])
    if (!numbers(times) || times.length !== count)
      throw Error('timetable.rc '+key+' '+row.trip_id+' needs '+count+' arrivals and departures')
}

function checkTrips(rows: unknown, key: string, count: number): asserts rows is Trip[] {
  if (!list(rows)) throw Error('timetable.rc needs trips for '+key)
  for (const [i,row] of rows.entries()) {
    if (!record(row) || !validDate(row.date) || typeof row.trip_id !== 'string' || !row.trip_id)
      throw Error('timetable.rc '+key+' row '+i+' needs a date and trip ID')
    if (row.next !== undefined && typeof row.next !== 'string' ||
        row.through !== undefined && typeof row.through !== 'boolean' ||
        [row.ready,row.stay].some(v => v !== undefined && !(finite(v) && v >= 0)))
      throw Error('timetable.rc '+key+' row '+i+' needs a valid stay at its ends')
    if ([row.name,row.cars].some(v => v !== undefined && typeof v !== 'string') ||
        row.town !== undefined && !(list(row.town) && row.town.length === 2 && row.town.every(v => typeof v === 'string')) ||
        row.length !== undefined && !(finite(row.length) && row.length > 0))
      throw Error('timetable.rc '+key+' row '+i+' needs a valid train')
    checkTimes(row,key,count)
    // Most trips have the same minutes in both lists, and nobody changes the lists of a trip.
    if (row.arrivals.every((t,i) => t === row.departures[i])) row.departures = row.arrivals
  }
}

export function scheduleFrom(data: unknown, routes: Routes): Schedule {
  if (!record(data) || (data.version !== undefined && data.version !== 1) ||
      !validDate(data.week) || !record(data.routes))
    throw Error('timetable.rc needs a service week and route map (version 1)')
  const selected: Schedule = {week:data.week,routes:{}}
  for (const [key,route] of Object.entries(routes)) {
    const rows = data.routes[key]
    checkTrips(rows,key,route.serviceCount)
    selected.routes[key] = rows
  }
  return selected
}

// GTFS times can be rounded to a minute and even give two adjacent arrivals the
// same timestamp. Build a physically monotone running chart before interpolation.
const DAY=86400
const upperBound=(arr: ArrayLike<number>,t: number)=>{
  let lo=0,hi=arr.length
  while(lo<hi){const m=(lo+hi)>>1;if(arr[m]<=t)lo=m+1;else hi=m}
  return lo
}

const here={} as Pose
/** The speed that a bend allows, in m/s. Railway curves are long and canted, and a kink between two
 *  surveyed points is not one of them, so trains are held only by the way the line turns over 100 m. */
export function bend(route: Route,s: number,curvature: number){
  if(route.vehicle!=='sm5')return Math.sqrt(1.02/Math.max(.0005,Math.abs(curvature)))
  const a=Math.max(0,s-50),b=Math.min(route.length,s+50),turn=route.run(b,here).bearing-route.run(a,here).bearing
  return Math.sqrt(1.3/Math.max(.0005,Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))/(b-a)))
}

/** The hardest that a tram brakes and pulls away, in m/s². */
const BRAKE=2.45,PULL=1.2
/** Every so many steps a section notes the time. */
const MARK=16

interface SectionHint {
  leg:number
  sec:RunSection|undefined
  i:number
  from:number
  to:number
  markEnd:number
}

export class RunSection {
  start: number
  length: number
  ds: number
  /** The speed after each step. The whole region has a million steps, so the times between the marks are
   * worked out again from the speeds, to the last bit: a tram that shifts by a hair changes the game. */
  v: Float64Array
  private marks: Float64Array
  minimum: number

  /** A train can enter or leave the section at speed, where the map ends. */
  constructor(route: Route,start: number,end: number,step=1.5,from=false,to=false){
    this.start=start
    this.length=end-start
    if(!(this.length>0))throw Error('Non-increasing stop distances on '+route.key)
    const n=Math.max(2,Math.ceil(this.length/step))
    this.ds=this.length/n
    this.v=new Float64Array(n+1)
    for(let j=from?0:1;j<(to?n+1:n);j++){
      const {limit:signed,grade,curvature}=route.run(this.start+j*this.ds,here)
      const limit=Math.min(signed/3.6*.991,bend(route,start+j*this.ds,curvature))
      const acceleration=clamp(1.11-grade*7,.7,1.2)
      this.v[j]=j?Math.min(limit, Math.sqrt(this.v[j-1]**2+2*this.ds*acceleration)):limit
    }
    for(let j=n-1;j>=(from?0:1);j--){
      this.v[j]=Math.min(this.v[j],Math.sqrt(this.v[j+1]**2+2*this.ds*1.04))
    }
    this.marks=new Float64Array(Math.floor(n/MARK)+1)
    this.minimum=this.settle()
  }

  /** Note the times once the speeds are known. Returns the whole time. */
  private settle(){
    const n=this.v.length-1
    let t=0
    for(let j=1;j<=n;j++){
      t+=this.takes(j)
      if(j%MARK===0)this.marks[j/MARK]=t
    }
    return t
  }

  /** The same section between two stops at the speeds of one driver, by the share of the way. The limits of the track hold. */
  drivenAt(route: Route,speed: (share: number)=>number): RunSection{
    const v=new Float64Array(this.v.length),n=v.length-1
    for(let j=1;j<n;j++){
      const s=this.start+j*this.ds,{limit,curvature}=route.run(s,here)
      // Nobody stands between two stops here. Signals and traffic see to that.
      v[j]=Math.min(limit/3.6*.991,bend(route,s,curvature),Math.max(.6,speed(j/n)),Math.sqrt(v[j-1]**2+2*this.ds*PULL))
    }
    for(let j=n-1;j>0;j--)v[j]=Math.min(v[j],Math.sqrt(v[j+1]**2+2*this.ds*BRAKE))
    const own=this.moved(0)
    own.v=v
    own.marks=new Float64Array(this.marks.length)
    own.minimum=own.settle()
    return own
  }

  /** Seconds from the step before to this one. */
  private takes(j: number){return 2*this.ds/(this.v[j-1]+this.v[j])}

  private reached(j: number){
    const mark=Math.floor(j/MARK)
    let t=this.marks[mark]
    for(let i=mark*MARK+1;i<=j;i++)t+=this.takes(i)
    return t
  }

  /** The same section on a route where everything is this much further along. */
  moved(shift: number): RunSection {
    return Object.assign(Object.create(RunSection.prototype) as RunSection,this,{start:this.start+shift})
  }

  /** Seconds after the start at which a run of this duration passes s. */
  timeAt(s: number,duration: number){
    const d=clamp(s-this.start,0,this.length)/this.ds,i=Math.min(Math.floor(d),this.v.length-2)
    const from=this.reached(i)
    return (from+(from+this.takes(i+1)-from)*(d-i))*duration/this.minimum
  }

  atInto<T extends {s: number; speed: number; acceleration: number}>(elapsed: number,duration: number,out: T,hint?: SectionHint): T{
    const scale=this.minimum/duration
    const t=clamp(elapsed*scale,0,this.minimum)
    const v=this.v,ds2=2*this.ds,last=v.length-2
    let i:number,from:number,to:number
    if(hint&&hint.sec===this&&t>=hint.from){
      i=hint.i;from=hint.from;to=hint.to
      if(to<=t&&i<last){
        const end=hint.markEnd-1<last?hint.markEnd-1:last
        while(i<end&&to<=t){
          from=to
          i++
          to+=ds2/(v[i]+v[i+1])
        }
        if(to<=t&&i<last){
          const mark=Math.max(0,upperBound(this.marks,t)-1)
          i=mark*MARK;from=this.marks[mark];to=from+ds2/(v[i]+v[i+1])
          while(i<last&&to<=t){
            from=to
            i++
            to+=ds2/(v[i]+v[i+1])
          }
          hint.markEnd=(mark+1)*MARK
        }
        hint.i=i;hint.from=from;hint.to=to
      }
    }else{
      const mark=Math.max(0,upperBound(this.marks,t)-1)
      i=mark*MARK;from=this.marks[mark];to=from+ds2/(v[i]+v[i+1])
      while(i<last&&to<=t){
        from=to
        i++
        to+=ds2/(v[i]+v[i+1])
      }
      if(hint){
        hint.sec=this;hint.i=i;hint.from=from;hint.to=to;hint.markEnd=(mark+1)*MARK
      }
    }
    const dt=t-from,vi=v[i]
    const a=(v[i+1]-vi)/(to-from)
    out.s=this.start+i*this.ds+dt*(vi+.5*dt*a)
    out.speed=(vi+dt*a)*scale
    out.acceleration=a*scale*scale
    return out
  }

  at(elapsed: number,duration: number){
    return this.atInto(elapsed,duration,{s:0,speed:0,acceleration:0})
  }
}

export class RunningChart {
  route: Route
  legs: RunSection[]
  minimum: number
  stages?: {approach: RunSection, exit: RunSection}[]

  /** line is the chart of the route that this one only leaves near Helsinki. */
  constructor(route: Route,line?: RunningChart){
    this.route=route
    const {common}=route
    this.legs=route.stops.slice(1).map((end,i)=>{
      const start=route.stops[i]
      if(line&&common&&start.s-common.shift>=common.from&&end.s-common.shift<=common.to)return line.legs[i].moved(common.shift)
      return new RunSection(route,start.s,end.s,1.5,start.edge,end.edge)
    })
    this.minimum=this.legs.reduce((s,l)=>s+l.minimum,0)+Math.max(0,this.legs.length-1)*12
  }

  // The GTFS feed does not include layover positions. These distances
  // from the departure berth lie on the two one-way loops (docs/service.md).
  layover(run: BoundRun,arrival: number,queue: Map<string,number[]>){
    const code=this.route.stops.at(-1)?.code
    if(!code)return arrival
    const distances=code==='H0606'?[120,165,228]:code==='H0870'?[219,274,345]:[]
    const leg=this.legs.at(-1),start=run.depart.at(-2)
    if(!leg||start===undefined||!distances.length||leg.length<distances[distances.length-1]+40)return arrival
    if(!this.stages){
      this.stages=[]
      let end=this.route.last
      for(const d of distances){
        const s=this.route.last-d
        this.stages.push({approach:new RunSection(this.route,leg.start,s),exit:new RunSection(this.route,s,end)})
        end=s
      }
    }
    const previous=queue.get(code)??[]
    const releases: number[]=[]
    const steps: LayoverStep[]=[]
    // Fill the foremost free position. When it is occupied, stop further
    // back, then advance one position as the preceding car moves off.
    let ready=start
    for(let i=0;i<this.stages.length;i++){
      const {approach,exit}=this.stages[i]
      const at=start+approach.minimum
      if(at<(previous[i]??0)+15&&i<this.stages.length-1)continue
      if(!i&&arrival<at+exit.minimum+5)return arrival
      steps.push({leg:approach,start})
      ready=at
      for(let j=i;j>=0;j--){
        const leg=this.stages[j].exit
        ready=Math.max(ready,j?(previous[j-1]??0)+10:arrival-leg.minimum)
        releases[j]=ready
        steps.push({leg,start:ready})
        ready+=leg.minimum
      }
      break
    }
    queue.set(code,releases)
    run.layover=steps
    return ready
  }

  /** Add a train's next call. An arrival that is already settled stays. */
  private call(trip: Timings,end: number,arrive: number[],depart: number[]){
    if(this.route.stops[end].edge){
      const {minimum}=this.legs[end-1],from=depart[end-1]
      if(arrive.length<=end)arrive.push(Math.max(from+minimum,Math.min(trip.arrivals[end],from+minimum*1.2)))
      depart.push(arrive[end])
      return
    }
    const last=end===this.route.serviceCount-1,dwell=last?trip.stay??38:14
    // HSL often gives the same minute for arrival and departure.
    // Leave time for boarding at Pasila and keep the published departure.
    const goal=last?trip.arrivals[end]:Math.min(trip.arrivals[end],trip.departures[end]-dwell)
    if(arrive.length<=end)arrive.push(Math.max(depart[end-1]+this.legs[end-1].minimum,goal))
    depart.push(Math.max(arrive[end]+dwell,trip.departures[end]))
  }

  /** New times for a train under way. It finishes the leg it is on, or the doors it is closing, as it began. */
  retime(run: BoundRun,trip: Timings,t: number): Pick<BoundRun,'arrive'|'depart'>{
    const i=upperBound(run.arrive,t)-1
    if(i<0)return this.bind(trip)
    if(i>=this.legs.length)return run
    const arrive=run.arrive.slice(0,i+1),depart=run.depart.slice(0,i+1)
    if(depart[i]-t<4)arrive.push(run.arrive[i+1])
    else depart[i]=Math.max(t+4,arrive[i]+(i?14:29),trip.departures[i])
    for(let end=i+1;end<=this.legs.length;end++)this.call(trip,end,arrive,depart)
    return {arrive,depart}
  }

  bind<T extends Timings>(trip: T): BoundRun<T>{
    const count=this.route.serviceCount
    checkTimes(trip,this.route.key,count)
    const start=trip.departures[0],arrive=[this.route.stops[0].edge?start:start-(trip.ready??29)],depart=[start]
    // Keep the published time at origin. Recover minutes lost to rounding where
    // possible, respecting minimum running time and an actual stop at each island.
    this.legs.forEach((leg,j)=>{
      const end=j+1
      // A non-revenue loop follows the final published stop at Nihti.
      if(end===count){
        const t=depart[j]+leg.minimum
        arrive.push(t)
        depart.push(t+38)
        return
      }
      const dwell=end===count-1?38:14
      if(this.route.vehicle==='sm5'){
        this.call(trip,end,arrive,depart)
        return
      }
      const goal=trip.arrivals[end]-(end===count-1?0:6)
      const t=Math.max(depart[j]+leg.minimum,Math.min(goal,depart[j]+leg.minimum*1.5))
      arrive.push(t)
      depart.push(Math.max(t+dwell, Math.min(t+36,trip.departures[end]+5)))
    })
    return {id:trip.trip_id,start,arrive,depart,trip}
  }

  /** Whether the timetable keeps a run standing on its last leg until the platform ahead is free. */
  waitsForPlatform(run: BoundRun,t: number){
    const steps=run.layover,i=steps?.findLastIndex(step=>step.start<=t)??-1
    return !!steps&&i>=0&&i+1<steps.length&&t>=steps[i].start+steps[i].leg.minimum
  }
  private readonly hints=new WeakMap<BoundRun,SectionHint>()

  sampleInto<T extends Sample>(run: BoundRun,t: number,out: T): T{
    if(run.through){
      const {leg,duration}=run.through,elapsed=t-run.start
      if(elapsed<duration)leg.atInto(elapsed,duration,out)
      else{out.s=leg.start+leg.length;out.speed=0;out.acceleration=0}
      out.doors=0;out.doorSide=1;out.stop=-1;out.until=0
      out.active=t>=run.arrive[0]&&t<=lastDeparture(run)
      return out
    }
    const legs=this.legs,n=legs.length,arrive=run.arrive
    let hint=this.hints.get(run)
    let i:number
    if(hint&&hint.leg<=n&&t>=arrive[hint.leg]&&(hint.leg===n||t<arrive[hint.leg+1])){
      i=hint.leg
    }else{
      i=clamp(upperBound(arrive,t)-1,0,n)
      if(!hint)this.hints.set(run,hint={leg:i,sec:undefined,i:0,from:0,to:0,markEnd:0})
      else hint.leg=i
    }
    const until=run.depart[i]-t
    const active=t>=arrive[0]&&t<=lastDeparture(run)
    const stop=this.route.stops[i]
    // At the edge of the map a train keeps the speed of the track beside it.
    if(stop.edge&&(until>=0||i===n)){
      const leg=legs[i?i-1:0]
      leg.atInto(i?leg.minimum:0,leg.minimum,out)
      out.doors=0;out.doorSide=1;out.stop=-1;out.until=0;out.active=active
      return out
    }
    if(until>=0 || i===n){
      const doors=stop.closed?0:clamp(Math.min((t-arrive[i]-.4)/1.4,(until-1.6)/1.8),0,1)
      out.s=stop.s;out.speed=0;out.acceleration=0
      out.doors=doors;out.doorSide=stop.side;out.stop=i;out.until=until;out.active=active
      return out
    }
    if(run.layover&&i===n-1){
      const steps=run.layover
      let step:LayoverStep|undefined
      for(let k=steps.length-1;k>=0;k--)if(steps[k].start<=t){step=steps[k];break}
      if(!step)throw Error('Missing layover step for '+run.id)
      const {leg,start}=step
      if(t>=start+leg.minimum){out.s=leg.start+leg.length;out.speed=0;out.acceleration=0}
      else leg.atInto(t-start,leg.minimum,out,hint)
      out.doors=0;out.doorSide=1;out.stop=-1;out.until=0;out.active=true
      return out
    }
    ;(run.driven?.[i]??legs[i]).atInto(-until,arrive[i+1]-run.depart[i],out,hint)
    out.doors=0;out.doorSide=1;out.stop=-1;out.until=0;out.active=true
    return out
  }

  sample(run: BoundRun,t: number): Sample{
    return this.sampleInto(run,t,{s:0,speed:0,acceleration:0,doors:0,doorSide:1,stop:-1,until:0,active:true})
  }
}

export class Timetable {
  routes: Routes
  week: string
  charts: Record<string,RunningChart> = {}
  runs: Record<string,Run[][]> = {}
  byId = new Map<string,Run>()
  platforms = new Map<string,Platform[]>()
  boards = new Map<string,Run[][]>()
  /** The routes of each line and direction, which can use different tracks near Helsinki. */
  readonly families = new Map<string,string[]>()
  // Linked duties can extend a terminal stay after the base table is
  // constructed. Index on first use, keeping the original tie order.
  private activeWindows = new WeakMap<Run[],{start:number,runs:Run[]}>()
  private readonly routeKeys: string[]
  private flatWindow?: {start:number; entries:readonly {key:string; chart:RunningChart; run:Run; offset:number}[]}

  private candidates(day:Run[],time:number){
    const start=Math.floor(time/60)*60
    let window=this.activeWindows.get(day)
    if(!window||window.start!==start){
      window={start,runs:day.filter(r=>r.arrive[0]<start+60&&lastDeparture(r)>=start)}
      this.activeWindows.set(day,window)
    }
    return window.runs
  }

  protected activeEntries(time: number){
    const start=Math.floor(time/60)*60
    if(this.flatWindow?.start===start)return this.flatWindow.entries
    const current=Math.floor(start/DAY)
    const entries:{key:string; chart:RunningChart; run:Run; offset:number}[]=[]
    for(const key of this.routeKeys){
      const chart=this.charts[key],week=this.runs[key]
      for(let d=current-1;d<=current+1;d++){
        const offset=d*DAY,lo=start-offset
        if(lo+60<= -60||lo>DAY+21600)continue
        const list=this.candidates(week[mod(d,7)],lo)
        for(let i=0;i<list.length;i++)entries.push({key,chart,run:list[i],offset})
      }
    }
    this.flatWindow={start,entries}
    return entries
  }

  constructor(routes: Routes,data: unknown){
    const source=scheduleFrom(data,routes)
    this.routes=routes
    this.routeKeys=Object.keys(routes)
    this.week=source.week
    const week=Date.parse(this.week+'T00:00:00Z')
    for(const [key,route] of Object.entries(routes)){
      const line=lineKey(routes,key),family=this.families.get(line)
      if(family)family.push(key)
      else this.families.set(line,[key])
      const chart=this.charts[key]=new RunningChart(route,route.of?this.charts[route.of]:undefined)
      const count=route.serviceCount
      if(!route.passing)route.stops.slice(0,count-1).forEach((stop,index)=>{
        if(!stop.code)return
        for(const code of new Set([stop.code,berth(route,stop)])){
          const entries=this.platforms.get(code)??[]
          if(!entries.some(e=>e.key===line&&e.index===index))entries.push({key:line,index})
          this.platforms.set(code,entries)
        }
      })
      this.runs[key]=Array.from({length:7},()=>[])
      for(const row of source.routes[key]){
        const day=Math.round((Date.parse(row.date+'T00:00:00Z')-week)/86400000)
        if(day<0||day>6)continue
        const plan=Object.assign(chart.bind(row),{key,day,uid:row.date+'/'+key+'/'+row.trip_id})
        if(this.byId.has(plan.uid))throw Error('Duplicate service '+plan.uid)
        this.runs[key][day].push(plan)
        this.byId.set(plan.uid,plan)
      }
      for(const day of this.runs[key])day.sort((a,b)=>a.start-b.start||a.uid.localeCompare(b.uid))
    }
  }

  /** Call this after changing the times of a run. */
  changed(run: Run){
    this.activeWindows.delete(this.runs[run.key][run.day])
    this.flatWindow=undefined
    const line=lineKey(this.routes,run.key)+'/'
    for(const id of this.boards.keys())if(id.startsWith(line))this.boards.delete(id)
  }

  at(time: number): ActiveRun[]{
    const all: ActiveRun[]=[]
    const entries=this.activeEntries(time)
    for(let i=0;i<entries.length;i++){
      const {key,chart,run,offset}=entries[i]
      const t=time-offset
      if(t < -60 || t>DAY+21600 || run.absent || t<run.arrive[0] || t>lastDeparture(run))continue
      all.push(chart.sampleInto(run,t,{s:0,speed:0,acceleration:0,doors:0,doorSide:1,stop:-1,until:0,active:true,key,run,offset,uid:run.uid}))
    }
    return all
  }

  // Index the actual departures only after duty pairing and berth holds.
  // Sort at each stop independently, including services dated yesterday.
  // Every route of the line counts, or only those that call at the stop or platform code.
  next(key: string,index: number,time: number,count=3,code=''): Departure[]{
    const route=this.routes[key],line=lineKey(this.routes,key),id=line+'/'+index+'/'+code
    if(!route||index<0||index>=(route.serviceCount)-1||count<=0)return []
    let days=this.boards.get(id)
    if(!days){
      const keys=(this.families.get(line)??[]).filter(k=>{
        const r=this.routes[k],stop=r.stops[index]
        return !code||stop.code===code||berth(r,stop)===code
      })
      days=Array.from({length:7},(_,day)=>keys.flatMap(k=>this.runs[k][day]).sort((a,b)=>
        a.depart[index]-b.depart[index]||a.uid.localeCompare(b.uid)))
      this.boards.set(id,days)
    }
    const out: Departure[]=[],current=Math.floor(time/DAY)
    for(let d=current-1;d<=current+7;d++){
      const offset=d*DAY
      if(out.length>=count&&offset>out[count-1].departure)break
      let added=0
      for(const run of days[mod(d,7)]){
        const departure=run.depart[index]+offset
        if(run.absent||departure<time-1||run.part&&(index<run.part[0]||index>=run.part[1]))continue
        out.push({key:run.key,index,line:route.line,destination:route.destination,departure,
          scheduled:run.trip.departures[index]+offset,run,offset,minutes:Math.max(0,Math.ceil((departure-time)/60))})
        if(++added>=count)break
      }
      out.sort((a,b)=>a.departure-b.departure||a.run.uid.localeCompare(b.run.uid))
    }
    return out.slice(0,count)
  }

  nextAt(code: string,time: number,count=3,preferredKey?: string){
    return (this.platforms.get(code)??[]).flatMap(({key,index})=>this.next(key,index,time,count,code))
      .sort((a,b)=>a.departure-b.departure||Number(b.key===preferredKey)-Number(a.key===preferredKey)||
        a.run.uid.localeCompare(b.run.uid)||a.index-b.index).slice(0,count)
  }

  ride(key: string,index: number,time: number){
    const upcoming=this.next(key,index,time,1)[0]
    if(!upcoming)throw Error('No matching tram run')
    const {run,offset}=upcoming
    return {key:run.key,uid:run.uid,run,offset,time:boardingTime(upcoming)}
  }
}
