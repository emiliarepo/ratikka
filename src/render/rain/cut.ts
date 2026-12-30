import type {Node,TextureNode} from 'three/webgpu'
import {cameraPosition,clamp,fract,length,smoothstep,vec2} from 'three/tsl'
import {number} from '../gpu/nodes.js'
import {SPARE,SPARE_SIDE,smooth} from '../rainlight/around.js'

/** Metres that the picture of the tracks holds before it repeats, and how far from the eye they are laid. */
export const SPAN=76.8,REACH=35
/** 1 while there are any. */
export const pushed=number()
/** The water at a place on the ground, from the sheet of mirrors: how much of it tyres have pushed aside just now, and how much it still tosses. */
export const cutAt=(sheet:TextureNode,p:Node<'vec2'>)=>{
  const at=vec2(fract(p.x.div(SPAN)),fract(p.y.div(SPAN)).oneMinus()).mul(SPARE_SIDE),seen=smooth(sheet,clamp(at,.5,SPARE_SIDE-.5).add(vec2(...SPARE)))
  return seen.rg.mul(smoothstep(REACH-6,REACH+2,length(p.sub(cameraPosition.xz))).oneMinus()).mul(pushed)
}
