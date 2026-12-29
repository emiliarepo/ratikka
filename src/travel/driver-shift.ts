import {clamp} from '../core/route.js'
import {finite,list,numbers,record} from '../core/rc.js'
import type {DutyRun,Turns} from './duties.js'
import type {TroubleCase} from './trouble/index.js'

/** One trip of a duty. Times are clock seconds at each passenger stop. */
export interface ShiftLeg {readonly key:string;readonly line:string;readonly arrive:readonly number[];readonly depart:readonly number[]}

/** What keeps a vehicle from going on. */
export type Wait='platform'|'signal'|'traffic'

/** What any driven vehicle reports. */
export interface DrivenCar {
  /** The stop whose platform the vehicle is at, or -1 between stops. */
  stop:number
  speed:number
  doorsOpen:boolean
  harsh:boolean
  fast:boolean
  slipping:boolean
  /** Traffic, another vehicle or a signal keeps the driver from moving on. */
  held:boolean
  /** Seconds since the last frame that a trouble on the shift cost. */
  lost?:number
  /** Signals passed at stop, counted since the game was loaded. */
  signals?:number
  /** Stops that ended with a jerk, counted since the vehicle was taken over. */
  rough?:number
  /** The share of a cup that the driver has left. */
  coffee?:number
}

/** Leaving up to half a minute early or two minutes late counts as on time. */
export const EARLY=30,LATE=120

export interface ShiftResult {
  readonly score:number
  readonly onTime:readonly [number,number]
  readonly doors:readonly [number,number]
  readonly smooth:number
  readonly speed:number
  readonly excused:number
  /** Signals passed at stop. Each costs ten points. */
  readonly signals:number
  /** The share of all the coffee of the shift that arrived. */
  readonly coffee:number
}

const zero=()=>({leg:0,next:0,stand:-1,left:-1,opened:false,served:0,passed:0,timed:0,punctual:0,
  harsh:0,rough:0,braking:false,moving:0,fast:0,slip:0,signals:0,excused:0,late:0,cups:0,coffee:0,over:false})
type Tally=ReturnType<typeof zero>

/** The driver's side of a vehicle duty: which trip is next and how well it goes. */
export class DriverShift{
  private readonly t:Tally=zero()
  private seen?:number
  private jerks?:number
  /** What goes wrong, on a shift that asked for it. */
  trouble?:TroubleCase
  constructor(readonly legs:readonly ShiftLeg[],tally?:Tally){
    if(tally)Object.assign(this.t,tally)
  }
  get trip(){return this.t.leg}
  get leg(){return this.legs[this.t.leg]}
  /** The route this duty continues on after the current trip. */
  get onward():string|undefined{return this.legs[this.t.leg+1]?.key}
  get done(){return this.t.over}
  get line(){return this.legs[0].line}
  /** When to leave the stop the vehicle is at. The end of a trip has no departure. */
  get departure(){return this.t.stand<0||this.t.stand===this.leg.depart.length-1?undefined:this.leg.depart[this.t.stand]}
  /** Seconds behind the timetable that are the driver's own. Negative is early. */
  get lateness(){return this.t.late}

