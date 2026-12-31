import {mix} from '../core/route.js'

/** What lies on the head of the rail. The first drops of a rain loosen dust and oil, and are worse than the rain that washes them away. */
export type Railhead='dry'|'first'|'wet'|'leaves'|'frost'|'snow'
/** Share of its weight that a wheel can push with, and how much that changes from place to place.
 *  Measured: dry .3 to .4, water about .2, a little water on rust .05 to .1, wet leaves .04 to .1. City rails are ridden every few minutes, so theirs are better than those of a railway. */
export const grips:Readonly<Record<Railhead,readonly [mean:number,varies:number]>>={
  dry:[.36,.03],first:[.115,.035],wet:[.17,.03],leaves:[.085,.04],frost:[.125,.04],snow:[.11,.03]}
const hash=(n:number)=>{const x=Math.sin(n*127.1)*43758.5453;return x-Math.floor(x)}
const wave=(x:number,seed:number)=>{const i=Math.floor(x),t=x-i;return mix(hash(i+seed),hash(i+1+seed),t*t*(3-2*t))*2-1}
/** Grip at a place of a route, the same one at every visit. A slippery patch is some metres long, so one bogie can be on it while the others hold. */
export const gripAt=(on:Railhead,s:number,seed:number)=>{
  const [mean,varies]=grips[on]
  return mean+varies*(.65*wave(s/9,seed)+.35*wave(s/2.6,seed+91))
}
