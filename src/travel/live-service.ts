import type {Route} from '../core/route.js'
import type {DutyRun} from './duties.js'
import type {Run,Timetable,Timings,Trip} from './service.js'
import {clockAt,type Carriages,type Hub,type LiveTrip} from './live-trains.js'
import {towns} from './live-stations.js'
import {DWELL,TURN,hold} from './trains.js'

const DAY=86400
// Within this distance of the player a train never moves, appears or disappears at once.
const SEEN=1500
// Look again this often, for trains that had to wait until they were out of sight.
const EVERY=5
// Trains that are this late may be missing from either end of an answer.
const LATE=1200
// A train that is less than this late keeps its stored times, which hold trains apart at Helsinki.
const PROMPT=60
// A train whose last run is cancelled comes to its platform this long before it leaves.
const READY=180
// Track 13 at Helsinki has less room than the others, which take 355 m.
const room=(platform?:string)=>platform==='13'?310:355
const mod=(n:number,m:number)=>((n%m)+m)%m

interface Scene {
  /** Whether somebody could see this place. */
  seen:(x:number,z:number,reach:number)=>boolean
  /** The player's own trains, which keep their timetable. */
  own:(uid:string)=>boolean
  /** The time that a delayed train has reached in its own run. */
  local:(uid:string)=>number|undefined
  /** What a long-distance train is made of today, by its number. */
  carriages?:ReadonlyMap<number,Carriages>
}
/** A real trip beside the stops of a route: the place of each stop in the trip, or -1. */
interface Match {trip:LiveTrip,at:readonly number[]}
/** What a run should do. Without a trip it keeps to the stored timetable. */
interface Plan {offset:number,match?:Match,cancelled?:boolean}
/** A line in one direction, with all the routes that it can take between the tracks at Helsinki. */
interface Family {
  /** Empty for long-distance trains. */
  line:string
  routes:Route[]
  /** Station codes of the stops, empty where the map ends. */
  codes:string[]
}

/** Find the stops of a route in a real trip. A stop that the trip leaves out gets -1. */
function align(codes:readonly string[],{stations}:LiveTrip){
  let from=0
  const at=codes.map(code=>{
    const i=code?stations.indexOf(code,from):-1
    if(i>=0)from=i+1
    return i
  })
  const named=codes.filter(Boolean),missing=codes.some((code,i)=>code&&at[i]<0)
  // Where a line passes a station twice, a gap could take the wrong visit.
  return !from||missing&&new Set(named).size<named.length?null:at
}
/** The part of the way that still runs, as stops of the route. Null when nothing is left. */
function partOf({trip:{part},at}:Match){
  if(!part)return
  const known=at.filter(i=>i>=0),on=known.filter(i=>i>=part[0]&&i<=part[1])
  if(!on.length)return null
  // Beyond the stops that both know, a train goes on when the trip does.
  const from=part[0]<known[0]?0:at.indexOf(on[0])
  const to=part[1]>known[known.length-1]?at.length-1:at.indexOf(on[on.length-1])
  return from>=to?null:from===0&&to===at.length-1?undefined:[from,to] as const
}
const turned=(cars:string)=>cars.split(' ').reverse().join(' ')
const numberOf=(run:Run)=>Number(run.trip.trip_id.replace(/^live-/,''))

