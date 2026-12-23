// Track maintenance cars. They carry nobody, keep no timetable of their own and
// only set out where the published service leaves them room.
import {clamp,mod} from '../core/route.js'
import {RunSection,type Timetable} from './service.js'
import type {DutyRun,Turns} from './duties.js'
import type {WorkStock} from '../vehicles/stock.js'
import type {RailSharing} from './sharing/index.js'
import type {TrafficEntry} from './separation.js'

export type Job='brush'|'grind'|'spray'
interface Unit {
  number:number
  stock:WorkStock
  job:Job
  winter:boolean
  /** Hours after midnight. Earlier than midnight is negative. */
  from:number
  to:number
  /** How much slower than the line speed it works. */
  pace:number
  /** Restrict it to one line, where its two cabs let it turn back. */
  line?:string
}
export interface WorkRun extends DutyRun {
  work:{stock:WorkStock;job:Job}
  through:{leg:RunSection;duration:number}
  next?:WorkRun
}
type Table=Pick<Timetable,'routes'|'charts'|'runs'> & {turns:Turns;sharing?:RailSharing}

// The brushes come off in spring and the grinding bogie goes in.
export const units:readonly Unit[]=[
  {number:2012,stock:'sf50',job:'brush',winter:true,from:-3.5,to:7.5,pace:1.6},
  {number:2010,stock:'sf50',job:'brush',winter:true,from:-2.5,to:7.5,pace:1.6},
  {number:2122,stock:'harja',job:'brush',winter:true,from:-4,to:7.5,pace:1.8},
  {number:2123,stock:'harja',job:'brush',winter:true,from:-2,to:6,pace:1.8},
  {number:2282,stock:'ananas',job:'spray',winter:true,from:-3,to:5,pace:1.35,line:'15'},
  {number:2012,stock:'sf50',job:'grind',winter:false,from:-2,to:5.5,pace:1.9},
  {number:2010,stock:'sf50',job:'grind',winter:false,from:-1,to:5.5,pace:1.9},
]
const DAY=86400,NOON=43200
/** No car leaves earlier in the evening than this. */
const EVENING=20*3600
/** The plan is made bit by bit in the hour before. */
const AHEAD=3600
/** Seconds kept free before and after every scheduled tram. */
export const CLEAR=100
/** Beyond the longest distance at which a tram is drawn. */
export const OUT_OF_SIGHT=560
/** The last run may end early anywhere on this stretch, once nobody looks. */
const LEAVING=1500

function seeded(text:string){
  let h=2166136261
  for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619)
  return ()=>{
    h=Math.imul(h^h>>>15,2246822519)+0x6d2b79f5|0
    return ((h^h>>>13)>>>0)/4294967296
  }
}

interface Meeting {s:number;key:string;at:number}
type Pass=readonly [enter:number,leave:number]
interface Other {key:string;from:number;to:number;pass(s:number):Pass}

export class WorkCars{
  /** Nothing runs until the client says which season it draws. */
  season?:string
  /** Cars neither appear nor vanish near this point. */
  eye?:{x:number;z:number}
  private readonly legs=new Map<string,RunSection>()
  private readonly meetings=new Map<string,Meeting[]>()
  private readonly plans=new Map<string,WorkRun[]>()
  private draft?:{id:string;steps:Generator<undefined,WorkRun[]>}
  constructor(private readonly table:Table){}

  seen(e:{key:string;s:number}){
    if(!this.eye)return false
    const p=this.table.routes[e.key].pose(e.s)
    return Math.hypot(p.x-this.eye.x,p.z-this.eye.z)<OUT_OF_SIGHT
  }
  /** Whether this run may end here instead of at its terminus. */
  leaving(e:{key:string;s:number;run:DutyRun}){
    return !e.run.next&&e.s>this.table.routes[e.key].last-LEAVING
  }
  at(time:number):TrafficEntry[]{
    if(!this.season)return []
    const night=Math.floor((time-NOON)/DAY),result:TrafficEntry[]=[],winter=this.season==='winter'
    const wait=night*DAY+EVENING-time
    if(wait>0){
      if(wait<AHEAD)this.advance(mod(night,7),winter)
      return result
    }
    for(const run of this.plan(mod(night,7),winter)){
      const e=this.sample(run,night*DAY,time)
      if(e?.active)result.push(e)
    }
    return result
  }
  sample(run:WorkRun,offset:number,time:number):TrafficEntry|null{
    const t=time-offset
    if(t<run.arrive[0]||t>run.arrive[1]||run.next&&t>=run.arrive[1])return null
    return {...this.table.charts[run.key].sample(run,t),key:run.key,run,offset,uid:run.vehicle!,number:run.number,flip:run.flip}
  }
  find(id:string){
    const [kind,night,season]=id.split('/')
    return kind==='work'?this.plan(Number(night),season==='winter').find(run=>run.uid===id):undefined
  }

