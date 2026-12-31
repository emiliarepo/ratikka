import {mix,smooth} from '../core/route.js'
import type {SkyTime,Weather} from './weather.js'

/** What a weather looks like, in numbers that can move from one to another. */
export interface Look {
  cloud:number
  mist:number
  /** How hard it rains or snows, from 0 to 1. */
  fall:number
  /** How much of the high sun gets through, and how much of the deep blue of a clear day. */
  fair:number
  open:number
  wind:number
  /** How far lamps reach into the air at night. */
  air:number
}
/** A sky between two weathers, and the one that it should count as. */
export interface Turning extends Look {weather:Weather}
export const LOOKS:Readonly<Record<Weather,Readonly<Look>>>={
  clear:{cloud:.23,mist:0,fall:0,fair:1,open:1,wind:.30,air:.0003},
  clouds:{cloud:.59,mist:0,fall:0,fair:1,open:0,wind:.48,air:.0003},
  overcast:{cloud:.934,mist:0,fall:0,fair:0,open:0,wind:.56,air:.0003},
  mist:{cloud:.58,mist:.94,fall:0,fair:0,open:0,wind:.24,air:.0011},
  rain:{cloud:1,mist:.49,fall:1,fair:0,open:0,wind:.86,air:.0007},
  snow:{cloud:.94,mist:.6,fall:1,fair:0,open:0,wind:.78,air:.0007}
}
/** Seconds into the shower. The clouds gather first, and the sky keeps a gap for the sun after it. */
const GATHER=240,RAIN=[190,330],EASE=[500,620],BREAK=[540,860],REST=[1320,1680]
/** How long one shower takes, with its clouds before and its sun after. */
export const SHOWER=REST[1]
/** How long the sky takes to follow a real change of the weather. */
export const TURN=300
/** One in five trips, and later one in five hours of the same trip. */
const CHANCE=.2,AGAIN=3600
/** Metres a second at which a front comes in, and how long before its shower one sees it over the roofs. */
const COMES=13,SIGHTED=1800
/** Longer than this between two moments is a jump, not a wait. */
const JUMP=600

const ramp=(t:number,[from,to]:number[])=>smooth((t-from)/(to-from))
const showery=(weather:Weather)=>weather==='clouds'||weather==='overcast'
function between(a:Look,b:Look,k:number,fall:number):Look{
  return {cloud:mix(a.cloud,b.cloud,k),mist:mix(a.mist,b.mist,k),fair:mix(a.fair,b.fair,k),
    open:mix(a.open,b.open,k),wind:mix(a.wind,b.wind,k),air:mix(a.air,b.air,k),fall}
}

/** The sky at a moment of a shower that starts and ends at the player's own sky. */
export function passingSky(seconds:number,chosen:Weather):Turning|undefined{
  if(!showery(chosen)||!(seconds>=0&&seconds<SHOWER))return
  const own=LOOKS[chosen],after={...LOOKS.clouds,cloud:.46}
  const fall=ramp(seconds,RAIN)*(1-ramp(seconds,EASE))
  const gathered=between(own,{...LOOKS.rain,mist:.42},ramp(seconds,[0,GATHER]),fall)
  const look=between(between(gathered,after,ramp(seconds,BREAK),fall),own,ramp(seconds,REST),fall)
  return {...look,weather:fall>0?'rain':look.cloud>.8?'overcast':'clouds'}
}

/** How far the clouds of a fair day have grown at every third hour. The warm ground makes them in the forenoon, and they thin out at night. */
const FAIR=[.3,.24,.42,.72,1,.98,.82,.5]
/** A fair sky with a few clouds of its own, for whoever watches many hours pass. Rain ends and grey clouds open on the way there.
 * With a `share` of zero it is the sky that the player has left. */
export function fairSky(hour:number,share:number,from:Turning):Turning{
  const x=hour/24*FAIR.length,i=Math.floor(x),grown=mix(FAIR[i%FAIR.length],FAIR[(i+1)%FAIR.length],smooth(x-i))
  const fair={...LOOKS.clear,cloud:mix(LOOKS.clear.cloud,.46,grown)}
  return {...between(from,fair,share,from.fall*(1-ramp(share,[0,.5]))),weather:share>.5?'clear':from.weather}
}

/** The sky on its way to another weather. What falls stops before anything else starts to fall. */
export function turningSky(seconds:number,from:Turning,to:Weather):Turning|undefined{
  if(!(seconds>=0&&seconds<TURN))return
  const half=TURN/2,late=seconds>=half
  const fall=late?LOOKS[to].fall*ramp(seconds,[half,TURN]):from.fall*(1-ramp(seconds,[0,half]))
  return {...between(from,LOOKS[to],ramp(seconds,[0,TURN]),fall),weather:late?to:from.weather}
}

/**
 * Moves the sky during a trip.
 *
 * A sky that follows Helsinki turns slowly to the next real weather and never
 * invents any. Under clouds that the player picked, a shower passes over now and
 * then and leaves wet stone in the sun. Every other choice of the player counts at once.
 */
export function createPassing(random:()=>number=Math.random){
  let at=-Infinity,next=0
  let last:Pick<SkyTime,'weather'|'season'>&{live:boolean}|undefined
  let shown:Turning|undefined,turn:{from:Turning;at:number}|undefined
  const roll=()=>{
    at=random()<passing.chance?-(180+(SIGHTED-180)*random()):-Infinity
    next=AGAIN
  }
  const passing={
    chance:CHANCE,
    step(seconds:number,{weather,season,live=false}:Pick<SkyTime,'weather'|'season'>&{live?:boolean}){
      const jump=!(seconds>=0&&seconds<JUMP)
      if(jump||last?.weather!==weather||last.season!==season||last.live!==live){
        turn=!jump&&live&&last?.live&&last.season===season?
          {from:shown??{...LOOKS[last.weather],weather:last.weather},at:0}:undefined
        last={weather,season,live}
        roll()
      }
      if(turn){
        shown=turningSky(turn.at+=seconds,turn.from,weather)
        if(!shown)turn=undefined
        return shown
      }
      if(live||season==='winter'||!showery(weather))return shown=undefined
      at+=seconds
      next-=seconds
      if(next<=0&&!(at<SHOWER&&at>-Infinity))roll()
      return shown=passingSky(at,weather)
    },
    /** Metres to the front that brings the shower. It is overhead when the first drops fall, and its cloud then covers the whole sky. Only
     * broken cloud shows one: a closed sky hides it, and no other weather ever gets a shower. */
    get front(){return last?.weather==='clouds'&&!last.live&&last.season!=='winter'&&at>=-SIGHTED&&at<GATHER?COMES*(RAIN[0]-at):undefined},
    /** Another trip, another sky. */
    reset(){last=turn=shown=undefined;at=-Infinity},
    /** Starts the shower now, as at a given second of it, for pictures. */
    begin(seconds=0){at=seconds}
  }
  return passing
}
