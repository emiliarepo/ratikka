import {clamp,mix,smooth} from '../core/route.js'
import type {Season,SkyTime} from './weather.js'
import type {Turning} from './passing.js'

/* A whole year as one stream of numbers. Outside of the film of a year the game has four seasons and never asks here. Every share runs from 0
 * to 1, and at both ends it gives the very picture of the season that it belongs to. In between each leaf, blade and patch of ground changes at a
 * moment of its own, so that the eye sees a tide and not a fade. */

/** What a day of the year looks like. */
export interface Year {
  /** Days since midsummer. */
  readonly day:number
  /** How far the leaves have turned, the share of them that hangs, how large they are, and how young they look. */
  readonly turned:number
  readonly leaves:number
  readonly leafSize:number
  readonly young:number
  /** How many of them have come down, and how far autumn has got on the ground. */
  readonly fallen:number
  readonly ground:number
  /** How much of the ground is under snow, how high the banks stand, and how much of the last snowfall is untouched. */
  readonly snow:number
  readonly banks:number
  readonly fresh:number
}
/** The days of a year, and midsummer in it. */
export const DAYS=365,MIDSUMMER=Date.UTC(2025,5,21)

type Knots=readonly (readonly [day:number,value:number])[]
/** Through all knots, level at each, so that nothing ever starts with a jerk. */
export function through(knots:Knots,at:number){
  const i=knots.findIndex(([x])=>x>at)
  if(i<0)return knots[knots.length-1][1]
  if(!i)return knots[0][1]
  const [a,from]=knots[i-1],[b,to]=knots[i]
  return mix(from,to,smooth((at-a)/(b-a)))
}
const TURNED:Knots=[[70,0],[126,1],[190,1],[215,0]]
const LEAVES:Knots=[[96,1],[118,.72],[146,0],[298,0],[340,1]]
const SIZE:Knots=[[200,1],[215,.12],[300,.12],[343,1]]
const YOUNG:Knots=[[200,0],[215,1],[322,1],[358,0]]
const FALLEN:Knots=[[90,0],[144,1],[230,1],[292,0]]
const GROUND:Knots=[[80,0],[128,1],[280,1],[322,0]]
const SNOW:Knots=[[157,0],[186,1],[256,1],[292,0]]
const BANKS:Knots=[[166,0],[190,.45],[214,.72],[236,1],[256,1],[300,0]]
const FRESH:Knots=[[146,0],[160,1],[186,.8],[204,0],[214,0],[227,.7],[246,0]]

export function yearOn(day:number):Year{
  return {day,turned:through(TURNED,day),leaves:through(LEAVES,day),leafSize:through(SIZE,day),young:through(YOUNG,day),fallen:through(FALLEN,day),
    ground:through(GROUND,day),snow:through(SNOW,day),banks:through(BANKS,day),fresh:through(FRESH,day)}
}

/** The one of the four seasons for everything that knows only those. It changes where the change can hardly be seen. */
export const seasonOn=(day:number):Season=>day<100?'summer':day<172?'autumn':day<290?'winter':day<340?'spring':'summer'
const CLOUD:Knots=[[0,.3],[70,.34],[118,.62],[134,.95],[178,.95],[204,.3],[207,.3],[226,.88],[246,.4],[262,.6],[300,.34],[DAYS,.3]]
const RAIN:Knots=[[120,0],[134,.6],[148,.6],[156,0]]
const SNOWFALL:Knots=[[158,0],[168,.75],[182,.6],[192,0],[214,0],[224,.55],[236,0]]
const WET:Knots=[[112,0],[134,1],[150,.8],[172,.3],[192,.1],[256,.12],[270,.85],[284,.7],[304,0]]
const DEGREES:Knots=[[0,19],[60,18],[120,6],[150,2],[166,-3],[200,-7],[235,-6],[262,1],[300,6],[DAYS,19]]
/** The weather of a usual year: rain in November, snow before Christmas and again in February, and clear cold days in between. */
export function weatherOn(day:number):Pick<SkyTime,'weather'|'wet'|'spell'>&{turning:Turning}{
  const cloud=through(CLOUD,day),rain=through(RAIN,day),snow=through(SNOWFALL,day),fall=Math.max(rain,snow),shut=smooth((cloud-.5)/.4)
  const weather=rain>0?'rain':snow>0?'snow':shut>.5?'overcast':'clouds'
  return {weather,wet:through(WET,day),spell:{depth:0,degrees:through(DEGREES,day)},
    turning:{weather,cloud,mist:.35*fall,fall,fair:1-shut,open:1-smooth((cloud-.2)/.6),wind:.34+.3*shut,air:.0003+.0004*fall}}
}

/** Seconds of the film, and where in the year it is at some of them. It takes its time where most happens. */
export const FILM=30
const PACE=[[0,0],[1.4,18],[3.4,72],[5.2,96],[8.4,124],[10.6,146],[13.2,176],[15.4,200],[18.6,232],[20.6,256],[23.4,290],[26,318],[28.4,346],[30,DAYS]] as const
/** The slope of a curve through all of them that never turns back. */
const slopes=(()=>{
  const steps=PACE.slice(1).map(([t,d],i)=>(d-PACE[i][1])/(t-PACE[i][0]))
  return PACE.map((_,i)=>i===0||i===PACE.length-1?8:2*steps[i-1]*steps[i]/(steps[i-1]+steps[i]))
})()
/** The day of the year at a second of the film. */
export function dayAt(second:number){
  const t=clamp(second,0,FILM),i=Math.max(0,Math.min(PACE.length-2,PACE.findLastIndex(([at])=>at<=t))),[a,from]=PACE[i],[b,to]=PACE[i+1],w=b-a,k=(t-a)/w
  return from*(1+2*k)*(1-k)**2+to*k*k*(3-2*k)+w*(slopes[i]*k*(1-k)**2-slopes[i+1]*k*k*(1-k))
}

/** How much of winter and of autumn there is, for whatever can show a part of it. */
export const snowIn=({season,year}:{season?:string;year?:Year})=>year?year.snow:season==='winter'?1:0
export const autumnIn=({season,year}:{season?:string;year?:Year})=>year?year.ground:season==='autumn'?1:0
