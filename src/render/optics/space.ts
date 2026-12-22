import type {Texture} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,If,abs,cross,dot,float,fract,int,inverseSqrt,length,max,mix,normalize,screenCoordinate,select,smoothstep,step,vec2,vec3} from 'three/tsl'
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
  /** The normal of a flight of steps as a whole, once its steps are thinner than a pixel. Else they shade each other in waves. */
  const broadNormalAt=Fn(([p,uv]:[V3,V2])=>{
    const n=normalAt(p,uv).toVar(),far=p.z.negate().toVar()
    If(far.greaterThan(30),()=>{
      const x=vec2(pixel.x.mul(5),0),y=vec2(0,pixel.y.mul(5)),a=eyeAt(uv.add(x)).sub(eyeAt(uv.sub(x))).toVar(),b=eyeAt(uv.add(y)).sub(eyeAt(uv.sub(y))).toVar()
      const wide=normalize(cross(a,b)).toVar()
      // Only where the surface runs on. Corners and edges keep their own normal.
      n.assign(normalize(mix(n,wide,smoothstep(30,50,far).mul(smoothstep(.2,.4,dot(n,wide))).mul(step(max(length(a),length(b)),far.mul(.12))))))
    })
    return n
  })
  return {image,pixel,size,frustum,outside,ray,rangeAt,eyeAt,normalAt,broadNormalAt}
}
export type Space=ReturnType<typeof createSpace>

/** A steady pattern that differs from pixel to pixel. */
export const speckle=()=>fract(float(52.982).mul(fract(dot(screenCoordinate.xy,vec2(.06711056,.00583715)))))
/** Two patterns of 4 x 4 pixels, each with 16 even steps in its own order. A filter that counts every place of the
 * pattern once, like `smooth` in steps.ts, leaves nothing of them, where a random pattern leaves patches. */
export const woven=()=>{
  const x=int(screenCoordinate.x).bitAnd(int(3)).toVar(),y=int(screenCoordinate.y).bitAnd(int(3)).toVar()
  const even=(a:Node<'int'>,b:Node<'int'>)=>float(a.mul(4).add(b.add(a.mul(2)).bitAnd(int(3)))).add(.5).div(16).toVar()
  return [even(x,y),even(y.add(x).bitAnd(int(3)),x)]
}