  /** The vehicle turned back into the next trip of its duty. */
  turn(){
    if(!this.onward)return
    const {t}=this
    this.miss(this.leg.depart.length)
    // Passengers got off across the platform, so the origin is already served.
    Object.assign(t,{leg:t.leg+1,next:0,stand:0,left:-1,opened:true})
  }
  private miss(until:number){
    // The first stop of a later trip is the terminus that was just served.
    const from=Math.max(this.t.next,this.t.leg?1:0),closed=this.trouble?.closed
    const waived=closed?.leg===this.t.leg&&closed.stop>=from&&closed.stop<until?1:0
    this.t.passed+=Math.max(0,until-from-waived)
    this.t.next=until
  }
  private judge(clock:number,due:number,from:number){
    const {t}=this,behind=clock-due
    // Waiting for others is forgiven until the driver has made it up again.
    t.excused=clamp(t.excused,0,Math.max(0,behind))
    t.late=behind-t.excused
    t.timed++
    if(t.late>=from&&t.late<=LATE)t.punctual++
  }
  observe(dt:number,clock:number,car:DrivenCar){
    const {t}=this
    if(t.over)return
    if(car.signals!==undefined){
      t.signals+=car.signals-(this.seen??car.signals)
      this.seen=car.signals
    }
    if(car.rough!==undefined){
      if(!car.held)t.rough+=Math.max(0,car.rough-(this.jerks??car.rough))
      this.jerks=car.rough
    }
    const count=this.leg.depart.length
    t.excused+=car.held?dt:car.lost??0
    if(car.harsh&&!t.braking&&!car.held&&car.speed>.2)t.harsh++
    t.braking=car.harsh
    if(car.speed>.2){
      t.moving+=dt
      if(car.fast)t.fast+=dt
      if(car.slipping)t.slip+=dt
    }
    const stop=car.stop<count?car.stop:-1
    if(stop!==t.stand){
      // Creeping along the platform is not a second departure.
      if(t.opened&&t.stand>t.left&&t.stand<count-1){
        this.judge(clock,this.leg.depart[t.stand],-EARLY)
        t.left=t.stand
      }
      t.stand=stop
      t.opened=false
    }
    if(stop<0||t.opened||!car.doorsOpen)return
    t.opened=true
    if(stop<t.next)return
    this.miss(stop)
    t.next=stop+1
    if(stop||!t.leg)t.served++
    if(stop!==count-1)return
    // A terminus has no departure to judge, only the arrival. Early is fine.
    this.judge(clock,this.leg.arrive[stop],-Infinity)
    t.cups++
    t.coffee+=car.coffee??1
    if(!this.onward)t.over=true
  }
  result():ShiftResult{
    const {t}=this,stops=t.served+t.passed
    const share=(part:number,all:number)=>all?part/all:0
    const onTime=share(t.punctual,t.timed),doors=share(t.served,stops)
    const smooth=stops?clamp(1-(t.harsh*1.5+t.slip*.2+t.rough*.3)/stops,0,1):0
    const speed=t.moving?clamp(1-2*t.fast/t.moving,0,1):0
    return {score:Math.max(0,Math.round(40*onTime+25*smooth+20*doors+15*speed)-10*t.signals),onTime:[t.punctual,t.timed],doors:[t.served,stops],
      smooth:Math.round(100*smooth),speed:Math.round(100*speed),excused:Math.round(t.excused),signals:t.signals,coffee:t.cups?t.coffee/t.cups:1}
  }
  save(){return {legs:this.legs,tally:{...this.t},...this.trouble&&{trouble:this.trouble.save()}}}
  /** A damaged or older record ends the shift, never the trip. */
  static restore(saved:unknown){
    if(!record(saved)||!list(saved.legs)||!saved.legs.length||!record(saved.tally))return null
    const legs:ShiftLeg[]=[]
    for(const leg of saved.legs){
      if(!record(leg)||typeof leg.key!=='string'||typeof leg.line!=='string'||!numbers(leg.arrive)||
        !numbers(leg.depart)||leg.arrive.length<2||leg.depart.length!==leg.arrive.length)return null
      legs.push({key:leg.key,line:leg.line,arrive:leg.arrive,depart:leg.depart})
    }
    const tally=zero(),source=saved.tally
    for(const key of Object.keys(tally) as (keyof Tally)[]){
      const value=source[key]
      if(typeof value!==typeof tally[key]||typeof value==='number'&&!finite(value))return null
      Object.assign(tally,{[key]:value})
    }
    return Number.isInteger(tally.leg)&&tally.leg>=0&&tally.leg<legs.length?new DriverShift(legs,tally):null
  }
}

/** Trips in the shifts on offer. A single long trip, such as the Ring Rail, is a shift too. */
export const shiftLengths=[1,2,4] as const

export function dutyLegs(run:DutyRun,offset:number,count:number,routes:Record<string,{line?:string;serviceCount:number}>){
  const legs:ShiftLeg[]=[]
  for(let r:DutyRun|undefined=run;r&&legs.length<count;r=r.next){
    const {line,serviceCount}=routes[r.key],times=(row:readonly number[])=>row.slice(0,serviceCount).map(s=>Math.round(s+offset))
    legs.push({key:r.key,line:line??r.key,arrive:times(r.arrive),depart:times(r.depart)})
  }
  return legs
}

/** The next vehicle that starts here and still has enough trips ahead of it. */
export function nextDuty(departures:readonly {run:DutyRun;offset:number}[],count:number,turns:Turns){
  return departures.find(({run})=>{
    for(let i=1;i<count;i++){
      if(run.ends||!run.next||!turns[run.key])return false
      run=run.next
    }
    return true
  })
}
