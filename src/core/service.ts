import {berth,clamp,mod,type Route,type Routes,type Stop} from './route.js'
import {list,numbers,record} from './rc.js'

// A chart can also bind bare timings in a simulation without a GTFS identity.
export interface Timings {
  trip_id?: string
  arrivals: number[]
  departures: number[]
}
export interface Trip extends Timings {
  date: string
  trip_id: string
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
}
export interface Run extends BoundRun<Trip> {
  key: string
  day: number
  uid: string
  /** The real train does not run today. */
  absent?: boolean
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
export interface ActiveRun extends Sample {
  key: string
  run: Run
  offset: number
  uid: string
}

function lastDeparture(run: BoundRun) {
  const time = run.depart.at(-1)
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
    checkTimes(row,key,count)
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

/** The speed that a bend allows, in m/s. Railway curves are long and canted, and a kink between two
 *  surveyed points is not one of them, so trains are held only by the way the line turns over 100 m. */
function bend(route: Route,s: number,curvature: number){
  if(route.vehicle!=='sm5')return Math.sqrt(1.02/Math.max(.0005,Math.abs(curvature)))
  const a=Math.max(0,s-50),b=Math.min(route.length,s+50),turn=route.pose(b).bearing-route.pose(a).bearing
  return Math.sqrt(1.3/Math.max(.0005,Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))/(b-a)))
}

export class RunSection {
  start: number
  length: number
  ds: number
  v: Float64Array
  t: Float64Array
  minimum: number

  constructor(route: Route,start: number,end: number,step=1.5){
    this.start=start
    this.length=end-start
    if(!(this.length>0))throw Error('Non-increasing stop distances on '+route.key)
    const n=Math.max(2,Math.ceil(this.length/step))
    this.ds=this.length/n
    this.v=new Float64Array(n+1)
    this.t=new Float64Array(n+1)
    for(let j=1;j<n;j++){
      const pose=route.pose(this.start+j*this.ds)
      const limit=Math.min(pose.limit/3.6*.991,bend(route,start+j*this.ds,pose.curvature))
      const acceleration=clamp(1.11-pose.grade*7,.7,1.2)
      this.v[j]=Math.min(limit, Math.sqrt(this.v[j-1]**2+2*this.ds*acceleration))
    }
    for(let j=n-1;j>0;j--){
      this.v[j]=Math.min(this.v[j],Math.sqrt(this.v[j+1]**2+2*this.ds*1.04))
    }
    for(let j=1;j<=n;j++)this.t[j]=this.t[j-1]+2*this.ds/(this.v[j-1]+this.v[j])
    this.minimum=this.t[n]
  }

  /** Seconds after the start at which a run of this duration passes s. */
  timeAt(s: number,duration: number){
    const d=clamp(s-this.start,0,this.length)/this.ds,i=Math.min(Math.floor(d),this.t.length-2)
    return (this.t[i]+(this.t[i+1]-this.t[i])*(d-i))*duration/this.minimum
  }

  at(elapsed: number,duration: number){
    const scale=this.minimum/duration
    const t=clamp(elapsed*scale,0,this.minimum)
    const i=clamp(upperBound(this.t,t)-1,0,this.t.length-2)
    const dt=t-this.t[i],v=this.v[i]
    const a=(this.v[i+1]-v)/(this.t[i+1]-this.t[i])
    return {s:this.start+i*this.ds+dt*(v+.5*dt*a),speed:(v+dt*a)*scale,acceleration:a*scale*scale}
  }
}

// Use one field order for moving, dwelling and laying-over cars. These
// objects are read repeatedly while comparing every scheduled approach.
function moving({s,speed,acceleration}:Pick<Sample,'s'|'speed'|'acceleration'>):Sample{
  return {s,speed,acceleration,doors:0,doorSide:1,stop:-1,until:0,active:true}
}

export class RunningChart {
  route: Route
  legs: RunSection[]
  minimum: number
  stages?: {approach: RunSection, exit: RunSection}[]

