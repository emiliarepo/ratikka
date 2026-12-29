import {clamp,mod} from '../../core/route.js'
import type {Work} from '../../core/works.js'
import {Exposure,type Way} from '../../core/exposure.js'
import {OWN} from '../../render/trails.js'
import type {DutyRun,DutyTable} from '../../travel/duties.js'
import type {RunningChart,Sample} from '../../travel/service.js'
import {outOfService,type MetroService} from '../../travel/metro/service.js'

const DAY=86400,WEEK=7*DAY
/** The vehicles of so many seconds are looked up together. */
const WINDOW=600
/** Between two looks at a vehicle, in seconds of its clock. Doors stay open for longer than that. */
const LOOK=7
/** The player's vehicle is found if one of its line passes within so many seconds. */
const NEAR=1800
/** The last trams of a night have gone in by then, in seconds of the day. */
const DAWN=3.5*3600
/** The own vehicle has gone in when it has not run for so many seconds. */
const REST=1500
export const KINDS={tram:0,light:1,train:2,metro:3} as const
const HALF={tram:13.8,light:17.2,train:37.5,far:75,metro:44}

interface Turn {id:string;key:string;line:number;way:Way;chart:RunningChart;run:DutyRun;offset:number;from:number;to:number;half:number}
interface Seen {s:number;look:number}

/** What the player's own vehicle does from dusk to dawn. */
export interface Shift {
  /** The moment at which it is where the player left it. */
  readonly clock:number
  /** The moment at which the line sets out again in the morning. */
  readonly first?:number
  /** The routes that it serves. */
  readonly keys:ReadonlySet<string>
  has(run:DutyRun,offset:number):boolean
}
/** The moment at which a run is this far along its route. */
function moment(chart:RunningChart,run:DutyRun,s:number,sample:Sample){
  let low=run.arrive[0],high=run.depart[run.depart.length-1]
  for(let i=0;i<30;i++){
    const t=(low+high)/2
    if(chart.sampleInto(run,t,sample).s<s)low=t
    else high=t
  }
  return high
}
/** The vehicle of this line that passes a place at the moment nearest to `clock`. It goes on to its last stop at night, and
 * the first one of the line takes over in the morning. */
export function shiftFrom({runs,charts}:DutyTable,key:string,s:number,clock:number):Shift|undefined{
  const today=Math.floor(clock/DAY),sample={} as Sample,chart=charts[key]
  let best:{run:DutyRun;offset:number;clock:number}|undefined
  for(const d of [today-1,today])for(const run of runs[key][mod(d,7)]){
    const offset=d*DAY,at=clock-offset
    if(run.absent||at<run.arrive[0]-NEAR||at>run.depart[run.depart.length-1]+NEAR)continue
    const passes=moment(chart,run,s,sample)+offset
    if(!best||Math.abs(passes-clock)<Math.abs(best.clock-clock))best={run,offset,clock:passes}
  }
  if(!best||Math.abs(best.clock-clock)>NEAR)return
  const {run,offset}=best,morning=runs[key][mod(offset/DAY+1,7)].reduce<DutyRun|undefined>((a,b)=>b.absent||a&&a.arrive[0]<=b.arrive[0]?a:b,undefined)
  const works=[{vehicle:run.vehicle,offset},{vehicle:morning?.vehicle,offset:offset+DAY}],has=(other:DutyRun,at:number)=>works.some(w=>w.vehicle!==undefined&&w.vehicle===other.vehicle&&w.offset===at)
  return {clock:best.clock,first:morning&&offset+DAY+morning.depart[0],has,keys:new Set(Object.keys(runs).filter(k=>works.some(w=>runs[k][mod(w.offset/DAY,7)].some(other=>has(other,w.offset)))))}
}

/** The moment at which the first tram of all sets out in the morning after `clock`. */
export function firstTram({runs,routes}:Pick<DutyTable,'runs'|'routes'>,clock:number){
  const offset=(Math.floor((clock-12*3600)/DAY)+1)*DAY
  let first=Infinity
  for(const [key,week] of Object.entries(runs))if(routes[key].vehicle!=='sm5')for(const {absent,depart:[at]} of week[mod(offset/DAY,7)])if(!absent&&at>DAWN)first=Math.min(first,offset+at)
  return first
}

