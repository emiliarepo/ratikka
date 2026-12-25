import {finite,record} from '../../core/rc.js'
import {kmh} from '../../core/route.js'
import {NOSE} from '../signals.js'
import {ENTRY,kinds,type Kind,type Line,type Trouble} from './places.js'
export * from './places.js'

/** Seconds a tram stands without current before somebody finds a fuse. */
const FUSE=12
/** Seconds until the friend comes if the doors are open, and until they come anyway. */
const FRIEND=25,PATIENCE=60
export const LAYERS=7
/** A cake loses a layer at this acceleration in m/s², stands safely again below the other, and leans in between. */
const JOLT=1.15,LEAN=.6
/** Seconds of the same hard push that cost one more layer. */
const AGAIN=2
/** Seconds the control centre thinks before it answers, and before it calls by itself. */
const ANSWER=4,WORRY=40
/** How near a stop signal the driver can stand and call about it, and how far the bell carries, in metres. */
const AT_SIGNAL=60,EARSHOT=150

const phases=['ahead','told','on','asked','eased','over'] as const
/** Unknown to the driver, reported, going on, being looked at, nearly solved, and done. */
export type Phase=typeof phases[number]
const endings=['missed','rolled','stranded','passed','stopped','waited','left','delivered','permitted','ran'] as const
export type Ending=typeof endings[number]

/** What the control centre sees of the tram in one frame. */
export interface Seen {
  readonly leg:number
  readonly s:number
  readonly speed:number
  readonly acceleration:number
  /** The stop whose platform the tram is at, or -1. */
  readonly stop:number
  /** The driver has the doors open, or has told them to close and they have not yet. */
  readonly doors:'open'|'closing'|'shut'
  /** The bell rang, or the driver called the control centre, since the last frame. */
  readonly rang?:boolean
  readonly called?:boolean
  /** Traffic brakes the tram, not the driver. */
  readonly held?:boolean
}
interface State {
  phase:Phase
  ending?:Ending
  /** Seconds since the trouble began, and seconds of the wait that counts now. */
  time:number
  wait:number
  /** The speed for the report, in m/s: the lowest under a dead wire, the highest past a stop or a signal. */
  speed:number
  layers:number
  /** Seconds the present push has lasted. */
  push:number
  rang:boolean
}
type Rule=(state:State,trouble:Trouble,seen:Seen,dt:number,route:Line)=>void

const end=(state:State,ending:Ending)=>{state.phase='over';state.ending=ending}
const rules:Readonly<Record<Kind,Rule>>={
  wire(state,{from,to},{s,speed},dt){
    if(s>=to)return end(state,state.phase==='eased'?'stranded':'rolled')
    if(state.phase==='eased')return
    // Whoever rolls back out has current again and may have another go.
    if(s<from){state.phase='told';return}
    if(state.phase==='told')Object.assign(state,{phase:'on',wait:0,speed})
    state.speed=Math.min(state.speed,speed)
    state.wait=speed<.3?state.wait+dt:0
    if(state.wait>=FUSE)state.phase='eased'
  },
  closed(state,{stop,from,to},{s,speed,rang,stop:at,doors}){
    if(rang&&s>from-EARSHOT)state.rang=true
    if(at===stop+1&&doors==='open')return end(state,'stopped')
    if(s>=to)return end(state,'passed')
    if(s<from)return
    if(state.phase==='told')Object.assign(state,{phase:'on',speed})
    state.speed=Math.max(state.speed,speed)
  },
  friend(state,{stop,from},{s,stop:at,doors,rang},dt){
    if(state.phase==='ahead'){
      if(at===stop&&doors==='closing')state.phase='on'
      else if(s>from+30)end(state,'missed')
      return
    }
    if(rang)return end(state,'left')
    if(doors==='open'){state.phase='eased';state.wait+=dt}
    else state.phase='on'
    if(state.wait>=FRIEND||state.time>=PATIENCE)end(state,'waited')
  },
  cake(state,{stop,from,to},{s,stop:at,doors,acceleration,held},dt){
    if(state.phase==='ahead'){
      if(at===stop&&doors==='open')state.phase='on'
      else if(s>from+30)end(state,'missed')
      return
    }
    if(at===stop+2&&doors==='open'||s>to+30)return end(state,'delivered')
    const push=held?0:Math.abs(acceleration)
    if(push<LEAN)state.push=0
    else if(push>JOLT){
      if(!state.push||state.push>=AGAIN){state.layers=Math.max(0,state.layers-1);state.push=0}
      state.push+=dt
    }
  },
  signal(state,{from},{s,speed,called},dt){
    const room=from-NOSE-s
    if(room<0&&state.phase!=='eased')return end(state,'ran')
    if(state.phase==='told'&&speed<.15&&room<AT_SIGNAL)Object.assign(state,{phase:'on',wait:0})
    state.wait+=dt
    if(state.phase==='on'&&(called||state.wait>WORRY))Object.assign(state,{phase:'asked',wait:0})
    else if(state.phase==='asked'&&state.wait>ANSWER)Object.assign(state,{phase:'eased',wait:0,speed:0})
    else if(state.phase==='eased'&&room<0)state.speed=Math.max(state.speed,speed)
    if(s>from+NOSE)end(state,'permitted')
  }
}
/** These are only noticed at the stop itself. The control centre calls ahead about the others. */
const unannounced:ReadonlySet<Kind>=new Set(['friend','cake'])

