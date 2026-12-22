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
  // One-sided differences avoid normals stretched across the skyline.
  const slope=(p:V3,uv:V2,by:V2)=>{
    const a=eyeAt(uv.add(by)).sub(p).toVar(),b=p.sub(eyeAt(uv.sub(by))).toVar()
    return select(abs(a.z).lessThan(abs(b.z)),a,b)
  }
  const normalAt=Fn(([p,uv]:[V3,V2])=>{
    const n=cross(slope(p,uv,vec2(pixel.x,0)),slope(p,uv,vec2(0,pixel.y))).toVar()
    return n.mul(inverseSqrt(max(dot(n,n),1e-18)))
  })
  return {image,pixel,size,frustum,outside,ray,rangeAt,eyeAt,normalAt}
}
export type Space=ReturnType<typeof createSpace>

/** A steady pattern that differs from pixel to pixel. */
export const speckle=()=>fract(float(52.982).mul(fract(dot(screenCoordinate.xy,vec2(.06711056,.00583715)))))
