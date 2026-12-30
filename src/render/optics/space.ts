import type {Texture} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,abs,cross,dot,float,floor,fract,int,inverseSqrt,ivec2,max,min,screenCoordinate,select,vec2,vec3} from 'three/tsl'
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
  return {image,range,pixel,size,frustum,outside,ray,rangeAt,eyeAt,normalAt}
}
export type Space=ReturnType<typeof createSpace>

/** The one pixel of the picture that a pixel of a smaller one stands for. The middle of a smaller pixel lies where four pixels meet. Some
 * count rows from the top and some from below, and each takes another of the four, so ask here. Else the light on the side of a car lies as
 * a white line on the snow below it. */
export const standsFor=(at:V2,pixel:V2)=>floor(at.div(pixel).add(.25)).add(.5).mul(pixel)

/** The metres to the farthest of the four samples in a pixel. */
export function farthestOf(depth:TextureNode,metres:V2,size:V2){
  depth.mergeable=false
  return (at:V2)=>{
    const q=ivec2(vec2(at.x,at.y.oneMinus()).mul(size).clamp(vec2(0),size.sub(1))).toVar()
    const [a,b,c,d]=[0,1,2,3].map(i=>min(metres.x.div((depth.load(q).level(int(i)).r as unknown as F).add(metres.y)),6e4).toVar())
    return max(max(a,b),max(c,d))
  }
}

/** A steady pattern that differs from pixel to pixel. */
export const speckle=()=>fract(float(52.982).mul(fract(dot(screenCoordinate.xy,vec2(.06711056,.00583715)))))
