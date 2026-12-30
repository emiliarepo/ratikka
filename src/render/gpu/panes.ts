import type {Node} from 'three/webgpu'
import {abs,cos,cross,dot,float,inverseSqrt,length,max,select,sin,vec3} from 'three/tsl'

type F=Node<'float'>
type V3=Node<'vec3'>

/** Half the width and half the height of a bright window, and how bright its face is for each watt of its lamp. */
export type Pane=readonly [wide:number,tall:number,face:number]

const unit=(v:V3)=>v.mul(inverseSqrt(max(dot(v,v),.00001))).toVar()
/** The part of the light of a bright shape that comes in past one of its edges, seen from where both ends are one metre away.
 * The fraction stands for an arc cosine, which would be slow (Heitz and Hill, 2017). */
function edge(a:V3,b:V3){
  const x=dot(a,b).toVar(),y=abs(x).toVar()
  const v=y.mul(.0145206).add(.4965155).mul(y).add(.8543985).div(y.add(4.1616724).mul(y).add(3.417594)).toVar()
  return cross(a,b).mul(select(x.greaterThan(0),v,inverseSqrt(max(float(1).sub(x.mul(x)),.0000001)).mul(.5).sub(v)))
}
/** How much of what a surface sees is a window: 0 for none of it and 1 for all. The middle of the window is `delta` away, it faces
 * `turn`, an angle around the vertical, and `normal` is the way that the surface faces. Close by it is a wide soft patch in the
 * shape of the window, and far away it is no more than a lamp. */
export function seen(delta:V3,normal:V3,turn:F,wide:F,tall:F):F{
  const across=vec3(cos(turn),0,sin(turn).negate()).mul(wide).toVar(),up=vec3(0,tall,0)
  const [a,b,c,d]=[delta.sub(across).sub(up),delta.add(across).sub(up),delta.add(across).add(up),delta.sub(across).add(up)].map(unit)
  const sum=edge(b,a).add(edge(c,b)).add(edge(d,c)).add(edge(a,d)).toVar(),whole=length(sum).toVar()
  // A window that is half below the horizon of the surface still gives some light.
  return max(whole.mul(whole).add(dot(sum,normal)).div(whole.add(1)),0)
}
/** The square of the metres to the nearest point of the window, taken as a level line. */
export function away(delta:V3,turn:F,wide:F){
  const along=abs(delta.x.mul(cos(turn)).sub(delta.z.mul(sin(turn)))).toVar(),past=max(along.sub(wide),0)
  return dot(delta,delta).sub(along.mul(along)).add(past.mul(past))
}
