import type {TramVoice} from './frame.js'

/** Metres of the bogies from the middle of the vehicle, for its front, its middle and its end. */
const bogies:Record<TramVoice,readonly (readonly number[])[]>={
  x54:[[12.32],[5.63,-5.63],[-12.32]],
  x34:[[9.65],[2.5,-2.5],[-9.65]],
  valmet:[[9.6],[3.2,-3.2],[-9.6]],
  sparakoff:[[3.59],[],[-3.59]],
  sm2:[[22.76],[3.86,-3.86],[-22.76]],
  sm4:[[23.09],[4.09,-4.09],[-23.09]],
  sm5:[[32.36],[17.55,0,-17.55],[-32.36]],
  sm7:[[47.78,28.96],[22.5,3.24,-3.24,-22.5],[-28.96,-47.78]],
}
/** Half the distance between the wheelsets of a bogie. */
const BASE=.9
/** Where a part of a vehicle stands, in metres ahead of its middle. */
export const partAt=(stock:TramVoice,part:number)=>[bogies[stock][0][0],0,-bogies[stock][0][0]][part]

/** The hard places in the rails of a route between two others. A wheel is thrown up by the bend there times its speed. */
export interface Bed {visit(from:number,to:number,meet:(knock:{s:number;bend:number})=>void):void}

/** Follows one vehicle, and says which axle meets which hard place in each step. Every bogie hits it in turn. */
export class Axles{
  private last=NaN
  /** How hard, in m/s, and after how many seconds, for each part. */
  readonly knocks:readonly [number[],number[],number[]]=[[],[],[]]
  /** `facing` is −1 when the front looks back along the route. */
  step(stock:TramVoice,s:number,speed:number,facing:1|-1,bed?:Bed){
    const {knocks,last}=this,way=s-last,v=Math.abs(speed)
    for(const row of knocks)row.length=0
    this.last=s
    // A jump is not a ride.
    if(!bed||!(Math.abs(way)>1e-6&&Math.abs(way)<12)||v<.3)return knocks
    const reach=Math.max(...bogies[stock][0])+BASE,places:{s:number;bend:number}[]=[]
    bed.visit(Math.min(s,last)-reach,Math.max(s,last)+reach,({s,bend})=>places.push({s,bend}))
    for(const place of places)for(const [part,row] of bogies[stock].entries())for(const at of row)for(const base of [BASE,-BASE]){
      const u=(place.s-last-facing*(at+base))/way
      if(u>0&&u<=1)knocks[part].push(place.bend*v,u*Math.abs(way)/v)
    }
    return knocks
  }
}
