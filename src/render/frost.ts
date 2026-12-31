import {MathUtils} from 'three'
import {number} from './gpu/nodes.js'
import {LOOKS} from './passing.js'
import type {Season,SkyTime} from './weather.js'
import {typical} from '../core/calendar.js'

/** Degrees Celsius of a Helsinki afternoon under cloud, and how much a clear sky adds by day. In winter this is one of the few deep frosts. */
const AFTERNOON:Readonly<Record<Season,readonly [number,number]>>={spring:[7,4],summer:[17,6],autumn:[8,2],winter:[-3,-6]}
/** When the ground starts to lose more heat than it gets, and when the sun turns that round. */
const DUSK:Readonly<Record<Season,readonly [number,number]>>={spring:[19.5,6.5],summer:[21,5],autumn:[18.5,7.5],winter:[15.5,9.5]}
/** Degrees that a clear, still sky takes away in the first hour of the night. It goes on with the root of the hours, as the ground below cools too. */
const LOSS=3.9
/** The same two on a usual winter day: what a clear sky adds, and the share of the loss. The sea is still open then, and keeps the town a little warmer. */
const USUAL=[-1,.3] as const
/** Hours in which the sun gives most of it back. */
const THAW=2

type Air=Pick<SkyTime,'hour'|'season'|'weather'|'turning'|'spell'|'day'>
/** The air in degrees Celsius. All that freezes, smokes, squeaks or thaws asks here. */
export function temperature({hour,season,weather,turning,spell,day}:Air){
  if(spell?.degrees!==undefined)return spell.degrees
  const {open,wind}=turning??LOOKS[weather],[cloudy,most]=AFTERNOON[season],[dusk,dawn]=DUSK[season],since=(from:number)=>((hour-from)%24+24)%24
  const deep=season==='winter'?spell?.depth??1:1,clear=deep<1?MathUtils.lerp(USUAL[0],most,deep):most
  const night=since(dusk),length=((dawn-dusk)%24+24)%24,lost=LOSS*MathUtils.lerp(USUAL[1],1,deep)*Math.sqrt(Math.min(night,length))*(night<length?1:Math.exp(-since(dawn)/THAW))
  // Wind stirs the warmer air above down to the street.
  return cloudy+(day?day.usual-typical(season).usual:0)+open*(clear-lost*(1-MathUtils.smoothstep(wind,.35,.7)))
}
/** How full the air is of ice, from 0 to 1. Below about 15 degrees of frost the damp of still air freezes as it is, into plates that sink level. */
export const iceIn=(air:Air)=>(1-MathUtils.smoothstep(temperature(air),-18,-13))*(1-MathUtils.smoothstep((air.turning??LOOKS[air.weather]).wind,.35,.5))
/** How far the damp in the air freezes out, from 0 to 1: as smoke over open water, and as white needles on twigs and wires. It does so from
 * about ten degrees of frost, and a fresh wind takes both away. */
export const rimeIn=(air:Air)=>(1-MathUtils.smoothstep(temperature(air),-16,-8))*(1-MathUtils.smoothstep((air.turning??LOOKS[air.weather]).wind,.45,.7))
/** How far ice grows on the inside of a cold window, from 0 to 1. The rims freeze from about five degrees of frost, whatever the wind does outside. */
export const iceOn=(air:Air)=>1-MathUtils.smoothstep(temperature(air),-15,-5)
/** The share of chimneys that steam in the hardest frost. Nearly every house in Helsinki has district heating, so few have a fire or a warm shaft. */
export const STEAMING=.24
/** The share that steams in this air. The first plumes stand from 5 degrees of frost, and a fresh wind tears them all away. */
export const steamIn=(air:Air)=>STEAMING*(1-MathUtils.smoothstep(temperature(air),-20,-5))*(1-MathUtils.smoothstep((air.turning??LOOKS[air.weather]).wind,.45,.7))
/** The same for this picture. */
export const frost=number(),rime=number(),steaming=number(),icing=number(),/** How wet falling snow is: 1 near zero, when flakes stick together into large ones, and 0 in deep frost, when they come single, fine and dry. */sticky=number()
/** What the light pillars over the lamps keep beside something far brighter in the sky, from 0 to 1. */
export const outshone=number(1)
/** Looks up the air of this picture. Nothing of it reaches a tunnel or a hall deep `below`. */
export function freeze(air:Omit<Air,'season'>&{season?:Season;below?:number}){
  const share=1-(air.below??0),own={...air,season:air.season??'summer'}
  frost.value=iceIn(own)*share
  rime.value=rimeIn(own)*share
  icing.value=iceOn(own)*share
  sticky.value=MathUtils.smoothstep(temperature(own),-10,0)
  steaming.value=steamIn(own)*share
}

/** How cold the winter is on one ride. */
export interface Spell {/** 0 for a usual winter, 1 for a deep frost. */depth:number;/** What the weather station reads, if the game follows the real weather. */degrees?:number}
/** One winter ride in four has a deep frost, as Helsinki has only a handful of such nights in a year. It stays the same for the whole ride. */
export class Spells {
  /** Checks and films choose it themselves. */
  fixed?:number
  /** The air outside now, while the game follows the real weather. */
  outside?:()=>number|undefined
  private drawn?:Spell
  constructor(private readonly random:()=>number=Math.random){}
  reset(){this.drawn=undefined}
  /** `live` tells whether the game still follows the real weather. */
  now(live:boolean):Spell{
    if(this.fixed!==undefined)return {depth:this.fixed}
    if(!live&&this.drawn?.degrees!==undefined)this.reset()
    return this.drawn??=live&&this.outside?.()!==undefined?{depth:0,degrees:this.outside()}:{depth:this.random()<.25?1:this.random()*.2}
  }
}
