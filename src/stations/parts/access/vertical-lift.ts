import type {StationCue} from './walk-surface.js'

export type LiftFloor=0|1
export type LiftPhase='ready'|'closing'|'travelling'|'opening'
const ease=(t:number)=>t*t*(3-2*t)
const opposite=(f:LiftFloor):LiftFloor=>f===0?1:0

// A single car, unlike a station-wide timer. A call can move an empty car;
// possession of the actual cabin volume is required to command an occupied trip.
// Door and floor data share this clock; stopping on a deck cannot open the
// opposite landing or place a passenger there until they have ridden to it.
export function verticalLift(floors:readonly [number,number],first:LiftFloor,travel:number){
  if(!Number.isFinite(floors[0])||!Number.isFinite(floors[1])||floors[0]<=floors[1]||!Number.isFinite(travel)||travel<2)
    throw Error('Invalid two-stop public lift')
  let level=first,phase:LiftPhase='ready',time=0,hold=0
  const closing=.89,lengths={closing,travelling:travel,opening:.93}
  function state(){
    const end=opposite(level)
    const y=phase==='travelling'?floors[level]+(floors[end]-floors[level])*ease(time/travel):floors[level]
    const clear=phase==='ready'?1:phase==='closing'?1-ease(Math.max(0,time-hold)/closing):phase==='opening'?ease(time/lengths.opening):0
    return {phase,level,y,doors:[level===0?clear:0,level===1?clear:0] as const}
  }
  function request(floor:LiftFloor,wait=0){
    if(phase!=='ready'||level===floor)return false
    hold=wait;lengths.closing=wait+closing
    phase='closing';time=0;return true
  }
  function step(dt:number){
    if(!Number.isFinite(dt)||dt<0)throw Error('Invalid public lift clock')
    while(dt>1e-12&&phase!=='ready'){
      const advance=Math.min(lengths[phase]-time,dt)
      time+=advance;dt-=advance
      if(time+1e-12<lengths[phase])break
      if(phase==='travelling'){level=opposite(level);phase='opening'}
      else phase=phase==='closing'?'travelling':'ready'
      time=0
    }
    return state()
  }
  return {state,request,step}
}

export type LiftStop=LiftFloor|2
/** A landing between the two ends. Names are short, in the order top, bottom, middle. */
export interface MiddleStop {readonly y:number;readonly names:readonly [string,string,string]}
// Long enough to read the prompt and press once more.
const choosing=2.5
export function servedLift(floors:readonly [number,number],first:LiftFloor,travel:number,middle?:MiddleStop){
  if(middle&&!(middle.y>floors[1]&&middle.y<floors[0]))throw Error('Invalid intermediate lift landing')
  let pair:readonly [LiftStop,LiftStop]=[0,1],motion=verticalLift(floors,first,travel)
  function state(){
    const r=motion.state(),level=pair[r.level],open=r.doors[r.level]
    const target=r.phase==='closing'||r.phase==='travelling'?pair[opposite(r.level)]:level
    return {...r,level,target,doors:[level===0?open:0,level===1?open:0,level===2?open:0] as const}
  }
  function request(to:LiftStop,wait=0){
    const from=state(),y=to===2?middle?.y:floors[to]
    if(y===undefined||from.level===to||from.phase!=='ready'&&!undecided(from))return false
    const down=y<from.y
    pair=down?[from.level,to]:[to,from.level]
    const span=travel*Math.abs(from.y-y)/(floors[0]-floors[1])
    motion=verticalLift(down?[from.y,y]:[y,from.y],down?0:1,Math.max(2,span))
    return motion.request(down?1:0,wait)
  }
  const undecided=(s:{phase:LiftPhase;level:LiftStop;doors:readonly number[]})=>!!middle&&s.phase==='closing'&&s.doors[s.level]===1
  // With three stops the doors wait after the first press. Another press
  // swaps to the other floor, so one key reaches either in a single ride.
  function cabin(apply?:boolean,onRide?:()=>void):StationCue|undefined{
    const now=state(),{phase,level,target}=now,change=undecided(now)
    if(phase!=='ready'&&!change)return
    const next:LiftStop=!middle?level===0?1:0:level===0?2:level===2?1:0
    const to=change?([0,1,2] as const).find(f=>f!==level&&f!==target)!:next
    const handled=apply?request(to,middle?choosing:0):undefined
    if(handled)onRide?.()
    return {label:middle?(change?'Change to ':'Ride to ')+middle.names[to]:'Ride lift',handled}
  }
  return {state,request,cabin,step:(dt:number)=>{motion.step(dt);return state()}}
}
