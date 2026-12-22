import type {Node} from 'three/webgpu'
import {Break,Fn,If,Loop,clamp,cos,countOneBits,cross,dot,float,floor,inverseSqrt,length,max,min,mix,normalize,pow,round,select,sin,smoothstep,uint,vec2,vec3} from 'three/tsl'
import type {Space} from './space.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type U=Node<'uint'>

/** Metres around a surface that can take light from it, and the metres of picture that are left unshaded beyond `FAR`. */
export const REACH=5,NEAR=110,FAR=210
/** How thick a thing is taken to be, as the picture shows only its front: metres right here, and more for each metre away.
 * People and posts then hide little, and the wall of a house leaves no gap between two taps. */
const THICK=.12,THICKER=.42
const SECTORS=32
/** Houses, kerbs and trees farther off than `REACH` take light too, and most where something near already does. */
const DEPTH=3

/** The share of the sky that a surface sees past its surroundings, 0 to 1. A slice through the
 * line of sight is cut into 32 sectors, and each thing on the way fills those that lie behind it.
 * A post or a wire so hides a narrow strip, where a horizon would lose all that lies below it. */
export function skySeen({pixel,frustum,eyeAt}:Pick<Space,'pixel'|'frustum'|'eyeAt'>,slices:number,steps:number){
  return (uv:V2,p:V3,n:V3,seed:F,shift:F)=>{
    const depth=p.z.negate().toVar(),v=normalize(p.negate()).toVar(),open=float(0).toVar(),whole=float(0).toVar()
    // Pixels to a metre at this distance.
    const scale=float(1).div(depth.mul(2).mul(pixel.y).mul(frustum.y)).toVar()
    const wide=min(scale.mul(REACH),float(.34).div(pixel.y)).toVar()
    Loop(slices,({i}:{i:Node<'int'>})=>{
      const angle=float(i).add(seed).mul(Math.PI/slices).toVar(),way=vec2(cos(angle),sin(angle)).toVar()
      const side=vec3(way,0).toVar(),across=normalize(cross(side,v)).toVar(),along=cross(v,across).toVar()
      // The surface normal within the slice: its lean from the eye, and how much of it lies in there.
      const flat=n.sub(across.mul(dot(n,across))).toVar(),share=max(length(flat),1e-4).toVar()
      const lean=dot(flat,along).div(share).toVar(),face=dot(flat,v).div(share).toVar()
      const filled=uint(0).toVar()
      /** Where a direction meets the half circle over the surface, 0 to 1. Even steps carry even light.
       * What lies below the surface meets it at the end on its own side. */
      const spot=(d:V3,end:number)=>{
        const a=dot(d,along),b=dot(d,v),k=inverseSqrt(max(a.mul(a).add(b.mul(b)),1e-9)).toVar()
        const rise=a.mul(face).sub(b.mul(lean)).mul(k).toVar(),front=a.mul(lean).add(b.mul(face))
        return select(front.lessThan(.07),float(end),rise.mul(.5).add(.5)) as unknown as F
      }
      for(const sign of [1,-1])Loop(steps,({i:k}:{i:Node<'int'>})=>{
        const t=float(k).add(shift).div(steps).toVar()
        const away=round(way.mul(sign).mul(wide.mul(t).mul(t).add(1.2).add(float(k)))).mul(pixel).toVar(),q=uv.add(away).toVar()
        If(min(min(q.x,q.y),min(q.x.oneMinus(),q.y.oneMinus())).lessThan(0),()=>{Break()})
        const d=eyeAt(q).sub(p).toVar(),r2=dot(d,d).toVar()
        // Lines painted on the road are drawn a little in front of it, more so far off, and must not cast shade.
        If(r2.lessThan(REACH*REACH).and(dot(d,n).greaterThan(depth.mul(depth).mul(.00006).add(depth.mul(.0015)).add(.03))),()=>{
          // Far bodies are thicker in the picture's own coarse steps, and those at the end of the reach fade.
          const body=r2.sqrt().mul(THICKER).add(depth.mul(.004).add(THICK)).mul(smoothstep(REACH*REACH,REACH*REACH*.5,r2)).toVar()
          const a=spot(d,sign>0?1:0).toVar(),b=spot(d.sub(v.mul(body)),sign>0?1:0).toVar(),low=min(a,b).toVar(),high=max(a,b)
          const first=uint(floor(low.mul(SECTORS).add(.5)).min(SECTORS)).toVar(),count=uint(floor(high.mul(SECTORS).add(.5)).min(SECTORS)).sub(first).toVar() as unknown as U
          If(count.greaterThan(uint(0)).and(first.lessThan(uint(32))),()=>{
            // A shift by all 32 places has no defined result.
            const bits=select(count.greaterThanEqual(uint(32)),uint(0xffffffff),uint(1).shiftLeft(count).sub(uint(1))) as unknown as U
            filled.assign(filled.bitOr(bits.shiftLeft(first.bitAnd(uint(31)))))
          })
        })
      })
      open.addAssign(share.mul(float(1).sub(float(countOneBits(filled) as unknown as F).div(SECTORS))))
      whole.addAssign(share)
    })
    return open.div(whole)
  }
}

/** Short shadows towards the sun, for wheels, kerbs, benches and feet that the sun map is too coarse for.
 * The share of the sun that is blocked. */
export const contactShadow=({frustum,rangeAt}:Pick<Space,'frustum'|'rangeAt'>,sunEye:V3,steps:number)=>(p:V3,n:V3,seed:F)=>{
  const depth=p.z.negate().toVar(),shade=float(0).toVar(),reach=mix(.5,1.1,smoothstep(4,30,depth)).toVar()
  const start=p.add(n.mul(depth.mul(.0016).add(.012))).toVar()
  Loop(steps,({i}:{i:Node<'int'>})=>{
    const t=float(i).add(seed).div(steps).toVar(),q=start.add(sunEye.mul(reach.mul(t).mul(t).add(.02))).toVar()
    If(q.z.greaterThan(-.1),()=>{Break()})
    const at=q.xy.div(q.z.negate().mul(frustum.xy)).sub(frustum.zw).mul(.5).add(.5).toVar()
    If(min(min(at.x,at.y),min(at.x.oneMinus(),at.y.oneMinus())).lessThan(.002),()=>{Break()})
    const behind=q.z.negate().sub(rangeAt(at)).toVar(),slack=depth.mul(.0012).add(.012)
    If(behind.greaterThan(slack).and(behind.lessThan(.42)),()=>{
      shade.assign(float(1).sub(smoothstep(.55,1,t)))
      Break()
    })
  })
  return shade
}

/** What is left of the sky's light on a surface of this colour. Light bounces about in a bright corner. */
export const shaded=(open:F,colour:V3)=>{
  const a=clamp(colour,0,.8).toVar(),v=vec3(pow(open,DEPTH)).toVar()
  const curve=v.mul(v.mul(a.mul(2.0404).sub(.3324)).sub(a.mul(4.7951).sub(.6417))).add(a.mul(2.7552).add(.6903)).mul(v)
  return max(v,curve)
}
