import {mix} from '../core/route.js'

/** What lies on the head of the rail. The first drops of a rain loosen dust and oil, and are worse than the rain that washes them away. */
export type Railhead='dry'|'first'|'wet'|'leaves'|'frost'|'snow'
/** Share of its weight that a wheel can push with, and how much that changes from place to place.
 *  Measured: dry .3 to .4, water about .2, a little water on rust .05 to .1, wet leaves .04 to .1. City rails are ridden every few minutes, so theirs are better than those of a railway. */
export const grips:Readonly<Record<Railhead,readonly [mean:number,varies:number]>>={
  dry:[.36,.03],first:[.12,.02],wet:[.17,.02],leaves:[.092,.014],frost:[.116,.014],snow:[.112,.02]}
/** What is on the rail at a place. `fallen` is how much of the leaves lies on the ground, and `leafy` whether trees stand there that shed them.
 *  Dry leaves blow off a rail. Wet ones are rolled into a skin on it. */
export function railheadAt({weather,wet,season,fallen,hour}:{weather:string;wet:number;season:string;fallen:number;hour:number},leafy:boolean):Railhead{
  if(weather==='snow')return 'snow'
  const rain=weather==='rain',damp=rain||weather==='mist'||wet>.15
  if(season==='winter'&&!rain&&(weather==='mist'||hour<9||hour>=20))return 'frost'
  if(!damp)return 'dry'
  if(leafy&&fallen>.3)return 'leaves'
  return rain&&wet<.35?'first':'wet'
}
const hash=(n:number)=>{const x=Math.sin(n*127.1)*43758.5453;return x-Math.floor(x)}
const wave=(x:number,seed:number)=>{const i=Math.floor(x),t=x-i;return mix(hash(i+seed),hash(i+1+seed),t*t*(3-2*t))*2-1}
/** Grip at a place of a route, the same one at every visit. A slippery patch is some ten metres long, so one bogie can be on it while the others hold. */
export const gripAt=(on:Railhead,s:number,seed:number)=>{
  const [mean,varies]=grips[on]
  return mean+varies*(.65*wave(s/31,seed)+.35*wave(s/11,seed+91))
}
