import type {TramVoice} from './frame.js'

/** Metres of the first bogie ahead of the middle of the vehicle. */
const first:Record<TramVoice,number>={x54:12.32,x34:9.65,valmet:9.6,sparakoff:3.59,sm2:22.76,sm4:23.09,sm5:32.36,sm7:47.78}
/** Where a part of a vehicle stands, its front, its middle or its end, in metres ahead of its middle. */
export const partAt=(stock:TramVoice,part:number)=>[first[stock],0,-first[stock]][part]

/** Bogies in metres ahead of the middle, and half the distance between the wheelsets of each. */
export interface Wheels {bogies:readonly number[];axle:number}
/** The hard places in the rails of a route between two others. A wheel is thrown up by the bend there times its speed. */
export interface Bed {
  visit(from:number,to:number,meet:(knock:{s:number;bend:number})=>void):void
  /** How the rails sound there, in decibels against ordinary ones. */
  laid?(s:number):{rough:number;ground:number}
  /** What wear and weather have left in them. */
  wear?(s:number):{wavy:number;filled:number;keen:number}
}

/** Follows one vehicle, and says which axle meets which hard place in each step. Every bogie hits it in turn. */
export class Axles{
  private last=NaN
  /** How hard, in m/s, and after how many seconds, for each part. */
  readonly knocks:readonly [number[],number[],number[]]=[[],[],[]]
  /** `facing` is −1 when the front looks back along the route. */
  step({bogies,axle}:Wheels,s:number,speed:number,facing:1|-1,bed?:Bed){
    const {knocks,last}=this,way=s-last,v=Math.abs(speed)
    for(const row of knocks)row.length=0
    this.last=s
    // A jump is not a ride.
    if(!bed||!(Math.abs(way)>1e-6&&Math.abs(way)<12)||v<.3)return knocks
    const front=Math.max(...bogies),reach=front+axle,places:{s:number;bend:number}[]=[]
    bed.visit(Math.min(s,last)-reach,Math.max(s,last)+reach,({s,bend})=>places.push({s,bend}))
    for(const place of places)for(const at of bogies)for(const end of [axle,-axle]){
      const u=(place.s-last-facing*(at+end))/way
      if(u>0&&u<=1)knocks[at>front/2?0:at<-front/2?2:1].push(place.bend*v,u*Math.abs(way)/v)
    }
    return knocks
  }
}
