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
