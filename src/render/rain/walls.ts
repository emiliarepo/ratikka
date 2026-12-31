import type {Node} from 'three/webgpu'
import {abs,dot,exp,floor,float,fract,max,min,mix,sin,smoothstep,step,vec2,vec3} from 'three/tsl'
import {speck} from '../gpu/grain.js'
import {rainClock,raining} from './air.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
/** Metres of a front that a long rain soaks from the eaves down, and which way the rain comes from, east and south. */
const DEEP=17,FROM=[-.91,.41] as const

interface Wall {
  /** Metres along the wall and up it, and four slow random numbers for such a place. */
  p:V2;grains:(p:V2)=>Node<'vec4'>
  /** Metres above the pavement and below the eaves. */
  foot:F;head:F
  /** Which way it faces. */
  n:V3
  /** How wet the street is and how hard it rains, from 0 to 1. */
  wet:F;falls:F
}
/** Rain on a front: how dark a place is with water, and how much of that is still a film that runs down and shines.
 *
 * Water comes over the eaves and soaks downwards in tongues, far down where a gutter drips and hardly at all beside it. Boots, wheels and the rain
 * that leaps from the pavement wet the foot. A wall that turns its back to the wind stays half dry. After the rain each patch dries in its own
 * time: the smooth middle of a wall first, and last its foot and the shade below the eaves. */
export function soaked({p,grains,foot,head,n,wet,falls}:Wall):{dark:F;film:F}{
  const broad=grains(p.mul(vec2(.61,.07)).add(31)).toVar(),tongue=grains(p.mul(vec2(3.7,.13)).add(7)).toVar(),thread=grains(p.mul(vec2(13,.31)).add(3)).toVar()
  const under=max(0,head).toVar(),low=max(0,foot).toVar(),facing=smoothstep(-.55,.75,dot(n.xz,vec2(...FROM))).mul(.75).add(.25).toVar()
  const share=broad.x.mul(.5).add(tongue.y.mul(.36)).add(thread.z.mul(.14)).toVar(),reach=wet.mul(wet).mul(DEEP).mul(facing).mul(smoothstep(.22,.82,share).mul(1.5).add(.1)).add(wet.mul(.35)).toVar()
  const down=smoothstep(reach.mul(.55),reach.add(.06),under.add(thread.x.sub(.5).mul(.7))).oneMinus()
  const up=smoothstep(.1,1.15,low.add(tongue.w.sub(.5).mul(.7)).sub(wet.mul(.35))).oneMinus().mul(smoothstep(.05,.5,wet))
  const late=broad.w.mul(.5).add(grains(p.mul(.83)).y.mul(.34)).add(.1).add(exp(low.mul(-2.1)).mul(.34)).add(exp(under.mul(-1.3)).mul(.22)).toVar()
  const holds=mix(smoothstep(late.sub(.12),late.add(.1),wet.oneMinus()).oneMinus(),1,falls)
  const dark=max(down,up).mul(holds).toVar()
  // The film runs in threads, and some of them are on their way just now.
  const running=smoothstep(.45,.75,grains(vec2(p.x.mul(17),p.y.mul(.9).add(rainClock.mul(.55)))).x).mul(.6).add(.4)
  return {dark,film:dark.mul(falls).mul(running)}
}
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
