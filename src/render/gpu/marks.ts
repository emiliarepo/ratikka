import type {Node} from 'three/webgpu'
import {output,renderGroup,select,uniform,vec4} from 'three/tsl'

type F=Node<'float'>
/** Is Three about to map the tones of this very picture (1), or does its fourth part take marks (-1, and -2 with swapping models too)? */
export const outputMode=uniform(0,'float').setGroup(renderGroup).onRenderUpdate(({renderer})=>{
  const target=renderer?.getRenderTarget(),marks:unknown=target?.texture.userData.marks
  if(typeof marks==='number')return -marks
  return target&&'isPostProcessingRenderTarget' in target?1:0
})

/** The mark of a model that comes or goes point by point while its `share` lies between 0 and 1. The paint that stands for it has the other points, as
 * a fine mesh. Ultra evens the two out by this share. Three lets no mark below 0 through the steps in between. */
export const withSwap=(share:F,rest:Node<'vec4'>=output)=>vec4(rest.rgb,select(outputMode.lessThan(-1.5).and(share.greaterThan(0)).and(share.lessThan(.999)),share.add(4),rest.a))
export const swapping=(mark:F)=>mark.greaterThan(3)
/** So much of the mark behind it does a wire leave. Most of what lies behind shows through a wire, but the depth is that of the wire. */
export const THIN=.99
/** Does a wire hang here, if only in one of the four samples of the point? Leaves and their edges leave far smaller marks. */
export const thin=(mark:F)=>mark.greaterThan(.8).and(mark.lessThan(.9985))
/** Do leaves hang here, in most samples of the point? */
export const leafy=(mark:F)=>mark.lessThan(.5)
