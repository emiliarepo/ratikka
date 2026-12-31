import {Vector4} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,Loop,abs,dot,float,int,length,max,renderGroup,select,smoothstep,uniformArray,vec2} from 'three/tsl'
import {number} from './gpu/nodes.js'
import {initialLevel} from './levels.js'
import {storm} from './storm.js'

type F=Node<'float'>
type V2=Node<'vec2'>

/** How many districts share the mains around the eye, and the way of the streets that their borders keep to. */
export const DISTRICTS=24,GRID=[Math.cos(.39),Math.sin(.39)] as const
/** The middle of each district, what is left of its current, and the seconds since it came back. While it is dark they count down from 0. */
export const districts=Array.from({length:DISTRICTS},()=>new Vector4(0,0,1,1e3))
/** What is left of the light in a tram when its wire is dead: single lamps that hang on the battery. */
export const BATTERY=.07
/** Seconds until the last shop of a district has its light again. */
export const LATEST=5
/** Written by `src/scene/hush` from its one plan. */
export const mains={
  /** 1 while some district has less than all of its current. */
  on:number(),
  /** How far the glow of the city over the eye is gone, from 0 to 1. */
  gone:number(),
  /** How far the eye is used to the dark where it stands, from 0 to 1. A lit hall takes it back at once, whatever the rest of the city does. */
  eyes:number(),
  /** The lamps in the trams, which hang on their own wire. Ask `wired`. */
  wire:number(1),
}
/** Light from the lamps in a tram. Phones have no nights without current, and their shaders say nothing of it. */
export const wired=<T extends 'float'|'vec3'>(light:Node<T>):Node<T>=>initialLevel.detail<2?light:(light as unknown as Node<'vec3'>).mul(mains.wire) as unknown as Node<T>
const places=uniformArray(districts,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):Node<'vec4'>}

/** What is left of the current at a place in metres of the city, and the seconds since it came back, as in `districts`. */
const districtAt=(p:V2)=>Fn(()=>{
  const share=vec2(1,1e3).toVar()
  If(mains.on.greaterThan(0),()=>{
    const least=float(1e9).toVar()
    Loop({start:int(0),end:int(DISTRICTS),type:'int'},({i}:{i:Node<'int'>})=>{
      const one=places.element(i).toVar(),off=p.sub(one.xy).toVar()
      const far=max(abs(dot(off,vec2(GRID[0],GRID[1]))),abs(dot(off,vec2(-GRID[1],GRID[0])))).toVar()
      If(far.lessThan(least),()=>{least.assign(far);share.assign(one.zw)})
    })
  })
  return share
})() as unknown as V2
/** Seconds for which it has been dark at a place, or 0. */
export const darkFor=(p:V2):F=>initialLevel.detail<2?float(0) as unknown as F:max(0,districtAt(p).y.negate()) as unknown as F
/** Seconds since the current came back to a place. It is long ago where it never failed, and where it is dark. */
export const backFor=(p:V2):F=>{
  if(initialLevel.detail<2)return float(1e3) as unknown as F
  const back=districtAt(p).y
  return select(back.lessThan(0),1e3,back) as unknown as F
}
/** Lamps that hang on a battery come on a moment after the others are gone. */
export const batteryAt=(p:V2):F=>smoothstep(.2,1.4,darkFor(p)) as unknown as F
/** What is left of the current at a place in metres of the city, from 0 to 1. Whatever hangs on the mains asks this, and `ctx.mains`
 * gives the same answer off the graphics card. */
export const mainsAt=(p:V2):F=>{
  if(initialLevel.detail<2)return float(1) as unknown as F
  const left=districtAt(p).x
  if(!initialLevel.deep)return left
  return left.mul(smoothstep(.7,1,length(p.sub(storm.dip.xy)).div(storm.dip.z)).oneMinus().mul(storm.dip.w).oneMinus()) as unknown as F
}