  /** One night from noon to noon. The same night always gets the same runs. */
  plan(night:number,winter:boolean):WorkRun[]{
    let runs:WorkRun[]|undefined
    while(!runs)runs=this.advance(night,winter)
    return runs
  }
  /** Do a little of the planning. Returns the runs once all are known. */
  private advance(night:number,winter:boolean){
    const id=night+'/'+(winter?'winter':'bare'),known=this.plans.get(id)
    if(known)return known
    if(this.draft?.id!==id)this.draft={id,steps:this.steps(id,night,winter)}
    const {done,value}=this.draft.steps.next()
    if(!done)return
    if(this.plans.size>2)this.plans.clear()
    this.plans.set(id,value)
    this.draft=undefined
    return value
  }
  private *steps(id:string,night:number,winter:boolean):Generator<undefined,WorkRun[]>{
    const runs:WorkRun[]=[],others=this.service(night)
    yield
    for(const unit of units){
      if(unit.winter!==winter)continue
      const random=seeded('work/'+id+'/'+unit.number)
      const keys=Object.keys(this.table.turns).filter(key=>{
        const route=this.table.routes[key]
        return route&&route.vehicle!=='sm5'&&(unit.line?route.line===unit.line:route.line!=='15')
      })
      if(!keys.length)continue
      const end=DAY+unit.to*3600
      let time=DAY+unit.from*3600+random()*2400
      while(time<end){
        let best:{key:string;start:number}|undefined
        for(let i=0;i<5&&!(best&&best.start<time+600);i++){
          const key=keys[Math.floor(random()*keys.length)],start=this.free(key,unit.pace,time,others)
          yield
          if(start+this.leg(key).minimum*unit.pace<=end&&start<(best?.start??Infinity))best={key,start}
        }
        if(!best||best.start>time+2400){time+=1500;continue}
        const run=this.bind(unit,id,runs.length,best.key,best.start)
        runs.push(run)
        let last=run
        const turn=this.table.turns[run.key]
        if((unit.line||!turn.reverse&&!turn.connector)&&random()<.8){
          const arrived=run.arrive[1],start=this.free(turn.to,unit.pace,arrived+30,others)
          if(start<arrived+720&&start+this.leg(turn.to).minimum*unit.pace<=end+1800&&this.berthFree(run.key,arrived,start,others)){
            const back=this.bind(unit,id,runs.length,turn.to,start)
            back.vehicle=run.vehicle
            back.flip=turn.reverse
            back.previousId=run.uid
            run.next=back
            run.reverses=turn.reverse
            // It waits at the terminus until the way back is clear.
            run.arrive[1]=run.depart[1]=start
            runs.push(back)
            last=back
          }
        }
        others.push(...(last===run?[run]:[run,last]).map(r=>this.other(r)))
        time=last.arrive[1]+600+random()*900
      }
    }
    return runs
  }

