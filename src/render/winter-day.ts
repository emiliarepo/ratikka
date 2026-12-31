import {MathUtils} from 'three'
import {DEPTH,blizzard} from './blizzard.js'
import {temperature} from './frost.js'
import {number,pair} from './gpu/nodes.js'
import {initialLevel} from './levels.js'
import {falling} from './wetness.js'
import {wind} from './wind.js'
import type {SkyTime} from './weather.js'
import {sandOn,thawOn} from '../core/calendar.js'

/** Whether ploughs, salt, wheels and feet clear the streets in winter, as they do in Helsinki. Only Ultra can draw what that leaves. Below it
 * snow lies on a street as an even sheet with tracks. */
export const cleared=initialLevel.passes===3
/** How much of the last snowfall still lies as it fell, from 0 to 1. */
export const fresh=number()
/** How much snow lies on what nobody clears: wires, boughs, signs, railings and roofs. 1 is a hand of it, round and new. It sinks for hours after a
 * snowfall, and `SUNKEN` stays for the rest of the winter. 0 where streets are not cleared. */
export const laden=number()
/** Which way the wind blew when the snow fell, one metre long. Snow keeps that shape when the wind turns later. */
export const laidBy=pair(wind.way.value.x,wind.way.value.y)
/** 1 in winter where streets are cleared, and 0 elsewhere. */
export const wintry=number()
/** How many metres of the snow on a cleared street are still missing, while a whole year goes by. */
export const lacking=number()
/** How much of the sand and the flat dark grass of March there is, while a whole year goes by. */
export const thawed=number()
/** The depth at which none of it is left. */
const DEEP=.2

/** Seconds of thick snowfall that bury a cleared street, and seconds in which it is ploughed, sanded and trodden again. */
const BURY=260,WORK=1100
/** What is left of it after some days of wind and frost, and seconds in which it gets there. */
export const SUNKEN=.3
const SINK=11000
/** Longer than this between two moments is a jump, not a wait. */
const JUMP=600
/** Degrees that the sun gives a dark street at noon, and the hours around noon in which it does. */
const NOON=2.6,HOURS=3.4

/** How far the bare parts of a cleared street are wet, from 0 to 1. Salt and a noon near zero make slush and black slabs. In the evening the
 * same water is ice in the hollows. In a deep frost the stone is dry and grey. */
export function meltwater(sky:Pick<SkyTime,'hour'|'season'|'weather'|'turning'|'spell'|'day'>&{season:'winter'}){
  const past=((sky.hour-12.8+36)%24)-12,degrees=temperature(sky)+NOON*Math.exp(-((past/HOURS)**2))
  return .28*MathUtils.smoothstep(degrees,-12,-6)+.56*MathUtils.smoothstep(degrees,-4.2,-.6)
}

/** Remembers the snowfall, so that a street is white after it and cleared some time later. */
export function createWinterDay(){
  let level:number|undefined,above=0
  return {
    /** Returns how wet the street is, or nothing where winter has no say in it. */
    step(seconds:number,sky:Pick<SkyTime,'hour'|'season'|'weather'|'turning'|'spell'|'year'|'day'>){
      // In March the snow of the streets sinks, and what the winter has strewn comes out of it.
      lacking.value=sky.day&&sky.season==='winter'?DEEP*.6*thawOn(sky.day):0
      thawed.value=sky.year?.march??(sky.day?sandOn(sky.day):0)
      if(cleared&&sky.year){
        const {snow,fresh:last}=sky.year
        wintry.value=snow
        fresh.value=last
        lacking.value=DEEP*(1-snow)
        level=undefined
        return
      }
      wintry.value=cleared&&sky.season==='winter'?1:0
      if(!cleared||sky.season!=='winter'){
        level=undefined
        fresh.value=laden.value=0
        return
      }
      const fall=sky.weather==='snow'?falling(sky):0
      if(level===undefined||!(seconds>=0&&seconds<JUMP)){level=fall;above=fall;laidBy.value.copy(wind.way.value)}
      else{
        if(fall)laidBy.value.lerp(wind.way.value,Math.min(1,seconds*fall/BURY)).normalize()
        level=MathUtils.clamp(level+(fall?seconds*fall/BURY:-seconds/WORK),0,1)
        above=MathUtils.clamp(above+(fall?seconds*fall/BURY:-seconds/SINK),0,1)
      }
      // A snowstorm buries all of it within minutes, and what it leaves stays for the rest of the ride.
      const storm=blizzard.deep.value/DEPTH
      if(storm){
        level=Math.max(level,Math.min(1,storm*3.5))
        above=Math.max(above,Math.min(1,storm*1.8))
        laidBy.value.lerp(wind.way.value,Math.min(1,seconds>0?seconds*blizzard.hard.value/30:0)).normalize()
      }
      fresh.value=level
      laden.value=SUNKEN+(1-SUNKEN)*above
      // By the end of March the sun has dried the middle of a street to pale dust.
      return meltwater({...sky,season:'winter'})*(1-.6*level)*(1-.8*thawed.value)
    },
    reset(){level=undefined}
  }
}
