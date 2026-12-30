import {MathUtils} from 'three'
import {number} from './gpu/nodes.js'
import {LOOKS} from './passing.js'
import type {Season,SkyTime} from './weather.js'

/** Degrees Celsius of a Helsinki afternoon under cloud, and how much a clear sky adds by day. */
const AFTERNOON:Readonly<Record<Season,readonly [number,number]>>={spring:[7,4],summer:[17,6],autumn:[8,2],winter:[-3,-6]}
/** When the ground starts to lose more heat than it gets, and when the sun turns that round. */
const DUSK:Readonly<Record<Season,readonly [number,number]>>={spring:[19.5,6.5],summer:[21,5],autumn:[18.5,7.5],winter:[15.5,9.5]}
/** Degrees that a clear, still sky takes away in the first hour of the night. It goes on with the root of the hours, as the ground below cools too. */
const LOSS=3.9
/** Hours in which the sun gives most of it back. */
const THAW=2

type Air=Pick<SkyTime,'hour'|'season'|'weather'|'turning'>
/** The air in degrees Celsius. All that freezes, smokes, squeaks or thaws asks here. */
export function temperature({hour,season,weather,turning}:Air){
  const {open,wind}=turning??LOOKS[weather],[cloudy,clear]=AFTERNOON[season],[dusk,dawn]=DUSK[season],since=(from:number)=>((hour-from)%24+24)%24
  const night=since(dusk),length=((dawn-dusk)%24+24)%24,lost=LOSS*Math.sqrt(Math.min(night,length))*(night<length?1:Math.exp(-since(dawn)/THAW))
  // Wind stirs the warmer air above down to the street.
  return cloudy+open*(clear-lost*(1-MathUtils.smoothstep(wind,.35,.7)))
}
/** How full the air is of ice, from 0 to 1. Below about 15 degrees of frost the damp of still air freezes as it is, into plates that sink level. */
export const iceIn=(air:Air)=>(1-MathUtils.smoothstep(temperature(air),-18,-13))*(1-MathUtils.smoothstep((air.turning??LOOKS[air.weather]).wind,.35,.5))
/** How far the damp in the air freezes out, from 0 to 1: as smoke over open water, and as white needles on twigs and wires. It does so from
 * about ten degrees of frost, and a fresh wind takes both away. */
export const rimeIn=(air:Air)=>(1-MathUtils.smoothstep(temperature(air),-16,-8))*(1-MathUtils.smoothstep((air.turning??LOOKS[air.weather]).wind,.45,.7))
/** The same for this picture. */
export const frost=number(),rime=number()
/** What the light pillars over the lamps keep beside something far brighter in the sky, from 0 to 1. */
export const outshone=number(1)
/** Looks up the air of this picture. Nothing of it reaches a tunnel or a hall deep `below`. */
export function freeze(air:Omit<Air,'season'>&{season?:Season;below?:number}){
  const share=1-(air.below??0),own={...air,season:air.season??'summer'}
  frost.value=iceIn(own)*share
  rime.value=rimeIn(own)*share
}
