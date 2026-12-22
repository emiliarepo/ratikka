import type {Route} from '../core/route.js'
import type {Run,Timetable,Timings} from './service.js'
import {AFTER,BEFORE,clockAt,type LiveTrip} from './live-trains.js'

const DAY=86400
// Within this distance of the player a train never moves, appears or disappears at once.
const SEEN=1500
// Look again this often, for trains that had to wait until they were out of sight.
const EVERY=5
// Trains that will be this late may be missing from the end of an answer.
const LATE=1200
const mod=(n:number,m:number)=>((n%m)+m)%m

interface Scene {
  /** Whether somebody could see this place. */
  seen:(x:number,z:number,reach:number)=>boolean
  /** The player's own trains, which keep their timetable. */
  own:(uid:string)=>boolean
  /** The time that a delayed train has reached in its own run. */
  local:(uid:string)=>number|undefined
}

/** Lets the trains nobody drives run as the real ones do today. */
export class LiveService{
  private readonly stored=new Map<Run,Pick<Run,'arrive'|'depart'>>()
  private readonly extra=new Map<Run,number>()
  private readonly lines=new Map<string,{key:string,route:Route,stations:string[],through:number}>()
  private last=NaN
  private due=-Infinity
  private seenTrips?:readonly LiveTrip[]|null
  constructor(private readonly table:Timetable,codes:Partial<Record<string,string>>,station:string){
    for(const [key,route] of Object.entries(table.routes)){
      const stations=route.stops.map(s=>s.name?codes[s.name]??'':''),through=stations.indexOf(station)
      // A delay doesn't yet pass on to the next run of the same train, or to another track at Helsinki.
      const linked=Object.values(table.routes).some(r=>r.of===key)||table.runs[key].some(day=>day.some(run=>run.trip.next!==undefined))
      if(route.vehicle==='sm5'&&route.line&&!linked&&through>=0&&route.serviceCount===stations.length)
        this.lines.set(route.line,{key,route,stations,through})
    }
  }
  /** Whether a place is close enough to these tracks for its trains to matter. */
  near(x:number,z:number,reach=2000){
    for(const {route} of this.lines.values())for(let s=route.first;s<route.last;s+=500){
      const p=route.pose(s)
      if(Math.hypot(p.x-x,p.z-z)<reach)return true
    }
    return false
  }
  /** Undefined trips leave everything as it is. Null returns to the stored timetable. */
  update(clock:number,trips:readonly LiveTrip[]|null|undefined,scene:Scene){
    const jumped=!(clock>=this.last&&clock-this.last<=60)
    this.last=clock
    if(trips===undefined||!jumped&&trips===this.seenTrips&&clock<this.due)return
    this.seenTrips=trips
    this.due=clock+EVERY
    const settled=new Set<Run>()
    if(trips)for(const [line,{key,stations,through}] of this.lines){
      const known=trips.filter(t=>t.line===line&&t.stations.length===stations.length&&t.stations.every((s,i)=>s===stations[i]))
      // An answer without a single train we know is no reason to stop them all.
      if(!known.length)continue
      const plans=known.map(t=>({trip:t,start:clockAt(t.scheduled.departures[0],clock)}))
      const today=Math.floor(clock/DAY)
      for(const day of [today-1,today,today+1])for(const run of this.table.runs[key][mod(day,7)].slice()){
        const offset=day*DAY,passes=run.trip.departures[through]+offset-clock
        const plan=plans.findIndex(p=>Math.abs(p.start-run.trip.departures[0]-offset)<=120)
        if(plan<0&&(this.extra.has(run)||passes<-BEFORE+300||passes>AFTER-LATE))continue
        const [match]=plan<0?[]:plans.splice(plan,1)
        settled.add(run)
        this.set(run,offset,!match||match.trip.cancelled?null:this.times(match.trip.expected,clock,offset),jumped,scene)
      }
      for(const {trip,start} of plans)if(!trip.cancelled)settled.add(this.add(key,trip,start,clock,scene,jumped))
    }
    // Trains that are no longer in the answer have ended, or the game has left the present.
    for(const run of [...this.stored.keys(),...this.extra.keys()]){
      if(settled.has(run))continue
      const offset=(Math.round((clock-run.trip.departures[0]-run.day*DAY)/(7*DAY))*7+run.day)*DAY
      if(trips&&clock-offset<=run.depart[run.depart.length-1]+600&&!run.absent)continue
      if(this.extra.has(run))this.set(run,offset,null,jumped,scene)
      else if(this.set(run,offset,run.trip,jumped,scene))this.stored.delete(run)
    }
  }
  private times({arrivals,departures}:Timings,clock:number,offset:number):Timings{
    const local=(t:number)=>clockAt(t,clock)-offset
    return {arrivals:arrivals.map(local),departures:departures.map(local)}
  }
  private add(key:string,trip:LiveTrip,start:number,clock:number,scene:Scene,jumped:boolean){
    const day=Math.floor(start/DAY),offset=day*DAY,id='live-'+trip.number
    const scheduled=this.times(trip.scheduled,clock,offset)
    const run:Run={...this.table.charts[key].bind({...scheduled,trip_id:id,date:''}),key,day:mod(day,7),uid:id+'/'+key+'/'+start,absent:true}
    this.table.runs[key][run.day].push(run)
    this.table.byId.set(run.uid,run)
    this.extra.set(run,offset)
    this.set(run,offset,this.times(trip.expected,clock,offset),jumped,scene)
    return run
  }
  /** Give a run new times, or none when it does not run. What the player can see changes only at its next stop.
   *  Returns whether the run is back on its stored times. */
  private set(run:Run,offset:number,times:Timings|null,jumped:boolean,scene:Scene){
    const {table}=this,chart=table.charts[run.key],uid=(run as {vehicle?:string}).vehicle??run.uid
    if(scene.own(uid))return false
    const held=scene.local(uid),local=held??this.last-offset
    const visible=(r:Run)=>{
      if(jumped||r.absent)return false
      const now=chart.sample(r,local)
      if(!now.active)return false
      const p=run.key in table.routes&&table.routes[run.key].pose(now.s)
      return !!p&&scene.seen(p.x,p.z,SEEN)
    }
    if(!times){
      if(run.absent||held!==undefined||visible(run))return false
      if(!this.extra.has(run)&&!this.stored.has(run))this.stored.set(run,{arrive:run.arrive,depart:run.depart})
      run.absent=true
      table.changed(run)
      return false
    }
    const keep=!run.absent&&!jumped&&(held!==undefined||visible(run))
    const {arrive,depart}=keep?chart.retime(run,times,local):times===run.trip&&this.stored.get(run)||chart.bind(times)
    const next={...run,arrive,depart,absent:false}
    // Coming back into service, or into sight, has to wait too.
    if(!keep&&visible(next)&&local>next.arrive[0]+2)return false
    if(!run.absent&&arrive.every((t,i)=>t===run.arrive[i])&&depart.every((t,i)=>t===run.depart[i]))return !keep
    if(!this.stored.has(run)&&!this.extra.has(run))this.stored.set(run,{arrive:run.arrive,depart:run.depart})
    Object.assign(run,{arrive,depart,absent:false})
    table.changed(run)
    return !keep
  }
}
