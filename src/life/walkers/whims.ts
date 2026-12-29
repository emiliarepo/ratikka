import {seed} from '../people/kit.js'

/** Nobody walks like a clock. Each has a pace that comes and goes, a line of their own along the pavement,
 * and some stop now and then. All of it follows from the person and the time, so that every run is the same. */

const wave=(clock:number,every:number,lot:number)=>Math.sin(clock*2*Math.PI/every+lot%89)
const soft=(x:number)=>x<=0?0:x>=1?1:x*x*(3-2*x)

/** Share of their usual speed at which somebody walks just now. */
export function tempo(id:number,clock:number){
  const lot=seed(id+2203)
  return 1+.075*wave(clock,21+lot%17,lot>>>4)+.045*wave(clock,8+lot%5,lot>>>9)
}
/** Where somebody walks beside the middle of the path, in metres to the right. Most keep to the right a little. */
export function lane(id:number,clock:number){
  const lot=seed(id+7103)
  return ((lot>>>5)%64/63-.28)*.72+.17*wave(clock,17+lot%11,lot>>>3)+.06*wave(clock,6+lot%4,lot>>>11)
}
/** How far somebody has come to a stop of their own, from 0 to 1. Two in five stop for a moment every minute or two. */
export function pause(id:number,clock:number){
  const lot=seed(id+5519)
  if(lot%5>1)return 0
  const lasts=7+(lot>>>6)%9,t=(clock+(lot>>>10)%1013)%(55+(lot>>>3)%47)
  return t>lasts+1.3?0:Math.min(soft(t/1.1),soft((lasts+1.3-t)/1.3))
}
/** What they stop for. The others look round for their way. */
export const reads=(id:number)=>(seed(id+5519)>>>15)%3>0
/** Which of two talks just now, from -1 for the one who comes along to 1 for the one who leads. */
export const word=(id:number,clock:number)=>Math.max(-1,Math.min(1,2.4*(wave(clock,15+id%7,id%31)+.6*wave(clock,6.1,id%17))))