/** Lets the trains nobody drives run as the real ones do today. */
export class LiveService{
  private readonly stored=new Map<Run,Pick<Run,'arrive'|'depart'|'trip'>>()
  private readonly extra=new Map<Run,number>()
  private readonly families:Family[]=[]
  private readonly familyOf=new Map<string,Family>()
  /** Points along the tracks, and whether they belong to a line past the airport. */
  private places?:{x:number,z:number,ring:boolean}[]
  /** The run that each train makes after, and before, another one. */
  private readonly after=new Map<Run,DutyRun>()
  private readonly before=new Map<Run,DutyRun>()
  private last=NaN
  private due=-Infinity
  private base=0
  private seenTrips?:readonly LiveTrip[]|null
  /** What every run should do since the last news, the earlier runs first, and those that could not do all of it yet. */
  private plans=new Map<Run,Plan>()
  private readonly waiting=new Set<Run>()
  /** The runs that already had news of their trip. */
  private readonly placed=new Set<Run>()
  constructor(private readonly table:Timetable,codes:Partial<Record<string,string>>){
    for(const [key,route] of Object.entries(table.routes)){
      if(route.vehicle!=='sm5'||!route.line||route.serviceCount!==route.stops.length)continue
      const known=route.of===undefined?undefined:this.familyOf.get(route.of)
      const family=known??{line:route.far?'':route.line,routes:[],
        codes:route.stops.map(s=>s.name&&!s.edge?codes[s.name]??'':'')}
      if(!known)this.families.push(family)
      family.routes.push(route)
      this.familyOf.set(key,family)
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
  /** Whether the timetable has long-distance trains. */
  get far(){
    return this.families.some(f=>!f.line)
  }
  /** The station that knows the trains near a place, or nothing when no train there matters.
   *  Every train passes Pasila. The airport has a shorter answer, for the tracks that only its trains use. */
  hub(x:number,z:number,reach=2000):Hub|undefined{
    this.places??=this.families.flatMap(({codes,routes:[route]})=>
      Array.from({length:Math.ceil((route.last-route.first)/500)},(_,i)=>{
        const p=route.pose(route.first+i*500)
        return {x:p.x,z:p.z,ring:codes.includes('LEN')}
      }))
    const near=this.places.filter(p=>Math.hypot(p.x-x,p.z-z)<reach)
    return near.length?near.every(p=>p.ring)?'LEN':'PSL':undefined
  }
  /** Undefined trips leave everything as it is. Null returns to the stored timetable. */
  update(clock:number,trips:readonly LiveTrip[]|null|undefined,scene:Scene,hub:Hub='PSL'){
    const jumped=!(clock>=this.last&&clock-this.last<=60)
    this.last=clock
    if(trips===undefined||!jumped&&trips===this.seenTrips&&clock<this.due)return
    const news=jumped||trips!==this.seenTrips
    this.seenTrips=trips
    this.due=clock+EVERY
    if(news)this.plans=this.plan(clock,trips,hub)
    const done=new Set<Run>()
    for(const [first,plan] of this.plans){
      const before=this.before.get(first)
      if(!news&&!this.waiting.has(first)&&!(before&&done.has(before)))continue
      for(let run:Run|undefined=first;run;){
        if(this.set(run,run===first?plan:{offset:plan.offset},jumped,scene))this.stored.delete(run)
        done.add(run)
        const next=this.after.get(run)
        run=next&&!this.plans.has(next)?next:undefined
      }
    }
  }
  private plan(clock:number,trips:readonly LiveTrip[]|null,hub:Hub){
    const plans=new Map<Run,Plan>()
    if(trips?.length){
      const [first]=trips[0].scheduled.departures
      this.base=clockAt(first,clock)-first/1e3
      this.compare(trips,hub,clock,plans)
    }
    // Trains that are no longer in the answer have ended, or the game has left the present.
    for(const run of [...this.stored.keys(),...this.extra.keys()]){
      if(plans.has(run))continue
      const offset=(Math.round((clock-run.trip.departures[0]-run.day*DAY)/(7*DAY))*7+run.day)*DAY
      if(trips&&(!this.covers(run,hub)||clock-offset<=run.depart[run.depart.length-1]+600&&!run.absent))continue
      plans.set(run,{offset,cancelled:this.extra.has(run)})
    }
    // A train's delay passes on to its next run, so the earlier runs come first.
    const start=([run,{offset}]:[Run,Plan])=>offset+run.trip.departures[0]
    return new Map([...plans].sort((a,b)=>start(a)-start(b)))
  }
  /** The run on the other side of Kauklahti, where one train goes on in the same direction. */
  private rest(run:Run){
    const before=this.before.get(run)
    return run.trip.through?this.after.get(run):before?.trip.through?before:undefined
  }
  private covers(run:Run,hub:Hub){
    const rest=this.rest(run)
    return [run,...rest?[rest]:[]].some(r=>this.familyOf.get(r.key)?.codes.includes(hub))
  }
  /** Find the real trip of every run that passes the hub about now. */
  private compare(trips:readonly LiveTrip[],hub:Hub,clock:number,plans:Map<Run,Plan>){
    const used=new Set<LiveTrip>(),today=Math.floor(clock/DAY)
    // A train that passes twice is in the answer for the visit nearest to now. The other one can be far beyond the rest.
    let from=clock,to=clock
    for(const {stations,scheduled} of trips){
      const passes=stations.flatMap((s,i)=>s===hub?[this.clock(scheduled.departures[i])]:[])
      if(!passes.length)continue
      const near=passes.reduce((a,b)=>Math.abs(b-clock)<Math.abs(a-clock)?b:a)
      from=Math.min(from,near)
      to=Math.max(to,near)
    }
    from+=LATE
    to-=LATE
    for(const family of this.families){
      const visits=family.codes.flatMap((code,i)=>code===hub?[i]:[])
      if(!visits.length)continue
      const [stop]=visits,far=!family.line
      const known=trips.flatMap(trip=>{
        const at=trip.line===family.line?align(family.codes,trip):null
        return at&&at[stop]>=0&&at.filter(i=>i>=0).length>1?[{trip,at,time:this.clock(trip.scheduled.departures[at[stop]])}]:[]
      })
      // An answer without a single train we know is no reason to stop them all.
      if(!known.length)continue
      for(const day of [today-1,today,today+1])for(const run of family.routes.flatMap(r=>this.table.runs[r.key][mod(day,7)])){
        const offset=day*DAY,time=run.trip.departures[stop]+offset,extra=this.extra.get(run)
        if(extra!==undefined&&extra!==offset)continue
        const match=known.find(({trip,time:real})=>!used.has(trip)&&(far||extra!==undefined?
          trip.number===numberOf(run)&&Math.abs(real-time)<3*3600:Math.abs(real-time)<=120))
        if(match)used.add(match.trip)
        else if(extra!==undefined||!visits.some(i=>{
          const t=run.trip.departures[i]+offset
          return t>=from&&t<=to
        }))continue
        plans.set(run,{offset,match,cancelled:!match||match.trip.cancelled})
        const rest=this.rest(run),codes=rest&&this.familyOf.get(rest.key)?.codes
        if(!rest||!codes)continue
        const at=match&&align(codes,match.trip)
        plans.set(rest,match&&at?{offset,match:{trip:match.trip,at},cancelled:match.trip.cancelled}:{offset,cancelled:true})
      }
    }
    for(const trip of trips)if(!used.has(trip)&&!trip.cancelled&&!this.joins(trip,trips))
      for(const [run,plan] of this.add(trip,hub))plans.set(run,plan)
  }
  /** Whether a long-distance train is the second half of another one at Helsinki. */
  private joins(trip:LiveTrip,trips:readonly LiveTrip[]){
    const home=({stations,scheduled,tracks}:LiveTrip)=>{
      const i=stations.indexOf('HKI')
      return i<0?'':[tracks[i],scheduled.departures[i],i>0].join()
    }
    return !trip.line&&trips.some(t=>!t.line&&t.number<trip.number&&home(t)===home(trip))
  }
  /** The game's clock at a moment. */
  private clock(time:number){
    return time/1e3+this.base
  }
  /** The times of a real trip at the stops of a run. Other stops are as late as the nearest one that it knows. */
  private times(run:Run,{trip:{expected,scheduled,line},at}:Match,offset:number):Timings{
    const known=at.flatMap((i,stop)=>i<0?[]:[{i,stop}]),same=line?30:150
    const local=(t:number)=>this.clock(t)-offset
    const time=(kind:'arrivals'|'departures')=>run.trip[kind].map((stored,stop)=>{
      const i=at[stop]
      if(i>=0){
        const now=local(expected[kind][i]),plan=local(scheduled[kind][i])
        return Math.abs(now-plan)<PROMPT&&Math.abs(plan-stored)<=same?stored:now
      }
      const near=known.reduce((a,b)=>Math.abs(b.stop-stop)<Math.abs(a.stop-stop)?b:a)
      // The train comes from there, or goes there.
      const side=near.stop<stop?'departures':'arrivals',late=local(expected[side][near.i])-run.trip[side][near.stop]
      return Math.abs(late)<PROMPT?stored:stored+late
    })
    return {arrivals:time('arrivals'),departures:time('departures'),ready:run.trip.ready,stay:run.trip.stay}
  }
  /** The platforms at Helsinki where other trains stand while a real one is there. */
  private taken({stations,expected}:LiveTrip){
    const i=stations.indexOf('HKI'),from=i>0?this.clock(expected.arrivals[i]):this.clock(expected.departures[0])-READY
    return new Set(i<0?[]:[from,from+READY].flatMap(time=>this.table.at(time)).map(({key,stop})=>this.table.routes[key].stops[stop])
      .flatMap(s=>s?.name==='Helsinki'?[s.platform]:[]))
  }
  /** Runs for a real train that the timetable lacks, on both sides of Kauklahti. */
  private add(trip:LiveTrip,hub:Hub){
    const fits=this.families.flatMap(family=>{
      if(family.line!==trip.line||!family.codes.includes(hub))return []
      const at=align(family.codes,trip)
      if(!at||family.codes.some((code,i)=>code&&at[i]<0))return []
      const known=at.filter(i=>i>=0).length
      return family.routes.map(route=>({family,route,at,known,score:route.stops.filter((s,i)=>at[i]>=0&&s.platform===trip.tracks[at[i]]).length}))
    })
    if(!fits.length)return []
    const taken=this.taken(trip),free=({stops}:Route)=>stops.some(s=>s.name==='Helsinki'&&taken.has(s.platform))?0:1
    // Take the route with the most of its stops, such as the car loading station, then the one with its tracks.
    // Our trains stand on other tracks at Helsinki than the real ones, so a free one there comes before the right one.
    const {family,route,at}=fits.reduce((a,b)=>(b.known-a.known||free(b.route)-free(a.route)||b.score-a.score)>0?b:a),{codes}=family,out:[Run,Plan][]=[]
    const offset=Math.floor(this.clock(trip.scheduled.departures[at.find(i=>i>=0)??0])/DAY)*DAY
    const make=({codes}:Family,{key,stops}:Route,at:readonly number[],through:boolean)=>{
      const chart=this.table.charts[key],{legs}=chart,local=(t:number)=>this.clock(t)-offset
      const times=(kind:'arrivals'|'departures')=>stops.map((_,i)=>codes[i]?local(trip.scheduled[kind][at[i]]):
        // The end of the map is a little more than the shortest time away.
        i?local(trip.scheduled.departures[at[i-1]])+legs[i-1].minimum*1.1:local(trip.scheduled.arrivals[at[1]])-legs[0].minimum*1.1)
      const town=towns[trip.stations[trip.stations[0]==='HKI'?trip.stations.length-1:0]]
      const row:Trip={trip_id:'live-'+trip.number,date:'',arrivals:times('arrivals'),departures:times('departures'),ready:READY,stay:READY,
        ...through?{through}:{},...trip.name?{name:trip.name}:{},...trip.name&&town?{town:[town[0],town[1]]}:{}}
      const uid=row.trip_id+'/'+key+'/'+Math.round(offset+row.departures[0])
      const run:DutyRun={...chart.bind(row),key,day:mod(offset/DAY,7),uid,absent:true,vehicle:uid,number:trip.number,flip:false}
      this.table.runs[key][run.day].push(run)
      this.table.byId.set(uid,run)
      this.extra.set(run,offset)
      out.push([run,{offset,match:{trip,at}}])
      return run
    }
    // Where the train goes on past the last stop of this route, or comes from before the first one.
    const rest=this.families.find(f=>f.line===family.line&&f.codes.filter(Boolean).length===1&&(f.codes[0]?
      f.codes[0]===codes[codes.length-1]&&at[at.length-1]<trip.stations.length-1:f.codes[f.codes.length-1]===codes[0]&&at[0]>0))
    const onward=!!rest?.codes[0],run=make(family,route,at,onward)
    if(rest){
      const other=make(rest,rest.routes[0],align(rest.codes,trip)??[],!onward),[a,b]=onward?[run,other]:[other,run]
      this.after.set(a,b)
      this.before.set(b,a)
      a.ends=!!this.table.routes[b.key].passing
    }
    return out
  }
  /** Give a long-distance train the carriages that it has today. The next run of a train has the same ones, seen from the other end. */
  private couple(run:DutyRun,old:Trip,before?:Trip,today?:Carriages){
    const home=this.table.routes[run.key].stops.find(s=>s.name==='Helsinki')
    const own=today&&today.length<=room(home?.platform)?today:old
    const {cars,length}=before?.cars===undefined?own:{cars:turned(before.cars),length:before.length}
    if(run.trip.cars!==cars||run.trip.length!==length)
      run.trip=old.cars===cars&&old.length===length?old:{...old,cars,length}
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
  private set(run:DutyRun,{offset,match,cancelled}:Plan,jumped:boolean,scene:Scene){
    const {table}=this,chart=table.charts[run.key],uid=run.vehicle??run.uid,before=this.before.get(run)
    this.waiting.add(run)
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
    const seen=!run.absent&&!jumped&&begun&&(held!==undefined||visible(run))
    // A train that has its place slows down where nobody sees it too, because a sudden move could end on another train.
    const keep=seen||!run.absent&&!jumped&&begun&&!!match&&this.placed.has(run)&&chart.sample(run,local).active
    if(!seen&&!match?.trip.part)this.waiting.delete(run)
    const save=()=>{
      if(!this.stored.has(run)&&!this.extra.has(run))this.stored.set(run,{arrive:run.arrive,depart:run.depart,trip:run.trip})
    }
    // A train that is already on this run or a later one stays the same train.
    const busy=()=>{
      for(let r:DutyRun|undefined=jumped?undefined:run;r;r=r.next)
        if(!r.absent&&local>=r.arrive[0]&&local<=r.depart[r.depart.length-1])return true
      return false
    }
    const away=()=>{
      if(run.absent||seen)return false
      save()
      run.absent=true
      this.placed.delete(run)
      delete run.part
      if(before&&!busy())this.join(run,before,false)
      table.changed(run)
      return false
    }
    const part=match&&partOf(match)
    if(cancelled||part===null)return away()
    const joined=!!before&&(keep||busy()?run.previousId!==undefined:!part?.[0]&&this.arrives(before))
    const old=this.stored.get(run)??{arrive:run.arrive,depart:run.depart,trip:run.trip}
    const times:Timings=match?this.times(run,match,offset):run.trip
    const next={...run,...keep?chart.retime(run,times,local):match?chart.bind(times):{arrive:old.arrive,depart:old.depart},absent:false,part}
    // Work on copies, because the stored times have to come back exactly and other runs can share them.
    next.arrive=[...next.arrive]
    next.depart=[...next.depart]
    if(before&&(joined||!keep)){
      const arrival=joined&&!keep?before.arrive[before.arrive.length-1]:next.arrive[0]
      next.arrive[0]=joined?arrival:next.depart[0]-(run.trip.ready??READY)
      if(joined)hold(chart,next,arrival+(before.trip.through?DWELL:TURN)-next.depart[0])
    }
    const after=this.after.get(run),end=next.arrive.length-1
    if(after)next.depart[end]=after.previousId===run.uid?Math.max(after.depart[0],next.arrive[end]):next.arrive[end]+(run.trip.stay??38)
    // It comes to the first station of its part from out of sight, and goes on from the last one until it is out of sight.
    if(part&&(part[0]&&local<next.depart[part[0]-1]||local>next.depart[part[1]]))return away()
    // Coming back into service, or into sight, has to wait too.
    if(!keep&&visible(next)&&local>next.arrive[0]+2){
      this.waiting.add(run)
      return false
    }
    if(table.routes[run.key].far&&!keep){
      save()
      this.couple(run,old.trip,joined?before.trip:undefined,match&&scene.carriages?.get(match.trip.number))
    }
    if(match)this.placed.add(run)
    else this.placed.delete(run)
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
    return !keep&&!match&&back&&run.trip===old.trip
  }
}
