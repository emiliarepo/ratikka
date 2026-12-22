import type {Texture} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,abs,cross,dot,float,fract,inverseSqrt,max,screenCoordinate,select,vec2,vec3} from 'three/tsl'
import {four,number,pair} from '../gpu/nodes.js'
import {pick,pictureNode} from '../gpu/passes.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** Metres from the eye to every pixel, and the ray through each. Places count
 * from the lower left corner, 0 to 1. */
export function createSpace(picture:Texture,ranges:Texture){
  const image:TextureNode=pictureNode(picture),range=pictureNode(ranges)
  const pixel=pair(),size=pair(1,1),frustum=four(1,1),outside=number()
  const ray=(uv:V2)=>vec3(uv.mul(2).sub(1).add(frustum.zw).mul(frustum.xy),-1)
  const rangeAt=(uv:V2):F=>pick(range,uv,size).r
  const eyeAt=(uv:V2):V3=>ray(uv).mul(rangeAt(uv))
  // Take the side that lies in one plane with this point. One over the distance is linear on a plane, so the
  // next two pixels foretell this one. Neither a skyline nor a line painted on the road then bends the normal.
  const slope=(p:V3,uv:V2,by:V2)=>{
    const a=eyeAt(uv.add(by)).toVar(),b=eyeAt(uv.sub(by)).toVar(),here=float(1).div(p.z)
    const miss=(near:V3,far:F)=>abs(float(-2).div(near.z).sub(float(1).div(far)).add(here))
    return select(miss(a,rangeAt(uv.add(by.mul(2)))).lessThan(miss(b,rangeAt(uv.sub(by.mul(2))))),a.sub(p),p.sub(b))
  }
  const normalAt=Fn(([p,uv]:[V3,V2])=>{
    const n=cross(slope(p,uv,vec2(pixel.x,0)),slope(p,uv,vec2(0,pixel.y))).toVar()
    return n.mul(inverseSqrt(max(dot(n,n),1e-18)))
  })
  return {image,pixel,size,frustum,outside,ray,rangeAt,eyeAt,normalAt}
}
export type Space=ReturnType<typeof createSpace>

/** A steady pattern that differs from pixel to pixel. */
const speckled=(at:V2)=>fract(float(52.982).mul(fract(dot(at,vec2(.06711056,.00583715)))))
export const speckle=()=>speckled(screenCoordinate.xy)
/** A second pattern that has nothing to do with the first. */
export const speckleToo=()=>speckled(screenCoordinate.yx.add(vec2(47.3,17.9)))
