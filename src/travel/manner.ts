// Every driver has a manner: how hard they brake, how long they hold the doors, when they ring.
// A tram of the timetable can be driven in a manner that was noted before. It stays an ordinary tram:
// only its times and speeds differ, so signals, crossings and the trams around it see nothing new.
import {finite,list,numbers,record} from '../core/rc.js'
import {berth,clamp,type Route} from '../core/route.js'
import {supportsValmet,type Stock} from '../vehicles/stock.js'
import {Cab} from './drive.js'
import type {DutyRun} from './duties.js'
import type {RunningChart,RunSection} from './service.js'
import type {Session} from './session.js'

/** One stop, and the way from there to the next one. */
export interface Call {
  stop:number
  /** Seconds that the tram stood there, and how many of its delay it had when it left. */
  stand:number
  late:number
  /** The speed every half second on the way to the next stop, one letter each. Empty if it did not call there. */
  way:string
  /** Metres from the stop at which the driver rang. */
  bells:number[]
}
export interface Manner {key:string;stock:Stock;number:number;calls:Call[]}

/** Seconds between two notes of the speed, and the letter for a standing tram. */
const EVERY=.5,ZERO=40
/** Rides that are kept, legs that make one, and bells noted on each leg. */
const KEPT=3,LEGS=3,BELLS=8
/** The longest stand and the longest delay that anybody repeats, in seconds. */
const STAND=90,DELAY=180
/** Seconds of play before this can happen, how often it does, how long somebody has waited, and between two looks. */
const EARLIEST=300,ODDS=.25,WAITED=8,LOOK=2
/** How far a tram, and the stop where it first takes its time, are from whoever waits, in metres. */
const TRAM=400,STOP=250
/** How close somebody has to be to mind, and harder than the timetable ever brakes, in m/s². */
const NEAR=14,ROUGH=1.12

