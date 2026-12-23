import {DataTexture,HalfFloatType,LinearFilter} from 'three'
import type {Node} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,bool,clamp,float,floor,ivec2,length,max,select,smoothstep,vec2,vec3} from 'three/tsl'
import {number,triple} from '../../../render/gpu/nodes.js'
import {pictureNode} from '../../../render/gpu/passes.js'

type V3=Node<'vec3'>
// Fog and the size of a pane hide the rest of the city beyond this.
export const SIZE=768,FAR=420
/** Stands in for the grid while nobody needs it. */
export const nothing=new DataTexture(new Uint16Array(4),1,1,undefined,HalfFloatType)
nothing.minFilter=nothing.magFilter=LinearFilter
nothing.needsUpdate=true
/** Six views from `aroundEye` in one picture, with metres along the axis of each view in alpha. */
export const around=pictureNode(nothing),aroundEye=triple(),showing=number()
around.mergeable=false

// Place in the grid counted from its upper left, and the distance along the axis of that view.
const viewOf=(q:V3)=>{
  const m=abs(q).toVar(),reach=max(m.x,max(m.y,m.z)).toVar()
  const x=m.x.greaterThanEqual(m.y).and(m.x.greaterThanEqual(m.z)).toVar(),y=m.y.greaterThanEqual(m.z).toVar()
  const way=select(select(x,q.x,select(y,q.y,q.z)).lessThan(0),-1,1).toVar()
  const at=select(x,vec2(q.z.mul(way),q.y),select(y,vec2(q.x.mul(way),q.z),vec2(q.x.mul(way).negate(),q.y)))
  const own=clamp(at.div(reach).mul(vec2(.5,-.5)).add(.5),.5/SIZE,1-.5/SIZE)
  return vec3(own.add(vec2(select(x,0,select(y,1,2)),select(way.lessThan(0),1,0))).div(vec2(3,2)),reach).toVar()
}
const past=(q:V3)=>{
  const v=viewOf(q)
  return v.z.sub((around.load(ivec2(floor(v.xy.mul(vec2(SIZE*3,SIZE*2))))) as unknown as Node<'vec4'>).a)
}

/** Colour and distance seen from one point, traced for a reflection that starts
 * anywhere near it. A hit is placed in the world, so the picture in a pane does
 * not slide when the point moves. Hidden stretches use what lies past them. */
export const streetSeen=Fn(([p,r]:[V3,V3])=>{
  const a=p.sub(aroundEye).toVar(),q=a.toVar(),behind=a.toVar()
  // Far panes are small. Longer strides are enough for them.
  const last=float(0).toVar(),t=float(.3).toVar(),slipped=float(0).toVar(),stride=smoothstep(18,90,length(a)).mul(.2).add(1.135).toVar()
  const open=bool(false).toVar(),hidden=bool(false).toVar()
  Loop(52,()=>{
    If(t.greaterThanEqual(210),()=>{Break()})
    q.assign(a.add(r.mul(t)))
    If(past(q).lessThan(0),()=>{
      // A long way behind something is as good as a hit on it.
      If(hidden.and(last.sub(slipped).greaterThan(max(6,last.mul(.2)))),()=>{
        q.assign(behind)
        Break()
      })
      open.assign(true)
      hidden.assign(false)
    }).ElseIf(hidden,()=>{behind.assign(q)}).ElseIf(open,()=>{
      const lo=last.toVar(),hi=t.toVar()
      Loop(7,()=>{
        const mid=lo.add(hi).mul(.5).toVar()
        If(past(a.add(r.mul(mid))).greaterThan(0),()=>{hi.assign(mid)}).Else(()=>{lo.assign(mid)})
      })
      const at=a.add(r.mul(hi)).toVar()
      If(past(at).lessThan(hi.sub(lo).mul(2).add(hi.mul(.012)).add(.06)),()=>{
        q.assign(at)
        Break()
      })
      // The ray slipped behind an edge. It may come out again.
      hidden.assign(true)
      slipped.assign(hi)
      behind.assign(q)
    })
    last.assign(t)
    t.mulAssign(stride)
  })
  return (around.sample(viewOf(q).xy).level(float(0)) as unknown as Node<'vec4'>).rgb
})
