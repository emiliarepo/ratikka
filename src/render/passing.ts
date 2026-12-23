import {mix,smooth} from '../core/route.js'
import type {SkyTime,Weather} from './weather.js'

/** The sky of a shower that passes over: what the tables of the weathers would say, but moving. */
export interface Passing {
  cloud:number
  mist:number
  /** How hard it rains, from 0 to 1. */
  fall:number
}
const CLOUD:Partial<Record<Weather,number>>={clouds:.59,overcast:.934}
/** Seconds into the shower. The clouds gather first, and the sky keeps a gap for the sun after it. */
const GATHER=240,RAIN=[190,330],EASE=[500,620],BREAK=[540,860],REST=[1320,1680]
/** How long one shower takes, with its clouds before and its sun after. */
export const SHOWER=REST[1]
/** One in five trips, and later one in five hours of the same trip. */
const CHANCE=.2,AGAIN=3600
/** Longer than this between two moments is a jump, not a wait. */
const JUMP=600

const ramp=(t:number,[from,to]:number[])=>smooth((t-from)/(to-from))

/** The sky at a moment of a shower that starts and ends at the player's own sky. */
export function passingSky(seconds:number,chosen:Weather):Passing&{weather:Weather}|undefined{
  const own=CLOUD[chosen]
  if(own===undefined||!(seconds>=0&&seconds<SHOWER))return
  const gather=ramp(seconds,[0,GATHER]),clearing=ramp(seconds,BREAK),rest=ramp(seconds,REST)
  const cloud=mix(mix(mix(own,1,gather),.46,clearing),own,rest)
  const fall=ramp(seconds,RAIN)*(1-ramp(seconds,EASE))
  return {cloud,fall,mist:.42*ramp(seconds,[GATHER/2,RAIN[1]])*(1-clearing),
    weather:fall>0?'rain':cloud>.8?'overcast':'clouds'}
}

/**
 * Now and then a shower passes over a trip and leaves wet stone in the sun.
 *
 * It only visits a sky of clouds that the player picked. A picked rain stays,
 * and a sky that follows Helsinki never invents weather.
 */
export function createPassing(random:()=>number=Math.random){
  let at=-Infinity,next=0,chosen=''
  const roll=()=>{
    at=random()<passing.chance?-(180+720*random()):-Infinity
    next=AGAIN
  }
  const passing={
    chance:CHANCE,
    step(seconds:number,{weather,season,live}:Pick<SkyTime,'weather'|'season'>&{live?:boolean}){
      const sky=`${weather} ${season} ${!!live}`
      if(sky!==chosen||!(seconds>=0&&seconds<JUMP)){
        // The player's word goes at once.
        chosen=sky
        roll()
      }
      if(live||season==='winter'||CLOUD[weather]===undefined)return
      at+=seconds
      next-=seconds
      if(next<=0&&!(at<SHOWER&&at>-Infinity))roll()
      return passingSky(at,weather)
    },
    /** Another trip, another sky. */
    reset(){chosen=''},
    /** Starts the shower now, as at a given second of it, for pictures. */
    begin(seconds=0){at=seconds}
  }
  return passing
}
