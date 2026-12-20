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
  let level=first,phase:LiftPhase='ready',time=0
  const lengths={closing:.89,travelling:travel,opening:.93}
  function state(){
    const end=opposite(level)
    const y=phase==='travelling'?floors[level]+(floors[end]-floors[level])*ease(time/travel):floors[level]
    const clear=phase==='ready'?1:phase==='closing'?1-ease(time/lengths.closing):phase==='opening'?ease(time/lengths.opening):0
    return {phase,level,y,doors:[level===0?clear:0,level===1?clear:0] as const}
  }
  function request(floor:LiftFloor){
    if(phase!=='ready'||level===floor)return false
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
export function servedLift(floors:readonly [number,number],first:LiftFloor,travel:number,middle?:number){
  if(middle!==undefined&&!(middle>floors[1]&&middle<floors[0]))throw Error('Invalid intermediate lift landing')
  let pair:readonly [LiftStop,LiftStop]=[0,1],motion=verticalLift(floors,first,travel)
  function state(){
    const r=motion.state(),level=pair[r.level],open=r.doors[r.level]
    const target=r.phase==='closing'||r.phase==='travelling'?pair[opposite(r.level)]:level
    return {...r,level,target,doors:[level===0?open:0,level===1?open:0,level===2?open:0] as const}
  }
  function request(to:LiftStop){
    const from=state(),y=to===2?middle:floors[to]
    if(y===undefined||from.phase!=='ready'||from.level===to)return false
    const down=y<from.y
    pair=down?[from.level,to]:[to,from.level]
    const span=travel*Math.abs(from.y-y)/(floors[0]-floors[1])
    motion=verticalLift(down?[from.y,y]:[y,from.y],down?0:1,Math.max(2,span))
    return motion.request(down?1:0)
  }
  function cabin(destinations:readonly string[],to:LiftStop,apply?:boolean,prefix='',onRide?:()=>void):StationCue{
    const {phase,target,level}=state()
    if(phase==='opening')return {hint:destinations[level]+' · doors opening · wait to exit'}
    if(phase!=='ready')return {hint:(phase==='closing'?'Doors closing':'Lift moving')+' · '+destinations[target]}
    const current=motion
    function ride(stop:LiftStop){
      if(current!==motion||!request(stop))return false
      onRide?.()
      return true
    }
    const button=(stop:LiftStop)=>prefix+destinations[stop]
    const label=button(to)
    if(apply)return {label,handled:ride(to)}
    const other=middle===undefined?undefined:([0,1,2] as const).find(i=>i!==level&&i!==to)
    return {label,hint:destinations[level]+' · Step out or '+(other===undefined?'ride to the other floor':'choose a floor'),
      alternate:other===undefined?undefined:{label:button(other),action:()=>ride(other)}}
  }
  return {state,request,cabin,step:(dt:number)=>{motion.step(dt);return state()}}
}
