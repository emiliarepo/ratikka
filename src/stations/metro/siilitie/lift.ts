import type {Point} from '../../parts/platforms/frame.js'
import {siiliWorld,siiliThresholds,siiliUpper,type SiiliLevels} from './survey.js'

type Level='street'|'hall'
type Phase='idle'|'closing'|'moving'|'opening'

const closeSeconds=.94,openSeconds=.92, speed=1.16
const {shaft}=siiliUpper
const clamp=(x:number)=>Math.min(1,Math.max(0,x))
const alternate=(level:Level):Level=>level==='street'?'hall':'street'

// Public chamber is fixed in plan. The door axes on the two levels
// are perpendicular. The actual lower lift recess is not a stair or
// a remote replacement for A.
export const siiliLiftCar={
  x:shaft.s-.354,z:shaft.z,ySpan:2.47,
  lowerThreshold:siiliThresholds.b.s-.23,
  upperThreshold:shaft.z+shaft.width/2+.065,
} as const

export function siiliLiftAccess(level:Level,levels:SiiliLevels,progress:number):Point{
  const {x,z,lowerThreshold,upperThreshold}=siiliLiftCar
  const t=clamp(progress)
  if(level==='street')
    return siiliWorld([lowerThreshold+.26+(x-lowerThreshold-.26)*t,levels.b,z])
  return siiliWorld([x,levels.platform,upperThreshold+.54+(z-upperThreshold-.54)*t])
}

/**
 * A public lift's motion in isolation. Use the same height and door
 * opening for the car, the carried eye's Y, and the walk surface. Callers must preserve
 * the admitted walker's real XZ, bearing and pitch. Being in
 * the lift or clicking a destination alone never moves the player's
 * horizontal pose. Street callers in the integration must first be
 * admitted into the cabin and show the matched hall opening.
 */
export function siiliLiftMotion(levels:SiiliLevels,initial:Level='street'){
  if(!Number.isFinite(levels.platform-levels.b)||levels.platform<=levels.b)throw Error('Siilitie lift levels')
  const rise=levels.platform-levels.b,travel=1.5*rise/speed
  let station:Level=initial,phase:Phase='idle',time=0,carrying=false
  const floor=(l:Level)=>l==='street'?levels.b:levels.platform
  function state(){
    const t=clamp(time/travel),moving=t*t*(3-2*t)
    const target=alternate(station)
    const y=phase==='moving'?floor(station)+(floor(target)-floor(station))*moving:floor(station)
    const clear=phase==='idle'?1:phase==='closing'?1-clamp(time/closeSeconds):phase==='opening'?clamp(time/openSeconds):0
    const car=siiliWorld([siiliLiftCar.x,y,siiliLiftCar.z])
    return {phase,y,level:phase==='moving'?undefined:station,available:phase==='idle'?station:undefined,
      doors:{street:station==='street'?clear:0,hall:station==='hall'?clear:0},
      car,passengerY:carrying?car[1]:undefined}
  }
  function dispatch(to:Level,carry:boolean){
    if(phase!=='idle'||to!==alternate(station)||carrying)return false
    carrying=carry;phase='closing';time=0
    return true
  }
  // Standing at the landing can summon an EMPTY car. Only an explicit,
  // admitted ride is allowed to supply a new world pose for the passenger.
  const summon=(to:Level)=>dispatch(to,false)
  const ride=(to:Level,aboard:boolean)=>aboard===true&&dispatch(to,true)
  const leave=()=>{if(phase!=='idle'||!carrying)return false;carrying=false;return true}
  function step(dt:number){
    if(!Number.isFinite(dt)||dt<0)throw Error('Siilitie lift clock')
    for(let i=0;i<4&&dt>0&&phase!=='idle';i++){
      const length=phase==='moving'?travel:phase==='opening'?openSeconds:closeSeconds
      const next=Math.min(length-time,dt)
      time+=next;dt-=next
      if(time+1e-12<length)break
      if(phase==='moving')station=alternate(station)
      phase=phase==='closing'?'moving':phase==='moving'?'opening':'idle'
      time=0
    }
    return state()
  }
  return {state,step,summon,ride,leave}
}