  private bind(unit:Unit,plan:string,index:number,key:string,start:number):WorkRun{
    const leg=this.leg(key),duration=leg.minimum*unit.pace,times=[start,start+duration]
    const uid='work/'+plan+'/'+unit.number+'/'+index
    return {id:uid,uid,key,day:0,start,arrive:times.slice(),depart:times.slice(),number:unit.number,vehicle:uid,flip:false,
      trip:{trip_id:uid,date:'',arrivals:times,departures:times},work:{stock:unit.stock,job:unit.job},through:{leg,duration}}
  }
  private leg(key:string){
    let leg=this.legs.get(key)
    if(!leg){
      const route=this.table.routes[key]
      this.legs.set(key,leg=new RunSection(route,route.first,route.last,6))
    }
    return leg
  }
  private other(run:WorkRun):Other{
    const {leg,duration}=run.through
    return {key:run.key,from:run.arrive[0],to:run.arrive[1],pass:s=>{
      const t=run.start+leg.timeAt(s,duration)
      return s>=leg.start+leg.length-1?[t,run.arrive[1]]:[t,t]
    }}
  }
  /** Every scheduled tram that is out between noon and noon. */
  private service(night:number){
    const others:Other[]=[]
    for(const [key,route] of Object.entries(this.table.routes)){
      if(route.vehicle==='sm5')continue
      const {legs}=this.table.charts[key]
      for(const d of [-1,0,1])for(const run of this.table.runs[key][mod(night+d,7)] as DutyRun[]){
        const shift=d*DAY,from=run.arrive[0]+shift,to=run.depart[run.depart.length-1]+shift
        if(to<NOON+3*3600||from>DAY+9*3600)continue
        others.push({key,from,to,pass(s){
          let i=route.stops.findLastIndex(stop=>stop.s<=s+1)
          i=clamp(i,0,legs.length)
          if(i===legs.length||s<=route.stops[i].s+1)return [run.arrive[i]+shift,run.depart[i]+shift]
          // A staged approach may stand anywhere on its last leg.
          if(run.layover&&i===legs.length-1)return [run.depart[i]+shift,run.arrive[i+1]+shift]
          const t=run.depart[i]+shift+legs[i].timeAt(s,run.arrive[i+1]-run.depart[i])
          return [t,t]
        }})
      }
    }
    return others
  }
  /** Points where a car on this route stands on, or crosses, the track of another. */
  private meets(key:string){
    const known=this.meetings.get(key)
    if(known)return known
    const {routes,turns,sharing}=this.table,route=routes[key],list:Meeting[]=[]
    for(let s=route.first;s<route.last;s+=120)list.push({s,key,at:s})
    for(const s of [...route.stops.map(stop=>stop.s),route.last])list.push({s,key,at:s})
    for(const [name,other] of Object.entries(routes)){
      if(name===key||other.vehicle==='sm5')continue
      for(const knots of sharing?.ranges(key,name)??[]){
        const [a,from]=knots[0],[b,to]=knots[knots.length-1]
        for(let s=a;s<b;s+=120)list.push({s,key:name,at:sharing!.map(key,name,s)??from})
        list.push({s:b,key:name,at:to})
        for(const stop of other.stops)if(stop.s>from&&stop.s<to)
          list.push({s:sharing!.map(name,key,stop.s)??a,key:name,at:stop.s})
      }
      for(const [s,at] of sharing?.diamonds?.get(key)?.get(name)??[])list.push({s,key:name,at})
      // Both ends of a turn use one berth, and a turnback also its crossover.
      for(const [incoming,outgoing] of [[key,name],[name,key]]){
        const turn=turns[incoming]
        if(turn?.to!==outgoing)continue
        const reach=turn.reverse?(routes[incoming].turnbackLength??0)+60:0
        for(let d=0;d<=reach;d+=20){
          const s=routes[incoming].last-d,at=routes[outgoing].first+d
          list.push(incoming===key?{s,key:name,at}:{s:at,key:name,at:s})
        }
      }
    }
    const inside=list.filter(m=>m.s>=route.first-60&&m.s<=route.last+60)
    this.meetings.set(key,inside)
    return inside
  }
  /** The first departure after `from` that keeps clear of everyone all the way. */
  private free(key:string,pace:number,from:number,others:readonly Other[]){
    const leg=this.leg(key),duration=leg.minimum*pace,taken:[number,number][]=[]
    const byKey=new Map<string,Meeting[]>()
    for(const m of this.meets(key)){
      const row=byKey.get(m.key)
      if(row)row.push(m)
      else byKey.set(m.key,[m])
    }
    for(const other of others){
      if(other.to<from-CLEAR||other.from>from+duration+3600)continue
      for(const m of byKey.get(other.key)??[]){
        const [a,b]=other.pass(m.at),mine=leg.timeAt(m.s,duration)
        if(b+CLEAR-mine>from)taken.push([a-CLEAR-mine,b+CLEAR-mine])
      }
    }
    taken.sort((a,b)=>a[0]-b[0])
    let start=from
    for(const [a,b] of taken){
      if(a>start)break
      start=Math.max(start,b)
    }
    // Trams later than this were not looked at.
    return start<from+3600?start:Infinity
  }
  private berthFree(key:string,from:number,to:number,others:readonly Other[]){
    const {last}=this.table.routes[key],near=this.meets(key).filter(m=>m.s>last-60)
    return others.every(other=>other.to<from-CLEAR||other.from>to+CLEAR||near.every(m=>{
      if(m.key!==other.key)return true
      const [a,b]=other.pass(m.at)
      return b+CLEAR<from||a-CLEAR>to
    }))
  }
}
