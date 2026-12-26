import type {Group} from 'three'
import type {Point} from '../platforms/frame.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {HallAxis} from './axis.js'

/** One bank of moving stairs. */
export interface Flight {
  /** The middle of its foot. */
  readonly u:number
  readonly v:number
  readonly low:number
  readonly run:number
  readonly rise:number
  /** The way up. */
  readonly up:readonly [number,number]
  /** The middle of each belt, from the left on the way up. The first belt runs down. */
  readonly lanes:readonly number[]
  /** How far from the middle of a belt a body may stand. */
  readonly tread:number
  /** How far above or below its step a body may be, 18 cm unless the station says otherwise. */
  readonly reach?:number
}

export const pitch=1.8
export const twoLanes=[-pitch/2,pitch/2]
export const threeLanes=[-pitch,0,pitch]

/** The step under a body and how it moves, or nothing beside the stairs. */
export function movingStairs(flights:readonly (Flight&{readonly axis:HallAxis})[]){
  return ([x,y,z]:Point)=>{
    for(const {axis,u,v,low,run,rise,up:[a,b],lanes,tread,reach=.18} of flights){
      const [p,q]=axis.local(x,z),along=(p-u)*a+(q-v)*b
      if(along<0||along>run)continue
      const across=((q-v)*a-(p-u)*b)*axis.mirror
      const lane=lanes.findIndex(l=>Math.abs(across-l)<tread)
      if(lane<0)continue
      const height=low+escalatorHeight(along,run,rise)
      if(Math.abs(y-height)>reach)continue
      const speed=(lane?1:-1)*escalatorSpeed(run,rise),side=b*axis.mirror
      return {height,x:(axis.dx*a-axis.dz*side)*speed,z:(axis.dz*a+axis.dx*side)*speed}
    }
  }
}

/** The model of a flight, in the metres of its hall. */
export function flightModel({u,v,low,run,rise,up:[a,b],lanes}:Flight,quality:'light'|'high',skirt?:'glass'|'metal',mirror=1){
  const model=createEscalator({run,rise,width:lanes.length*pitch,lanes:lanes.length,quality,skirt})
  // The model of three belts has its origin between the first two.
  const inset=lanes.length===3?-pitch/2:0
  model.group.position.set(u-b*mirror*inset,low,v*mirror+a*inset)
  model.group.rotation.y=Math.atan2(-b*mirror,a)
  return model
}

/** Place the moving stair models in the same hall axes as their steps. */
export function placeFlights(group:Group,flights:readonly (Flight&{readonly axis:HallAxis})[],quality:'light'|'high'){
  const banks=flights.map(flight=>{
    const bank=flightModel(flight,quality,'metal')
    flight.axis.place(bank.group)
    group.add(bank.group)
    return bank
  })
  return {banks,belt:movingStairs(flights)}
}