/** Every tram, commuter train and Metro train of the timetable, as light on its tracks. */
export class Runs {
  private readonly ways=new Map<string,Way>()
  private readonly metro:{way:Way;route:MetroService['routes'][number]}[]=[]
  private window=NaN
  private turns:Turn[]=[]
  private seen=new Map<string,Seen>()
  private look=0
  private readonly sample={s:0,speed:0,acceleration:0,doors:0,doorSide:1,stop:-1,until:0,active:true} as Sample
  /** Vehicles on their way at the last look: trams, light rail, commuter trains and the Metro. */
  count=0
  /** Those that have set out since it was last emptied, and where. */
  readonly fresh:{line:number;x:number;z:number}[]=[]
  readonly exposure=new Exposure()
  /** The line that the player's own vehicle draws, and its tracks. */
  readonly own=new Exposure()
  private readonly mine=new Map<string,Way>()
  private worked=NaN
  /** Whether the player's own vehicle, or the one that takes over from it, is at work. */
  working=true
  constructor(private readonly table:DutyTable,private readonly service:MetroService|undefined,private readonly shift?:Shift){}
  /** Lay all tracks, a line at a time. */
  *lay():Work<void>{
    const {table,exposure}=this
    for(const [key,route] of Object.entries(table.routes)){
      const train=route.vehicle==='sm5'
      this.ways.set(key,exposure.lay(route.length,train?KINDS.train:route.line==='15'?KINDS.light:KINDS.tram,s=>route.pose(s)))
      yield
    }
    for(const pair of this.service?.corridors??[])for(const route of pair){
      this.metro.push({route,way:exposure.lay(route.length,KINDS.metro,s=>route.pose(s))})
      yield
    }
    exposure.open()
    for(const key of this.shift?.keys??[]){
      const route=table.routes[key]
      this.mine.set(key,this.own.lay(route.length,OWN,s=>route.pose(s)))
      yield
    }
    this.own.open()
  }
  private gather(clock:number){
    const start=Math.floor(clock/WINDOW)*WINDOW
    if(start===this.window)return
    this.window=start
    this.turns=[]
    const today=Math.floor(start/DAY)
    for(const [key,way] of this.ways){
      const chart=this.table.charts[key],route=this.table.routes[key],train=route.vehicle==='sm5'
      const half=train?route.far?HALF.far:HALF.train:route.line==='15'?HALF.light:HALF.tram
      for(let d=today-1;d<=today;d++)for(const run of this.table.runs[key][mod(d,7)]){
        const offset=d*DAY,from=run.arrive[0]+offset,to=run.depart[run.depart.length-1]+offset
        if(!run.absent&&from<start+WINDOW&&to>=start)this.turns.push({id:run.uid+'/'+offset,key,line:parseInt(route.line??'')||(route.line??'?').charCodeAt(0),way,chart,run,offset,from,to,half})
      }
    }
  }
  private meet(id:string,way:Way,s:number,share:number,half:number,own?:Way){
    const {seen,look}=this,was=seen.get(id)
    // The first look only finds the vehicle.
    if(!was){seen.set(id,{s,look});return}
    if(was.look===look-1){
      this.exposure.pass(way,was.s,s,share,half)
      if(own)this.own.pass(own,was.s,s,share,half)
    }
    was.s=s
    was.look=look
  }
  /** Go on from one moment to a later one, which one picture shows. */
  pass(from:number,to:number){
    const n=Math.max(1,Math.ceil((to-from)/LOOK))
    for(let i=1;i<=n;i++){
      const clock=mod(from+(to-from)*i/n,WEEK)
      this.gather(clock)
      this.look++
      this.count=0
      for(const {id,key,line,way,chart,run,offset,from:first,to:last,half} of this.turns)if(clock>=first&&clock<=last){
        chart.sampleInto(run,clock-offset,this.sample)
        const since=clock-offset-run.depart[0]
        if(since>=0&&since<(to-from)/n&&this.fresh.length<64){
          const spot=4*way.nodes[Math.round(clamp(this.sample.s,0,way.step*(way.nodes.length-1))/way.step)]
          this.fresh.push({line,x:this.exposure.spots[spot],z:this.exposure.spots[spot+2]})
        }
        const own=this.shift?.has(run,offset)
        if(own)this.worked=clock
        this.meet(id,way,this.sample.s,1/n,half,own?this.mine.get(key):undefined)
        this.count++
      }
      for(const {route,way} of this.metro)for(const frame of route.at(clock))if(!outOfService(frame)){
        this.meet('m'+frame.run.id+'/'+frame.offset+'/'+route.id,way,frame.s,1/n,HALF.metro)
        this.count++
      }
    }
    this.working=mod(to-this.worked,WEEK)<REST
    if(this.look%512<n)for(const [id,{look}] of this.seen)if(look<this.look-2)this.seen.delete(id)
  }
}
