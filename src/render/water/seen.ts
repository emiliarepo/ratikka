import type {Node,TextureNode} from 'three/webgpu'
import {cameraPosition,clamp,fract,length,smoothstep,vec2,vec3} from 'three/tsl'
import {number,pair} from '../gpu/nodes.js'
import {LAST,LONG,SPARE,smooth} from '../rainlight/around.js'
import {GRIDS} from './field.js'

/** Texels to a side of each of the two pictures of the water, and their upper left corners in the sheet of mirrors. The ground has no room for a
 * picture more. */
export const PLOT=512,CORNERS=[SPARE,[LONG,LAST]] as const
/** How much of the water there is to see, from 0 to 1, and the middle of the square that has waves. */
export const stands=number(),waving=pair()
/** Metres around the eye within which the water is real. From there on the painted puddles take over. */
const NEAR=12,FAR=18
/** And those within which wheels move it. */
export const REAL=17
const look=(sheet:TextureNode,p:Node<'vec2'>,span:number,corner:readonly [number,number])=>
  smooth(sheet,clamp(vec2(fract(p.x.div(span)),fract(p.y.div(span)).oneMinus()).mul(PLOT),.5,PLOT-.5).add(vec2(...corner)))
/** How much of what lies at a place on the ground is real water. */
export const real=(p:Node<'vec2'>)=>smoothstep(NEAR,FAR,length(p.sub(cameraPosition.xz))).oneMinus().mul(stands)
/** The water at a place: metres deep, how its surface leans east and south, and how it foams. */
export const waterAt=(sheet:TextureNode,p:Node<'vec2'>)=>look(sheet,p,GRIDS.side*GRIDS.cell,CORNERS[0])
/** How its waves lean there, and how much of the place they cover: only what lies close before the eye. */
export const wavesAt=(sheet:TextureNode,p:Node<'vec2'>)=>{
  const {side,cell}=GRIDS.fine!,off=p.sub(waving).abs().toVar(),half=side*cell/2
  const share=smoothstep(half-1.6,half-.2,off.x.max(off.y)).oneMinus().toVar()
  return vec3(look(sheet,p,side*cell,CORNERS[1]).xy.mul(share),share)
}
