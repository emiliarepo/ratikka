import {touches,vehicle} from './step-aside.js'
import type {Route} from '../core/route.js'
import type {Stock,SceneryStock} from '../vehicles/stock.js'

interface Place {x:number;y:number;z:number}
interface Tram {uid:string;key:string;s:number;speed?:number;acceleration?:number;flip?:boolean;stock?:Stock|SceneryStock;parked?:boolean}
/** ring: the bell. wait: a word while the tram stands. help: the driver has waited long enough. */
export type Courteous='ring'|'wait'|'help'
interface Halt {
  key:string
  /** Where the middle of the tram has to stop, in metres along its route. */
  at:number
  waited:number
  bell:number
  /** The tram wants to go, and only the player keeps it. */
  wants:boolean
  spoken:boolean
}

// Metres between the nose and the player, and how deep in the way somebody has to be.
const SHORT=2.5,DEEP=-.15
/** The braking of a delayed tram in `Separation`, in m/s². */
const GENTLE=1
export const PATIENCE=10
// The second time within a minute, the driver has seen it before.
const AGAIN=4,FORGET=60

/**
 * Timetable trams ring and brake for a player on the track, and wait a while.
 *
 * It only shortens the free way ahead that `Separation` asks for, like a car on
 * the track does. Queues, doors and recovery stay with the one controller.
 */
export class Courtesy{
  private halts=new Map<string,Halt>()
  private last=-Infinity
  reset(){this.halts.clear()}
  /** Looks for the player ahead of each tram. Returns what the drivers do about it. */
  look(p:Place,trams:readonly Tram[],routes:Record<string,Route>,dt:number,now:number,withBike=false):Courteous|undefined{
    let does:Courteous|undefined
    const seen=new Set<string>()
    for(const t of trams){
      const route=routes[t.key],v=t.speed??0
      if(t.parked||route.vehicle==='sm5'||v<0)continue
      const range=v*v/(2*GENTLE)+v*1.4+6,mid=route.pose(t.s)
      if(Math.hypot(mid.x-p.x,mid.z-p.z)>range+30)continue
      const ahead=distance(p,route,t,range)
      if(ahead===undefined)continue
      seen.add(t.uid)
      const reach=t.s+v*v/(2*GENTLE)+.02*v
      let halt=this.halts.get(t.uid)
      if(!halt||halt.key!==t.key)this.halts.set(t.uid,halt={key:t.key,at:reach,waited:0,bell:0,wants:false,spoken:false})
      // As short as asked, but never harder than the passengers like.
      halt.at=Math.max(t.s+ahead-SHORT,Math.min(halt.at,reach))
      const stands=v<.05
      if(stands&&!halt.wants)continue
      if((halt.bell-=dt)<=0){
        halt.bell=stands?3.4:1.8
        does??='ring'
      }
      const following=withBike&&halt.wants
      halt.wants=false
      if(!stands&&!following)continue
      halt.waited+=dt
      if(stands&&!halt.spoken&&halt.waited>3){
        halt.spoken=true
        does='wait'
      }
      if(halt.waited>=(now-this.last<FORGET&&now>=this.last?AGAIN:PATIENCE)){
        halt.waited=0
        this.last=now
        return 'help'
      }
    }
    for(const uid of this.halts.keys())if(!seen.has(uid))this.halts.delete(uid)
    return does
  }
  /** Free metres ahead of a tram, as far as the player is concerned. */
  room(t:{uid?:string;key:string;s:number}){
    const halt=this.halts.get(t.uid??'')
    return halt?.key===t.key?Math.max(0,halt.at-t.s):Infinity
  }
  /** Told by the controller when a tram would move on. */
  wants(t:{uid?:string}){
    const halt=this.halts.get(t.uid??'')
    if(halt)halt.wants=true
  }
}

/** Metres a tram can go before it touches somebody who stands in its way. */
function distance(p:Place,route:Route,t:Tram,range:number){
  const {half,blocks}=vehicle(route,t)
  // Most trams near a player only pass by. Their centre line tells.
  const near=(s:number)=>{
    const q=route.pose(Math.min(route.length,s))
    return Math.hypot(q.x-p.x,q.z-p.z)
  }
  let close=false
  for(let d=0;d<=range+half&&!close;d+=3)close=near(t.s+d)<3.4
  if(!close||touches(p,blocks(0),DEEP))return
  for(let d=2;d<=range+2;d+=2)if(touches(p,blocks(d),DEEP)){
    let lo=d-2,hi=d
    for(let i=0;i<5;i++){
      const m=(lo+hi)/2
      if(touches(p,blocks(m),DEEP))hi=m
      else lo=m
    }
    return lo
  }
}