const letters=/^[(-ħ]*$/
const count=(v:unknown):v is number=>finite(v)&&Number.isInteger(v)&&v>=0
function isCall(c:unknown):c is Call{
  return record(c)&&count(c.stop)&&finite(c.stand)&&finite(c.late)&&typeof c.way==='string'&&letters.test(c.way)&&numbers(c.bells)
}
export function mannersFrom(saved:unknown):Manner[]{
  return list(saved)?saved.filter((m):m is Manner=>record(m)&&typeof m.key==='string'&&(m.stock==='x54'||m.stock==='x34'||m.stock==='valmet')&&
    count(m.number)&&list(m.calls)&&m.calls.every(isCall)).slice(0,KEPT):[]
}

/** The noted speed by the share of the way. */
export function speeds(way:string){
  const v=[0,...Array.from(way,c=>(c.charCodeAt(0)-ZERO)/10),0],at=[0]
  for(let i=1;i<v.length;i++)at.push(at[i-1]+(v[i-1]+v[i])/2)
  const all=at[at.length-1]
  let i=1
  return (share:number)=>{
    const d=share*all
    if(d<at[i-1])i=1
    while(i<at.length-1&&at[i]<d)i++
    const long=at[i]-at[i-1]
    // Between two notes the brake or the motor holds still.
    return Math.sqrt(v[i-1]**2+(v[i]**2-v[i-1]**2)*(long?clamp((d-at[i-1])/long,0,1):1))
  }
}

export interface Timing {arrive:number[];depart:number[];driven:(RunSection|undefined)[];stands:(number|undefined)[]}
/** The times of a run whose driver has this manner from the given stop on. It is never early, never faster than the
 * track allows, and on time again before its last leg, so that nothing changes for its next trip. */
export function timing({route,legs}:RunningChart,run:DutyRun,manner:Manner,from:number):Timing{
  const arrive=[...run.arrive],depart=[...run.depart],end=legs.length-1
  const driven:Timing['driven']=[],stands:Timing['stands']=[],calls=new Map(manner.calls.map(c=>[c.stop,c]))
  const least=(i:number)=>i===route.serviceCount-1?38:14
  const latest=[...depart]
  for(let i=end-1;i>=from;i--)latest[i]=latest[i+1]-least(i+1)-legs[i].minimum
  for(let i=from;i<end;i++){
    const call=calls.get(i),stand=clamp(call?.stand??0,least(i),STAND)
    const wanted=Math.max(arrive[i]+stand,depart[i]+(i===from?clamp(call?.late??0,0,DELAY):0))
    depart[i]=Math.max(arrive[i]+least(i),Math.min(wanted,latest[i]))
    if(call)stands[i]=Math.min(stand,depart[i]-arrive[i])
    const own=call?.way?legs[i].drivenAt(route,speeds(call.way)):undefined
    if(own&&depart[i]+own.minimum+least(i+1)<=latest[i+1]){
      driven[i]=own
      arrive[i+1]=depart[i]+own.minimum
    }else{
      const {minimum}=legs[i]
      arrive[i+1]=Math.max(depart[i]+minimum,Math.min(arrive[i+1],depart[i]+minimum*1.5))
    }
  }
  return {arrive,depart,driven,stands}
}

/** Notes how the player drives a tram. */
class Notes{
  private ride?:Manner
  private standing?:Call
  private going?:{call:Call;from:number;clock:number;way:string}
  private bell?:number
  /** `done` hears of each leg that was finished. */
  constructor(private readonly done:(ride:Manner)=>void){}
  note(dt:number,g:Session){
    const {train:cab,route,key,stock,number}=g,rang=g.lastBellTime!==this.bell
    this.bell=g.lastBellTime
    if(g.mode!=='drive'||!(cab instanceof Cab)||g.work||route.vehicle==='sm5'||stock!=='x54'&&stock!=='x34'&&stock!=='valmet'){
      this.ride=this.standing=this.going=undefined
      return
    }
    if(this.ride?.key!==key||this.ride.number!==number){
      this.ride={key,stock,number,calls:[]}
      this.standing=this.going=undefined
    }
    const {calls}=this.ride,v=Math.abs(cab.speed),{going}=this
    if(cab.direction<0&&v>.3)this.standing=this.going=undefined
    else if(v<.05){
      const stop=cab.open?cab.stop:-1
      if(stop>=0&&stop<route.serviceCount&&this.standing?.stop!==stop){
        this.going=undefined
        if(going?.call.stop===stop){
          // It only moved up along the platform.
          this.standing=going.call
          calls.pop()
        }else{
          this.standing={stop,stand:0,late:0,way:'',bells:[]}
          if(going?.call.stop===stop-1){
            going.call.way=going.way
            if(calls.filter(c=>c.way).length>=LEGS)this.done(this.ride)
          }
        }
      }
      if(this.standing)this.standing.stand+=dt
    }else if(this.standing&&!cab.open){
      const call=this.standing,{duty}=g,due=duty?.leg.key===key?duty.leg.depart[call.stop]:undefined
      if(due!==undefined){
        // Who waits for the timetable does not hold the doors.
        call.late=Math.round(g.clock-due)
        call.stand=Math.min(call.stand,14+Math.max(0,call.late))
      }
      call.stand=Math.round(call.stand)
      calls.push(call)
      this.going={call,from:route.stops[call.stop].s,clock:0,way:''}
      this.standing=undefined
    }
    const now=this.going
    if(now&&v>=.05){
      now.clock+=dt
      while(now.clock>=EVERY){
        now.clock-=EVERY
        now.way+=String.fromCharCode(ZERO+Math.round(v*10))
      }
    }
    const call=now?.call??this.standing
    if(rang&&call&&call.bells.length<BELLS)call.bells.push(now?Math.max(0,Math.round(cab.s-now.from)):0)
  }
}

interface Driven {run:DutyRun;uid:string;offset:number;/** Its times before. */was:Pick<DutyRun,'arrive'|'depart'>;bells:number[];s:number;stood:number;slow:number;minded:boolean}
/** Let the driver of one departure have this manner, if nobody can see the change. `index` is where somebody waits. */
export function drivenBy(g:Session,manner:Manner,run:DutyRun,offset:number,index:number):Driven|undefined{
  const {table,separation}=g,route:Route=g.routes[run.key],chart=table.charts[run.key],uid=run.vehicle??run.uid
  if(run.key!==manner.key||run.absent||run.live||run.through||run.driven||run.restaurant||uid===g.controlled||uid===g.displaced||
    uid===g.assignment?.uid||separation.staged.has(uid)||manner.stock!=='x54'&&(run.flip||!supportsValmet(run.key,g.routes,table.turns)))return
  const local=separation.held.get(uid)?.local??g.clock-offset
  let from=1
  while(from<run.arrive.length&&run.arrive[from]<=local)from++
  if(from>=index)return
  const eye=g.pose,far=(s:number,metres:number)=>{const p=route.pose(s);return Math.hypot(p.x-eye.x,p.z-eye.z)>metres}
  if(!far(route.stops[from].s,STOP))return
  const now=g.traffic.find(t=>t.uid===uid)
  if(now){
    const p=g.routes[now.key].pose(now.s)
    if(Math.hypot(p.x-eye.x,p.z-eye.z)<TRAM)return
  }
  const was={arrive:run.arrive,depart:run.depart}
  Object.assign(run,timing(chart,run,manner,from))
  const body={stock:manner.stock,number:manner.number}
  for(let r:DutyRun|undefined=run;r&&(body.stock==='x54'||!r.flip);r=r.next)r.body=body
  table.changed(run)
  return {run,uid,offset,was,bells:manner.calls.filter(c=>c.stop>=from).flatMap(c=>c.bells.map(b=>route.stops[c.stop].s+b)).sort((a,b)=>a-b),
    s:-Infinity,stood:0,slow:0,minded:false}
}

export interface Shelf {read():unknown;write(rides:readonly Manner[]):void}
/** Notes the manner of the player, and now and then lets somebody else drive like that. */
export class Manners{
  private readonly rides:Manner[]
  private readonly notes:Notes
  private played=0
  private waited=0
  private look=0
  private luck?:boolean
  private other?:Driven
  /** Somebody beside that tram, or in it, has seen this before. */
  onSigh?:()=>void
  /** The driver of the tram that the player is in rings. */
  onBell?:()=>void
  constructor(private readonly shelf:Shelf,private readonly random:()=>number=Math.random){
    this.rides=mannersFrom(shelf.read())
    this.notes=new Notes(ride=>{
      const {rides}=this
      if(rides[0]!==ride)rides.unshift(ride)
      rides.length=Math.min(rides.length,KEPT)
      shelf.write(rides)
    })
  }
  update(dt:number,g:Session){
    this.notes.note(dt,g)
    this.played+=dt
    if(this.other)this.watch(dt,g,this.other)
    else if(this.luck!==false)this.wait(dt,g)
  }
  private wait(dt:number,g:Session){
    if(this.played<EARLIEST||!g.walking||!this.rides.length||(this.look+=dt)<LOOK)return
    this.look=0
    const here=g.nearby(11)
    if(!here){this.waited=0;return}
    this.waited+=LOOK
    if(this.waited<WAITED)return
    const code=berth(g.routes[here.key],here.stop)
    if(!code)return
    for(const ride of this.rides){
      const route=g.routes[ride.key],index=route?.stops.findIndex(stop=>berth(route,stop)===code)??-1
      // Only a way that ends here is worth the wait.
      if(index<2||!ride.calls.some(c=>c.way&&c.stop===index-1))continue
      this.luck??=this.random()<ODDS
      if(!this.luck)return
      for(const {run,offset} of g.table.next(ride.key,index,g.clock,4,code)){
        this.other=drivenBy(g,ride,run,offset,index)
        if(this.other)return
      }
    }
  }
  /** Follow that tram to the end of its trip. */
  private watch(dt:number,g:Session,o:Driven){
    const {run}=o,aboard=g.ride?.run===run,t=aboard?g.train:g.traffic.find(t=>t.uid===o.uid&&t.run===run)
    if(!t){
      // Before it has set out it is still another trip of the same tram.
      if(g.clock-o.offset<run.arrive[0]+60&&o.s===-Infinity&&g.clock>=run.arrive[0]+o.offset-3600)return
      Object.assign(run,o.was)
      delete run.driven
      delete run.stands
      g.table.changed(run)
      this.other=undefined
      this.luck=false
      return
    }
    while(o.bells.length&&o.bells[0]<=t.s){
      if(o.bells.shift()!>=o.s&&o.s>-Infinity){
        if(aboard)this.onBell?.()
        else g.rang=o.uid
      }
    }
    o.s=t.s
    if(o.minded)return
    const stop=t.stop??-1,held=stop>=0&&(run.stands?.[stop]??0)>=30
    o.stood=held&&t.doors===1?o.stood+dt:0
    if((t.acceleration??0)<-ROUGH&&t.speed<4)o.slow=1.4
    else if(o.slow>0&&t.speed<.05)o.slow-=dt
    if(!(o.stood>22||o.slow<0))return
    const p=g.pose,q=g.routes[run.key].nearest(p.x,p.z,t.s-20,t.s+20)
    if(!aboard&&(!g.walking||q.distance>NEAR||Math.abs(q.y-p.y)>3)){
      o.slow=0
      return
    }
    o.minded=true
    this.onSigh?.()
  }
}
