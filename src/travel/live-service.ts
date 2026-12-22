import type {Route} from '../core/route.js'
import type {DutyRun} from './duties.js'
import type {Run,Timetable,Timings} from './service.js'
import {AFTER,BEFORE,clockAt,type LiveTrip} from './live-trains.js'
import {DWELL,TURN,hold} from './trains.js'

const DAY=86400
// Within this distance of the player a train never moves, appears or disappears at once.
const SEEN=1500
// Look again this often, for trains that had to wait until they were out of sight.
const EVERY=5
// Trains that will be this late may be missing from the end of an answer.
const LATE=1200
// A train whose last run is cancelled comes to its platform this long before it leaves.
const READY=180
const mod=(n:number,m:number)=>((n%m)+m)%m

interface Scene {
  /** Whether somebody could see this place. */
  seen:(x:number,z:number,reach:number)=>boolean
  /** The player's own trains, which keep their timetable. */
  own:(uid:string)=>boolean
  /** The time that a delayed train has reached in its own run. */
  local:(uid:string)=>number|undefined
}
/** What a run should do. Without a trip it keeps to the stored timetable. */
interface Plan {offset:number,trip?:LiveTrip,cancelled?:boolean}

/** Lets the trains nobody drives run as the real ones do today. */
export class LiveService{
  private readonly stored=new Map<Run,Pick<Run,'arrive'|'depart'>>()
  private readonly extra=new Map<Run,number>()
  /** Each line with all the routes that it can take between the tracks at Helsinki. */
  private readonly lines=new Map<string,{routes:Route[],stations:string[],through:number}>()
  /** The run that each train makes after, and before, another one. */
  private readonly after=new Map<Run,DutyRun>()
  private readonly before=new Map<Run,DutyRun>()
  private last=NaN
  private due=-Infinity
  private seenTrips?:readonly LiveTrip[]|null
  constructor(private readonly table:Timetable,codes:Partial<Record<string,string>>,station:string){
    for(const [key,route] of Object.entries(table.routes)){
      const stations=route.stops.map(s=>s.name?codes[s.name]??'':''),through=stations.indexOf(station)
      if(route.vehicle!=='sm5'||!route.line||through<0||route.serviceCount!==stations.length)continue
      const line=this.lines.get(route.line)
      if(!line)this.lines.set(route.line,{routes:[route],stations,through})
      else if(route.of===line.routes[0].key)line.routes.push(route)
      for(const run of table.runs[key].flat())this.link(run)
    }
  }
  private link(run:DutyRun){
    if(run.next){
      this.after.set(run,run.next)
      this.before.set(run.next,run)
    }
    const before=run.previousId===undefined?undefined:this.table.byId.get(run.previousId)
    if(before){
      this.after.set(before,run)
      this.before.set(run,before)
    }
  }
  /** Whether a place is close enough to these tracks for its trains to matter. */
  near(x:number,z:number,reach=2000){
    for(const {routes:[route]} of this.lines.values())for(let s=route.first;s<route.last;s+=500){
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
    const plans=new Map<Run,Plan>()
    if(trips)for(const [line,{routes,stations,through}] of this.lines){
      const known=trips.filter(t=>t.line===line&&t.stations.length===stations.length&&t.stations.every((s,i)=>s===stations[i]))
      // An answer without a single train we know is no reason to stop them all.
      if(!known.length)continue
      const real=known.map(trip=>({trip,start:clockAt(trip.scheduled.departures[0],clock)}))
      const today=Math.floor(clock/DAY)
      for(const day of [today-1,today,today+1])for(const run of routes.flatMap(r=>this.table.runs[r.key][mod(day,7)])){
        const offset=day*DAY,passes=run.trip.departures[through]+offset-clock
        const found=real.findIndex(p=>Math.abs(p.start-run.trip.departures[0]-offset)<=120)
        if(found<0&&(this.extra.has(run)||passes<-BEFORE+300||passes>AFTER-LATE))continue
        const [match]=found<0?[]:real.splice(found,1)
        plans.set(run,{offset,trip:match?.trip,cancelled:!match||match.trip.cancelled})
      }
      for(const {trip,start} of real)if(!trip.cancelled){
        const run=this.add(routes,trip,start,clock)
        plans.set(run,{offset:start-mod(start,DAY),trip})
      }
    }
    // Trains that are no longer in the answer have ended, or the game has left the present.
    for(const run of [...this.stored.keys(),...this.extra.keys()]){
      if(plans.has(run))continue
      const offset=(Math.round((clock-run.trip.departures[0]-run.day*DAY)/(7*DAY))*7+run.day)*DAY
      if(trips&&clock-offset<=run.depart[run.depart.length-1]+600&&!run.absent)continue
      plans.set(run,{offset,cancelled:this.extra.has(run)})
    }
    // A train's delay passes on to its next run, so the earlier runs come first.
    const start=(run:Run,{offset}:Plan)=>offset+run.trip.departures[0]
    for(const [first,plan] of [...plans].sort((a,b)=>start(...a)-start(...b)))
      for(let run:Run|undefined=first;run;){
        if(this.set(run,run===first?plan:{offset:plan.offset},jumped,scene))this.stored.delete(run)
        const next=this.after.get(run)
        run=next&&!plans.has(next)?next:undefined
      }
  }
  private times({arrivals,departures}:Timings,clock:number,offset:number):Timings{
    const local=(t:number)=>clockAt(t,clock)-offset
    return {arrivals:arrivals.map(local),departures:departures.map(local)}
  }
  private add(routes:readonly Route[],trip:LiveTrip,start:number,clock:number){
    const day=Math.floor(start/DAY),offset=day*DAY,id='live-'+trip.number
    // Take the tracks of the real train where the city has them.
    const fits=({stops}:Route)=>+(stops[0].platform===trip.tracks[0])+ +(stops[stops.length-1].platform===trip.tracks[1])
    const {key}=routes.reduce((a,b)=>fits(b)>fits(a)?b:a)
    const run:Run={...this.table.charts[key].bind({...this.times(trip.scheduled,clock,offset),trip_id:id,date:''}),
      key,day:mod(day,7),uid:id+'/'+key+'/'+start,absent:true}
    this.table.runs[key][run.day].push(run)
    this.table.byId.set(run.uid,run)
    this.extra.set(run,offset)
    return run
  }
  /** Whether a train comes all the way to its last stop, to go on from there. */
  private arrives(run:Run){
    return !run.absent&&(!run.part||run.part[1]===run.arrive.length-1)
  }
  /** Join a run to the one before it, or let it start as a train of its own. */
  private join(run:DutyRun,before:DutyRun,joined:boolean){
    const end=before.arrive.length-1,leaves=joined?run.depart[0]:before.arrive[end]+(before.trip.stay??38)
    if(before.depart[end]!==leaves){
      before.depart=[...before.depart.slice(0,end),leaves]
      this.table.changed(before)
    }
    if(joined===(run.previousId!==undefined))return
    before.next=joined?run:undefined
    run.previousId=joined?before.uid:undefined
    const vehicle=joined?before.vehicle:run.uid
    for(let r:DutyRun|undefined=run;r;r=r.next)r.vehicle=vehicle
  }
  /** Give a run new times, or none when it does not run. What the player can see changes only at its next stop.
   *  Returns whether the run is back on its stored times. */
  private set(run:DutyRun,{offset,trip,cancelled}:Plan,jumped:boolean,scene:Scene){
    const {table}=this,chart=table.charts[run.key],uid=run.vehicle??run.uid,before=this.before.get(run)
    if(scene.own(uid))return false
    const held=scene.local(uid),local=held??this.last-offset
    const visible=(r:Run)=>{
      if(jumped||r.absent)return false
      const now=chart.sample(r,local)
      if(!now.active)return false
      const p=run.key in table.routes&&table.routes[run.key].pose(now.s)
      return !!p&&scene.seen(p.x,p.z,SEEN)
    }
    // A train that is still on its way here as another run has not begun this one.
    const begun=!before||run.previousId===undefined||local>=run.arrive[0]
    const keep=!run.absent&&!jumped&&begun&&(held!==undefined||visible(run))
    const save=()=>{
      if(!this.stored.has(run)&&!this.extra.has(run))this.stored.set(run,{arrive:run.arrive,depart:run.depart})
    }
    const away=()=>{
      if(run.absent||keep)return false
      save()
      run.absent=true
      delete run.part
      if(before)this.join(run,before,false)
      table.changed(run)
      return false
    }
    if(cancelled)return away()
    const part=trip?.part
    const joined=!!before&&(keep?run.previousId!==undefined:!part?.[0]&&this.arrives(before))
    const old=this.stored.get(run)??{arrive:run.arrive,depart:run.depart},times:Timings=trip?{...this.times(trip.expected,this.last,offset),
      ready:run.trip.ready,stay:run.trip.stay}:run.trip
    const next={...run,...keep?chart.retime(run,times,local):trip?chart.bind(times):{arrive:old.arrive,depart:old.depart},absent:false,part}
    if(before&&(joined||!keep)){
      // Work on copies, because the stored times have to come back exactly.
      next.arrive=[...next.arrive]
      next.depart=[...next.depart]
      const arrival=joined&&!keep?before.arrive[before.arrive.length-1]:next.arrive[0]
      next.arrive[0]=joined?arrival:next.depart[0]-(run.trip.ready??READY)
      if(joined)hold(chart,next,arrival+(before.trip.through?DWELL:TURN)-next.depart[0])
    }
    const after=this.after.get(run),end=next.arrive.length-1
    if(after)next.depart[end]=after.previousId===run.uid?Math.max(after.depart[0],next.arrive[end]):next.arrive[end]+(run.trip.stay??38)
    // It comes to the first station of its part from out of sight, and goes on from the last one until it is out of sight.
    if(part&&(part[0]&&local<next.depart[part[0]-1]||local>next.depart[part[1]]))return away()
    // Coming back into service, or into sight, has to wait too.
    if(!keep&&visible(next)&&local>next.arrive[0]+2)return false
    const same=(a:readonly number[],b:readonly number[])=>a.every((t,i)=>t===b[i])
    if(run.absent||run.part?.join()!==part?.join()||!same(next.arrive,run.arrive)||!same(next.depart,run.depart)){
      save()
      Object.assign(run,{arrive:next.arrive,depart:next.depart,absent:false})
      if(part)run.part=part
      else delete run.part
      table.changed(run)
    }
    if(before&&(joined||!keep))this.join(run,before,joined)
    // How long it stands at the end is up to its next run.
    const back=!this.extra.has(run)&&same(run.arrive,old.arrive)&&same(run.depart.slice(0,after?-1:undefined),old.depart)
    if(back)delete run.live
    else run.live=true
    return !keep&&!trip&&back
  }
}
