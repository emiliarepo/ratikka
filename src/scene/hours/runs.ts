import {clamp,mod} from '../../core/route.js'
import type {Work} from '../../core/works.js'
import type {Exposure,Way} from '../../core/exposure.js'
import type {Run,RunningChart,Sample,Timetable} from '../../travel/service.js'
import {outOfService,type MetroService} from '../../travel/metro/service.js'

const DAY=86400,WEEK=7*DAY
/** The vehicles of so many seconds are looked up together. */
const WINDOW=600
/** Between two looks at a vehicle, in seconds of its clock. Doors stay open for longer than that. */
const LOOK=7
export const KINDS={tram:0,light:1,train:2,metro:3} as const
const HALF={tram:13.8,light:17.2,train:37.5,far:75,metro:44}

interface Turn {id:string;line:number;way:Way;chart:RunningChart;run:Run;offset:number;from:number;to:number;half:number}
interface Seen {s:number;look:number}

/** Every tram, commuter train and Metro train of the timetable, as light on its tracks. */
export class Runs {
  private readonly ways=new Map<string,Way>()
  private readonly metro:{way:Way;route:MetroService['routes'][number]}[]=[]
  private window=NaN
  private turns:Turn[]=[]
  private seen=new Map<string,Seen>()
  private look=0
  private readonly sample={s:0,speed:0,acceleration:0,doors:0,doorSide:1,stop:-1,until:0,active:true} as Sample
  /** Vehicles on their way at the last look. */
  count=0
  /** Those that have set out since it was last emptied, and where. */
  readonly fresh:{line:number;x:number;z:number}[]=[]
  constructor(private readonly table:Timetable,private readonly service:MetroService|undefined,private readonly exposure:Exposure){}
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
        if(!run.absent&&from<start+WINDOW&&to>=start)this.turns.push({id:run.uid+'/'+offset,line:parseInt(route.line??'')||(route.line??'?').charCodeAt(0),way,chart,run,offset,from,to,half})
      }
    }
  }
  private meet(id:string,way:Way,s:number,share:number,half:number){
    const {seen,look}=this,was=seen.get(id)
    // The first look only finds the vehicle.
    if(!was){seen.set(id,{s,look});return}
    if(was.look===look-1)this.exposure.pass(way,was.s,s,share,half)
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
      for(const {id,line,way,chart,run,offset,from:first,to:last,half} of this.turns)if(clock>=first&&clock<=last){
        chart.sampleInto(run,clock-offset,this.sample)
        const since=clock-offset-run.depart[0]
        if(since>=0&&since<(to-from)/n&&this.fresh.length<64){
          const spot=4*way.nodes[Math.round(clamp(this.sample.s,0,way.step*(way.nodes.length-1))/way.step)]
          this.fresh.push({line,x:this.exposure.spots[spot],z:this.exposure.spots[spot+2]})
        }
        this.meet(id,way,this.sample.s,1/n,half)
        this.count++
      }
      for(const {route,way} of this.metro)for(const frame of route.at(clock))if(!outOfService(frame)){
        this.meet('m'+frame.run.id+'/'+frame.offset+'/'+route.id,way,frame.s,1/n,HALF.metro)
        this.count++
      }
    }
    if(this.look%512<n)for(const [id,{look}] of this.seen)if(look<this.look-2)this.seen.delete(id)
  }
  /** Forget where the vehicles were, as after a jump of the clock. */
  cut(){this.seen.clear()}
}
