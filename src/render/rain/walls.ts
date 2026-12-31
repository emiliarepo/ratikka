import type {Node} from 'three/webgpu'
import {abs,exp,floor,float,fract,max,min,mix,sin,smoothstep,step,vec2,vec3} from 'three/tsl'
import {speck} from '../gpu/grain.js'
import {rainClock,raining} from './air.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** A wet stone or coat of lime is darker, and its colour deeper. */
export const darkened=(wall:V3,dark:F,most=.46)=>mix(wall,wall.mul(wall.mul(.55).add(1-most)).mul(1.08),dark)

/** Rivers on the outside of a tram, by metres `along` its side and up it: how far a place lies aside of the middle of one, from -1 to 1, and how
 * much of the place it covers. `fine` is what a pixel spans. */
export function rivulets(along:F,up:F,fine:F):Record<'lean'|'cover',F>{
  const lean=float(0).toVar(),cover=float(0).toVar()
  for(const [every,pace,long,shift] of [[.094,.17,1.3,3],[.057,.09,.8,17]] as const){
    const cell=along.div(every).toVar(),column=floor(cell).toVar(),luck=speck(vec2(column,shift)).toVar(),other=speck(vec2(column,shift+9)).toVar()
    // One slips down, waits, and slips on. What it leaves behind thins out above it.
    const clock=rainClock.mul(luck.add(.45)).toVar(),beat=up.add(clock.mul(pace)).add(sin(clock.mul(1.7).add(other.mul(6))).mul(pace*.4)).div(long).add(other.mul(7)).toVar(),turn=floor(beat).toVar(),since=beat.sub(turn).toVar()
    const here=step(speck(vec2(column.add(shift*31),turn)),raining.mul(.62).add(.05))
    const off=fract(cell).sub(.5).sub(luck.sub(.5).mul(.42)).sub(sin(up.mul(19).add(luck.mul(40))).mul(.045)).sub(sin(up.mul(53).add(other.mul(30))).mul(.018)).mul(every).toVar()
    const wide=other.mul(.0022).add(.0021).mul(mix(1.5,.75,smoothstep(0,.08,since))).toVar(),drawn=max(wide,fine).toVar()
    const line=smoothstep(drawn.mul(.35),drawn.mul(1.15),abs(off)).oneMinus().mul(wide.div(drawn)).mul(exp(since.mul(-2.6))).mul(smoothstep(0,.012,since)).mul(here).toVar()
    lean.assign(mix(lean,off.div(drawn),step(cover,line)))
    cover.assign(max(cover,line))
  }
  return {lean:min(max(lean,-1),1),cover}
}
/** The same as light: a river is a round rod of water. One side of it shows the sky and the other the dark street. */
export const flowing=(below:V3,sky:V3,{lean,cover}:ReturnType<typeof rivulets>)=>
  mix(below,below.mul(.62).add(sky.mul(smoothstep(.1,.85,lean).mul(.55).add(vec3(.03)))),cover)
