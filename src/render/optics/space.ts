import type {Texture} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,abs,cross,dot,float,floor,fract,int,inverseSqrt,ivec2,max,min,screenCoordinate,select,vec2,vec3} from 'three/tsl'
import {four,number,pair} from '../gpu/nodes.js'
import {initialLevel} from '../levels.js'
import {pick,pictureNode} from '../gpu/passes.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** The middle of the point that holds a place, in a picture of `size` points, and the way to the next one. A step as wide as a point of the finer
 * finished picture can end where it began. There is no slope then, and wet ground had a dark line in every fourth row. */
export const middleOf=(uv:V2,size:V2)=>floor(uv.mul(size)).add(.5).div(size),pointOf=(size:V2)=>vec2(1).div(size)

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
    if(initialLevel.passes<3)return select(abs(a.z).lessThan(abs(b.z)),a,b)
    // Along the ground one row of the picture lies metres behind the next, as far as a wheel stands from it, so the nearer neighbour may be the wheel. On a plane one
    // over the metres grows evenly from point to point, so the side that goes on evenly for two points is the surface.
    const at=(far:number)=>float(1).div(rangeAt(uv.add(by.mul(far)))),own=float(-1).div(p.z).toVar(),bend=(way:number)=>abs(at(way).mul(2).sub(at(way*2)).sub(own))
    return select(bend(1).lessThan(bend(-1)),a,b)
  }
  const facing=(step:V2)=>Fn(([p,uv]:[V3,V2])=>{
    const n=cross(slope(p,uv,vec2(step.x,0)),slope(p,uv,vec2(0,step.y))).toVar()
    return n.mul(inverseSqrt(max(dot(n,n),1e-18)))
  })
  const normalAt=facing(pixel),fromFiner=facing(pointOf(size))
  /** The same for whatever is drawn over the finished picture. That has more points than the metres have. */
  const normalUnder=(uv:V2)=>{const at=middleOf(uv,size).toVar();return fromFiner(eyeAt(at),at)}
  return {image,pixel,size,frustum,outside,ray,rangeAt,eyeAt,normalAt,normalUnder}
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
