import type {Frustum,Matrix4,PerspectiveCamera} from 'three'

/** A copy of the eye for a picture of its own. `Camera.copy` forgets the kind of
 * depth, and the display would then undo changes to the projection. */
export function copyEye(eye:PerspectiveCamera,from:PerspectiveCamera){
  eye.copy(from,false)
  return Object.assign(eye,{_reversedDepth:from.reversedDepth})
}

/** The eyes that draw what water mirrors. */
export const MIRRORS=new WeakSet<object>()

/** What an eye sees, for either kind of depth on either kind of graphics. */
export const frustumOf=(frustum:Frustum,clip:Matrix4,eye:Pick<PerspectiveCamera,'coordinateSystem'|'reversedDepth'>)=>
  frustum.setFromProjectionMatrix(clip,eye.coordinateSystem,eye.reversedDepth)