/** Follows one trouble from the first call to the report. It always ends, whatever the driver does. */
export class TroubleCase{
  private state:State={phase:'ahead',time:0,wait:0,speed:0,layers:LAYERS,push:0,rang:false}
  /** `route` is the trip that the trouble is on. */
  constructor(readonly trouble:Trouble,readonly route:Line){}
  get phase(){return this.state.phase}
  get ending(){return this.state.ending}
  get layers(){return this.state.layers}
  get rang(){return this.state.rang}
  get kmh(){return Math.round(kmh(this.state.speed))}
  /** The cake is about to lose a layer. */
  leans=false
  /** There is no current for the motors now. */
  get dark(){return this.trouble.kind==='wire'&&this.phase==='on'}
  /** Somebody holds a door that should close. */
  get jammed(){return this.trouble.kind==='friend'&&this.phase==='on'}
  /** Seconds until the friend is on board, while the tram waits for them. */
  get friend(){
    const {phase,wait,time}=this.state
    return this.trouble.kind!=='friend'||phase!=='on'&&phase!=='eased'?undefined:Math.min(PATIENCE-time,phase==='eased'?FRIEND-wait:Infinity)
  }
  /** The stop that nobody has to serve. */
  get closed(){return this.trouble.kind==='closed'?{leg:this.trouble.leg,stop:this.trouble.stop+1}:undefined}

  /** Returns the new phase when something happened. */
  update(dt:number,seen:Seen):Phase|undefined{
    const {state,trouble,route}=this,before=state.phase
    if(before==='over'||seen.leg<trouble.leg)return
    this.leans=trouble.kind==='cake'&&!seen.held&&Math.abs(seen.acceleration)>LEAN
    if(seen.leg>trouble.leg)end(state,'missed')
    else if(before==='ahead'&&!unannounced.has(trouble.kind)){
      if(seen.s>=route.stops[trouble.stop].s-15)state.phase='told'
    }else{
      if(before!=='ahead')state.time+=dt
      rules[trouble.kind](state,trouble,seen,dt,route)
    }
    return state.phase===before?undefined:state.phase
  }
  /** Seconds of this frame that the trouble cost, and not the driver. */
  lost(dt:number,speed:number){
    const {phase,wait}=this.state,{kind}=this.trouble
    if(kind==='friend')return phase==='on'||phase==='eased'?dt:0
    if(kind==='wire'?phase!=='on'&&phase!=='eased':kind!=='signal'||phase!=='on'&&phase!=='asked'&&phase!=='eased')return 0
    // Whoever may go on and does not is late by themselves.
    if(phase==='eased'&&speed<.3&&(kind==='wire'||wait>5))return 0
    return dt*Math.max(0,1-speed/ENTRY)
  }
  /** Metres to where it happens, or to the end of it. */
  left(s:number){
    const {kind,from,to}=this.trouble
    return Math.max(0,(kind==='signal'?from-NOSE:this.phase==='told'?from:to)-s)
  }
  /** What the driver can do about it now. */
  offer(s:number,speed:number):'bell'|'call'|undefined{
    const {phase,trouble:{kind,from}}=this
    if(kind==='friend')return phase==='on'||phase==='eased'?'bell':undefined
    if(kind==='signal')return phase==='on'&&speed<.3?'call':undefined
    return kind==='closed'&&(phase==='told'||phase==='on')&&!this.rang&&s>from-EARSHOT?'bell':undefined
  }

  save(){return {...this.trouble,...this.state}}
  /** A damaged record ends the trouble, never the shift. */
  static restore(saved:unknown,routes:readonly (Line|undefined)[]){
    if(!record(saved))return
    const {leg,stop,from,to,time,wait,speed,layers,push,rang}=saved,kind=kinds.find(k=>k===saved.kind),phase=phases.find(p=>p===saved.phase)
    const ending=endings.find(e=>e===saved.ending),route=finite(leg)?routes[leg]:undefined
    if(!route||!finite(leg)||!finite(stop)||!finite(from)||!finite(to)||!finite(time)||!finite(wait)||!finite(speed)||!finite(layers)||
      !finite(push)||typeof rang!=='boolean'||!kind||!phase||(phase==='over')!==!!ending||!route.stops[stop+2]||from>to||to>route.last)return
    const found=new TroubleCase({kind,leg,stop,from,to},route)
    found.state={phase,time,wait,speed,layers,push,rang,...ending&&{ending}}
    return found
  }
}
