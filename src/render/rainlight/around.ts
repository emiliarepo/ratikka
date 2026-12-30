import {DataTexture,HalfFloatType,LinearFilter,LinearMipmapLinearFilter} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,clamp,dot,exp2,float,int,length,log2,max,min,mix,select,vec2,vec3} from 'three/tsl'
import {number,pair,triple} from '../gpu/nodes.js'
import {passPicture,pictureNode} from '../gpu/passes.js'

type V3=Node<'vec3'>
// Fog and the size of a pane hide the rest of the city beyond this.
export const FAR=420
/** Texels to a side of the views along each axis, and where they start. Straight up and down there is little to see. */
export const SIZES=[1024,512,1024] as const,STARTS=[0,1024,1536] as const,HIGH=1024
/** Each view holds a bit more than its sixth, as the eye has moved on since. */
export const MARGIN=1.12
export const WIDE=STARTS[2]+SIZES[2]
/** Rows of the sheet below the views for `streaks`, and where the last picture of the eye starts below them. */
export const ROWS=512,LAST=2*HIGH+ROWS
const LOOKS=8,END=210
/** Stands in for the grid while nobody needs it. */
export const nothing=new DataTexture(new Uint16Array(4),1,1,undefined,HalfFloatType)
nothing.minFilter=nothing.magFilter=LinearFilter
nothing.needsUpdate=true
/** Six views in one picture, along x, y and z, and below them the other way. Alpha is one over the metres along the axis of each view:
 * that runs evenly over a flat surface, so it may be blended. Each was drawn at its own moment, from its own place in `eyes`. The eye is at `aroundEye` now. */
export const around=pictureNode(nothing),aroundEye=triple(),eyes=Array.from({length:6},()=>triple()),showing=number()
/** 1 while one of the six views is drawn. Glass in there shows plain sky, as nobody can tell a mirror in a mirror. */
export const viewing=number()
around.mergeable=false
/** All that mirrors look into lies in one picture, as a shader has room for so few: the six views, the streaks, and the last picture of the eye. */
export const sheet=passPicture({generateMipmaps:true,minFilter:LinearMipmapLinearFilter}),texel=pair()
/** The sheet at a place counted in its texels from the upper left. */
export const smooth=(map:TextureNode,at:Node<'vec2'>,level:number|Node<'float'>=0)=>map.sample(at.mul(texel)).level(typeof level==='number'?float(level):level) as unknown as Node<'vec4'>

/** Which view holds a place in the world: the place in the grid counted from its upper left, and the distance along the axis of that view. */
export const viewOf=(p:V3,soft:number|Node<'float'>=.5)=>{
  const d=p.sub(aroundEye).toVar(),m=abs(d).toVar(),x=m.x.greaterThanEqual(m.y).and(m.x.greaterThanEqual(m.z)).toVar(),y=m.y.greaterThanEqual(m.z).toVar()
  const way=select(select(x,d.x,select(y,d.y,d.z)).lessThan(0),-1,1).toVar(),of=(from:number)=>select(x,eyes[from],select(y,eyes[from+1],eyes[from+2]))
  const q=p.sub(select(way.lessThan(0),of(3),of(0))).toVar(),reach=select(x,q.x,select(y,q.y,q.z)).mul(way).max(.02).toVar()
  const at=select(x,vec2(q.z.mul(way),q.y),select(y,vec2(q.x.mul(way),q.z),vec2(q.x.mul(way).negate(),q.y)))
  const size=select(x,float(SIZES[0]),select(y,float(SIZES[1]),float(SIZES[2]))).toVar()
  const own=clamp(at.div(reach.mul(MARGIN)).mul(vec2(.5,-.5)).add(.5).mul(size),soft,size.sub(soft))
  return vec3(own.add(vec2(select(x,float(STARTS[0]),select(y,float(STARTS[1]),float(STARTS[2]))),select(way.lessThan(0),float(HIGH),float(0)))),reach).toVar()
}
/** Where a reflection that starts at `p` meets the street, in metres along `r`. It looks which way the ray would end, sees how far the street is
 * there, and turns to that place on the ray. Between two rows of fronts it is there after a few looks, and a walk of fifty steps finds no more.
 * It stays between the last place in front of the street and the last one behind it. Without that, a fifth of the pixels in a pane swung to and
 * fro past the edges of things, and neighbours ended in different places. The second number is how far the street still lies off the ray at the
 * end, as a share of the way from the eye. What is `smeared` into a streak anyway needs half the looks. */
export const lookAround=(map:TextureNode)=>Fn(([p,r,smeared]:[V3,V3,Node<'bool'>])=>{
  const t=float(14).toVar(),front=float(0).toVar(),behind=float(END).toVar(),off=float(0).toVar(),from=p.sub(aroundEye).toVar()
  Loop(LOOKS,({i}:{i:Node<'int'>})=>{
    const q=p.add(r.mul(t)).toVar(),v=viewOf(q),share=v.z.mul(smooth(map,v.xy).a).max(1e-4).toVar()
    // At the end of the ray there is only the sky, or a house that the haze has.
    off.assign(select(t.greaterThanEqual(END).and(share.lessThan(1)),0,abs(share.sub(1))))
    If(off.lessThan(select(smeared,.04,.003)).or(i.equal(select(smeared,int(LOOKS/2-1),int(LOOKS-1)))),()=>{Break()})
    If(share.greaterThan(1),()=>{behind.assign(t)}).Else(()=>{front.assign(t)})
    // Where the ray comes closest to what is seen that way.
    const aim=dot(q.sub(aroundEye).div(share).sub(from),r).min(END).toVar()
    t.assign(select(aim.greaterThan(front).and(aim.lessThan(behind).or(behind.equal(END))),aim,front.add(behind).mul(.5)))
  })
  return vec2(t,off)
})
/** The light at a place `q` that a reflection from `p` meets, spread over `wide` metres for each metre of it. The further `off` the street
 * lies there, the softer it is: behind the edge of a thing nobody knows what the mirror sees, and its outline would come in loose dots. */
export const lightAround=(map:TextureNode,q:V3,p:V3,off:Node<'float'>,wide?:Node<'float'>)=>{
  const loose=off.sub(.03).mul(260),texels=wide?wide.mul(length(q.sub(p))).div(length(q.sub(aroundEye)).max(.3)).mul(HIGH/2/MARGIN).max(loose):loose
  const blur=log2(max(1,texels)).min(5).toVar()
  return smooth(map,viewOf(q,exp2(blur).mul(.5)).xy,blur).rgb
}
