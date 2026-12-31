import {USUAL} from '../core/nights.js'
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
  /** How many of those have rotted, been swept up or lie below the snow. None of them is there again in spring. */
  readonly gone:number
  /** How much of the ground is under snow, how high the banks stand, and how much of the last snowfall is untouched. */
  readonly snow:number
  readonly banks:number
  readonly fresh:number
  /** How much of the sand and the flat dark grass of March there is, and how long the icicles are. */
  readonly march:number
  readonly ice:number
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
const LEAVES:Knots=[[100,1],[122,.72],[146,0],[298,0],[340,1]]
const SIZE:Knots=[[200,1],[215,.12],[300,.12],[341,1]]
const YOUNG:Knots=[[200,0],[215,1],[322,1],[349,0]]
const FALLEN:Knots=[[88,0],[146,1],[300,1],[322,0]]
const GROUND:Knots=[[80,0],[128,1],[150,1],[204,0]]
const GONE:Knots=[[128,0],[158,.4],[186,1],[325,1],[350,0]]
const SNOW:Knots=[[157,0],[186,1],[250,1],[296,0]]
const BANKS:Knots=[[166,0],[190,.45],[214,.72],[236,1],[256,1],[304,0]]
const MARCH:Knots=[[236,0],[268,1],[298,1],[330,0]]
const ICE:Knots=[[186,0],[214,.6],[246,1],[262,1],[290,0]]
const FRESH:Knots=[[146,0],[160,1],[186,.8],[204,0],[214,0],[227,.7],[246,0]]

export function yearOn(day:number):Year{
  return {day,turned:through(TURNED,day),leaves:through(LEAVES,day),leafSize:through(SIZE,day),young:through(YOUNG,day),fallen:through(FALLEN,day),
    ground:through(GROUND,day),gone:through(GONE,day),snow:through(SNOW,day),banks:through(BANKS,day),fresh:through(FRESH,day),march:through(MARCH,day),ice:through(ICE,day)}
}

const BIRDS:Knots=[[0,.75],[40,.4],[78,0],[272,0],[312,.7],[338,1],[DAYS,.75]]
/** How many birds sing on a day. */
export const birdsOn=(day:number)=>through(BIRDS,day)

/** The one of the four seasons for everything that knows only those. It changes where the change can hardly be seen. */
export const seasonOn=(day:number):Season=>day<100?'summer':day<172?'autumn':day<290?'winter':day<340?'spring':'summer'
const DEGREES:Knots=[[0,19],[60,18],[120,6],[150,2],[166,-3],[200,-7],[235,-6],[262,1],[300,6],[DAYS,19]]

/** Seconds of the film, and where in the year it is at some of them. It takes its time where most happens. */
export const FILM=30
const PACE:Knots=[[0,0],[1,7],[3.6,32],[5.3,72],[6.9,92],[8.5,110],[10.1,128],[12.9,147],[13.5,157],[16.5,186],[19.8,206],[21.3,222],[22.5,240],[23.7,268],[25.7,298],[27,320],[28.4,341],[29.1,352],[FILM,DAYS]]
/** Seconds at which a day and a night go by, and how far such a round of 24 hours has got. It lingers in the evening, while windows are lit. */
const NIGHTS=[.9,10.2,16.5],ROUND:Knots=[[0,0],[1.35,6],[2.6,10.5],[3.9,24]]
/** A curve through all knots that never turns back, and its slope at both ends. */
function flow(knots:Knots,end:number){
  const steps=knots.slice(1).map(([t,d],i)=>(d-knots[i][1])/(t-knots[i][0]))
  const slopes=knots.map((_,i)=>i===0||i===knots.length-1?end:2*steps[i-1]*steps[i]/(steps[i-1]+steps[i]))
  return (at:number)=>{
    const t=clamp(at,knots[0][0],knots[knots.length-1][0]),i=Math.max(0,Math.min(knots.length-2,knots.findLastIndex(([x])=>x<=t))),[a,from]=knots[i],[b,to]=knots[i+1],w=b-a,k=(t-a)/w
    return from*(1+2*k)*(1-k)**2+to*k*k*(3-2*k)+w*(slopes[i]*k*(1-k)**2-slopes[i+1]*k*k*(1-k))
  }
}
/** The day of the year at a second of the film. */
export const dayAt=flow(PACE,8)
const round=flow(ROUND,0)
/** Hours that the clock is ahead of the usual hour of the film, from 0 to 24 in each of its nights. */
export function hoursAt(second:number){
  const from=NIGHTS.findLast(at=>second>=at)
  return from===undefined?0:round(second-from)%24
}

// The sky follows the seconds of the film, as it may never clear or close in less than two of them.
const CLOUD:Knots=[[0,.3],[5.4,.32],[7.8,.36],[10.2,.95],[16,.95],[18.6,.24],[20.4,.26],[22.4,.88],[23.2,.88],[25.6,.34],[FILM,.3]]
const RAIN:Knots=[[9.8,0],[11.3,.65],[12.2,.6],[13.4,0]]
const SNOWFALL:Knots=[[13.4,0],[14.4,.75],[15.8,.6],[17.2,0],[21,0],[21.8,.5],[22.8,0]]
const WET:Knots=[[9.8,0],[11.4,1],[13.6,.85],[15.6,.3],[17,.1],[22.6,.1],[23.8,.85],[24.9,.6],[26.2,0]]
/** The northern lights of one night, very faint. */
const LIGHTS:Knots=[[17.4,0],[18.4,.3],[18.9,.3],[19.6,0]]
/** The weather of a usual year: rain in October, snow before Christmas and again in February, and clear cold days in between. */
export function weatherAt(second:number):Pick<SkyTime,'weather'|'wet'|'spell'|'aloft'>&{turning:Turning}{
  const cloud=through(CLOUD,second),rain=through(RAIN,second),snow=through(SNOWFALL,second),fall=Math.max(rain,snow),shut=smooth((cloud-.4)/.52)
  const weather=rain>0?'rain':snow>0?'snow':shut>.5?'overcast':'clouds'
  return {weather,wet:through(WET,second),spell:{depth:0,degrees:through(DEGREES,dayAt(second))},aloft:{year:USUAL,lights:through(LIGHTS,second),near:.25,fold:.8,rays:.4,crown:0,patches:0,silver:0,age:170+second*5,seed:4},
    turning:{weather,cloud,mist:.35*fall,fall,fair:1-shut,open:1-smooth((cloud-.2)/.7),wind:.34+.3*shut,air:.0003+.0004*fall}}
}

/** How much of winter and of autumn there is, for whatever can show a part of it. */
export const snowIn=({season,year}:{season?:string;year?:Year})=>year?year.snow:season==='winter'?1:0
export const autumnIn=({season,year}:{season?:string;year?:Year})=>year?year.ground:season==='autumn'?1:0