  constructor(route: Route){
    this.route=route
    this.legs=route.stops.slice(1).map((_,i)=>new RunSection(route,route.stops[i].s,route.stops[i+1].s))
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
    const last=end===this.route.serviceCount-1,dwell=last?38:14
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
    const start=trip.departures[0],arrive=[start-29],depart=[start]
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

  sample(run: BoundRun,t: number): Sample{
    if(run.through){
      const {leg,duration}=run.through,elapsed=t-run.start
      const end=t>=run.arrive[0]&&t<=lastDeparture(run)
      return {...moving(elapsed<duration?leg.at(elapsed,duration):{s:leg.start+leg.length,speed:0,acceleration:0}),active:end}
    }
    const i=clamp(upperBound(run.arrive,t)-1,0,this.legs.length)
    const until=run.depart[i]-t
    if(until>=0 || i===this.legs.length){
      const doors=clamp(Math.min((t-run.arrive[i]-.4)/1.4,(until-1.6)/1.8),0,1)
      return {s:this.route.stops[i].s,speed:0,acceleration:0,doors,doorSide:this.route.stops[i].side,stop:i,until,active:t>=run.arrive[0]&&t<=lastDeparture(run)}
    }
    if(run.layover&&i===this.legs.length-1){
      const step=run.layover.findLast(step=>step.start<=t)
      if(!step)throw Error('Missing layover step for '+run.id)
      const {leg,start}=step
      if(t>=start+leg.minimum)return moving({s:leg.start+leg.length,speed:0,acceleration:0})
      return moving(leg.at(t-start,leg.minimum))
    }
    return moving(this.legs[i].at(-until,run.arrive[i+1]-run.depart[i]))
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
  // Linked duties can extend a terminal stay after the base table is
  // constructed. Index on first use, keeping the original tie order.
  private activeWindows = new WeakMap<Run[],{start:number,runs:Run[]}>()

  private candidates(day:Run[],time:number){
    const start=Math.floor(time/300)*300
    let window=this.activeWindows.get(day)
    if(!window||window.start!==start){
      window={start,runs:day.filter(r=>r.arrive[0]<start+300&&lastDeparture(r)>=start)}
      this.activeWindows.set(day,window)
    }
    return window.runs
  }

  constructor(routes: Routes,data: unknown){
    const source=scheduleFrom(data,routes)
    this.routes=routes
    this.week=source.week
    const week=Date.parse(this.week+'T00:00:00Z')
    for(const [key,route] of Object.entries(routes)){
      const chart=this.charts[key]=new RunningChart(route)
      const count=route.serviceCount
      route.stops.slice(0,count-1).forEach((stop,index)=>{
        if(!stop.code)return
        for(const code of new Set([stop.code,berth(route,stop)])){
          const entries=this.platforms.get(code)??[]
          entries.push({key,index})
          this.platforms.set(code,entries)
        }
      })
      this.runs[key]=Array.from({length:7},()=>[])
      for(const row of source.routes[key]){
        const day=Math.round((Date.parse(row.date+'T00:00:00Z')-week)/86400000)
        if(day<0||day>6)continue
        const plan={...chart.bind(row),key,day,uid:row.date+'/'+key+'/'+row.trip_id}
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
    this.routes[run.key].stops.forEach((_,index)=>this.boards.delete(run.key+'/'+index))
  }

  at(time: number): ActiveRun[]{
    const current=Math.floor(time/DAY),all: ActiveRun[]=[]
    for(const key of Object.keys(this.routes)){
      for(const d of [current-1,current,current+1]){
        const offset=d*DAY,t=time-offset
        if(t < -60 || t>DAY+21600)continue
        for(const run of this.candidates(this.runs[key][mod(d,7)],t)){
          if(run.absent||t<run.arrive[0]||t>lastDeparture(run))continue
          const {s,speed,acceleration,doors,doorSide,stop,until,active}=this.charts[key].sample(run,t)
          all.push({s,speed,acceleration,doors,doorSide,stop,until,active,key,run,offset,uid:run.uid})
        }
      }
    }
    return all
  }

  // Index the actual departures only after duty pairing and berth holds.
  // Sort at each stop independently, including services dated yesterday.
  next(key: string,index: number,time: number,count=3): Departure[]{
    const route=this.routes[key],id=key+'/'+index
    if(!route||index<0||index>=(route.serviceCount)-1||count<=0)return []
    let days=this.boards.get(id)
    if(!days){
      days=this.runs[key].map(day=>day.slice().sort((a,b)=>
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
        if(run.absent||departure<time-1)continue
        out.push({key,index,line:route.line,destination:route.destination,departure,
          scheduled:run.trip.departures[index]+offset,run,offset,minutes:Math.max(0,Math.ceil((departure-time)/60))})
        if(++added>=count)break
      }
      out.sort((a,b)=>a.departure-b.departure||a.run.uid.localeCompare(b.run.uid))
    }
    return out.slice(0,count)
  }

  nextAt(code: string,time: number,count=3,preferredKey?: string){
    return (this.platforms.get(code)??[]).flatMap(({key,index})=>this.next(key,index,time,count))
      .sort((a,b)=>a.departure-b.departure||Number(b.key===preferredKey)-Number(a.key===preferredKey)||
        a.run.uid.localeCompare(b.run.uid)||a.index-b.index).slice(0,count)
  }

  ride(key: string,index: number,time: number){
    const upcoming=this.next(key,index,time,1)[0]
    if(!upcoming)throw Error('No matching tram run')
    const {run,offset}=upcoming
    const dwell=run.depart[index]-run.arrive[index]
    return {key,uid:run.uid,run,offset,time:upcoming.departure-Math.min(11,dwell*.72)}
  }
}
