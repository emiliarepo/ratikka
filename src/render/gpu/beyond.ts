import type {Node} from 'three/webgpu'
import {exp2,float,log2,max,output,property,renderGroup,select,uniform,vec4} from 'three/tsl'
import {initialLevel} from '../levels.js'

type F=Node<'float'>
/** Is Three about to map the tones of this very picture (1), or does its fourth part take marks (-1, and -2 with metres too)? */
export const outputMode=uniform(0,'float').setGroup(renderGroup).onRenderUpdate(({renderer})=>{
  const target=renderer?.getRenderTarget(),marks:unknown=target?.texture.userData.marks
  if(typeof marks==='number')return -marks
  return target&&'isPostProcessingRenderTarget' in target?1:0
})

/** Ultra builds its picture from the pictures before, and has to know where things were in them. A room behind a pane and an
 * image in it do not move with the glass, though the glass is all that has a depth. */
export const rebuilt=initialLevel.passes===3
/** Metres from a surface on to what shows in it, along the look. */
export const beyond=property('float','beyond')
/** Metres from a mirror to what it shows. That far behind the glass the image seems to lie. */
export const mirrored=property('float','mirrored')

const EACH=.04
/** What a material with panes puts out. The mark stays below that of print, which is 2. */
export const withBeyond=vec4(output.rgb,select(outputMode.lessThan(-1.5),log2(max(beyond,0).add(1)).mul(EACH).add(1).min(1.28),output.a))
/** The mark of a model that comes or goes point by point while its `share` lies between 0 and 1. The paint that stands for it has the other points, as
 * a fine mesh. Ultra evens the two out by this share. Three lets no mark below 0 through the steps in between. */
export const withSwap=(share:F,rest:Node<'vec4'>=output)=>vec4(rest.rgb,select(outputMode.lessThan(-1.5).and(share.greaterThan(0)).and(share.lessThan(.999)),share.add(4),rest.a))
export const swapping=(mark:F)=>mark.greaterThan(3)
/** So much of the mark behind it does a wire leave. Most of what lies behind shows through a wire, but the depth is that of the wire. */
export const THIN=.99
/** Does a wire hang here, if only in one of the four samples of the point? Leaves and their edges leave far smaller marks. */
export const thin=(mark:F)=>mark.greaterThan(.8).and(mark.lessThan(.9985))
/** The metres in a mark. */
export const metresBeyond=(mark:F)=>select(mark.lessThan(1.3),exp2(max(mark.sub(1),0).div(EACH)).sub(1),float(0))
