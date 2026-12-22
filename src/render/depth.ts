import {DepthTexture,FloatType,UnsignedIntType,WebGLCoordinateSystem,type Frustum,type Matrix4,type PerspectiveCamera} from 'three'

// Reversed depth in floating point holds the whole city from 6 cm to 8 km, and
// leaves depth to the rasteriser. Logarithmic depth needs it written by every
// shader, so the graphics chip shades hidden surfaces in full. It remains for
// displays without control over clip space.
type Display={capabilities?:{reversedDepthBuffer:boolean}}
export const reversed=(display:Display)=>display.capabilities?.reversedDepthBuffer===true

/** Whether to reverse depth here. Phones wait until someone has tried it on one.
 * For bug reports, `?depth=log` and `?depth=reversed` choose for themselves. */
export function canReverse(phone:boolean){
  const wanted=new URLSearchParams(location.search).get('depth')
  if(wanted==='log'||phone&&wanted!=='reversed')return false
  try{
    const gl=new OffscreenCanvas(1,1).getContext('webgl2')
    const able=!!gl?.getExtension('EXT_clip_control')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return able
  }catch{return false}
}

/** Depth for a picture of the city. A fixed-point buffer is too coarse when reversed. */
export const cityDepth=(display:Display,width=1,height=1)=>
  new DepthTexture(width,height,reversed(display)?FloatType:UnsignedIntType)

export const reverseEye=(eye:PerspectiveCamera,on:boolean)=>Object.assign(eye,{_reversedDepth:on})

/** A copy of the eye for a picture of its own. `Camera.copy` forgets the kind of
 * depth, and the display would then undo changes to the projection. */
export function copyEye(eye:PerspectiveCamera,from:PerspectiveCamera){
  eye.copy(from,false)
  return reverseEye(eye,from.reversedDepth)
}

export const frustumOf=(frustum:Frustum,clip:Matrix4,eye:{reversedDepth:boolean})=>
  frustum.setFromProjectionMatrix(clip,WebGLCoordinateSystem,eye.reversedDepth)
