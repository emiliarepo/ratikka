import type {Day} from '../../core/calendar.js'
import {mod,smooth} from '../../core/route.js'

export interface BeatSpec<Phase extends string=string> {
  readonly phase:Phase
  readonly duration:number
}

export interface BeatState<Phase extends string=string> {
  readonly phase:Phase
  readonly index:number
  readonly elapsed:number
  readonly progress:number
  readonly eased:number
  readonly cycle:number
  readonly duration:number
}

export interface Timeline<Phase extends string=string> {
  readonly beats:readonly BeatSpec<Phase>[]
  readonly duration:number
  sample(clock:number):BeatState<Phase>
}

export function createTimeline<Phase extends string>(beats:readonly BeatSpec<Phase>[]):Timeline<Phase>{
  if(beats.length===0)throw new Error('Timeline requires at least one beat')
  let total=0
  const starts:number[]=[]
  for(const beat of beats){
    if(!(beat.duration>0))throw new Error(`Beat ${beat.phase} must have positive duration`)
    starts.push(total)
    total+=beat.duration
  }
  return {
    beats,
    duration:total,
    sample(clock:number):BeatState<Phase>{
      const cycle=mod(clock,total)
      let index=beats.length-1
      for(let i=0;i<beats.length;i++){
        if(cycle<starts[i]+beats[i].duration){
          index=i
          break
        }
      }
      const beat=beats[index]
      const elapsed=cycle-starts[index]
      const progress=Math.max(0,Math.min(1,elapsed/beat.duration))
      return {
        phase:beat.phase,
        index,
        elapsed,
        progress,
        eased:smooth(progress),
        cycle,
        duration:total
      }
    }
  }
}

export interface SetPieceGate {
  readonly seasons?:readonly string[]
  readonly weather?:readonly string[]
  readonly fromHour?:number
  readonly toHour?:number
  readonly minWind?:number
  /** False for what only rain brings out. */
  readonly dry?:boolean
}

export interface GateContext {
  readonly hour:number
  readonly season:string
  readonly weather?:string
  readonly wind?:number
  readonly day?:Day
}

export function isGateOpen(gate:SetPieceGate,ctx:GateContext):boolean{
  // No umbrella is up on a dry day, however hard it blows.
  if(gate.dry===false&&ctx.weather!=='rain')return false
  if(gate.seasons&&!gate.seasons.includes(ctx.season))return false
  if(gate.fromHour!==undefined&&gate.toHour!==undefined){
    const h=mod(ctx.hour,24)
    if(gate.fromHour<gate.toHour){
      if(h<gate.fromHour||h>=gate.toHour)return false
    } else if(gate.fromHour>gate.toHour){
      if(h<gate.fromHour&&h>=gate.toHour)return false
    }
  }
  if(gate.weather||gate.minWind!==undefined){
    const weatherOk=gate.weather?!!ctx.weather&&gate.weather.includes(ctx.weather):false
    const windOk=gate.minWind!==undefined?(ctx.wind??0)>=gate.minWind:false
    if(gate.weather&&gate.minWind!==undefined){
      if(!weatherOk&&!windOk)return false
    } else if(gate.weather&&!weatherOk){
      return false
    } else if(gate.minWind!==undefined&&!windOk){
      return false
    }
  }
  return true
}

export interface Waypoint {
  readonly x:number
  readonly z:number
}

export function interpolateWaypoints(points:readonly Waypoint[],t:number):{x:number;z:number;yaw:number}{
  if(points.length===0)return {x:0,z:0,yaw:0}
  if(points.length===1)return {x:points[0].x,z:points[0].z,yaw:0}
  const clamped=Math.max(0,Math.min(1,t))
  const scaled=clamped*(points.length-1)
  const i=Math.min(points.length-2,Math.floor(scaled))
  const u=scaled-i
  const a=points[i],b=points[i+1]
  const dx=b.x-a.x,dz=b.z-a.z
  return {
    x:a.x+dx*u,
    z:a.z+dz*u,
    yaw:Math.atan2(-dx,-dz)
  }
}

export function lerp(a:number,b:number,t:number):number{
  return a+(b-a)*t
}
