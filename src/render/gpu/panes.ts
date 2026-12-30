import type {Node} from 'three/webgpu'
import {abs,cos,cross,dot,float,fract,inverseSqrt,length,max,min,mix,select,sin,smoothstep,vec2,vec3} from 'three/tsl'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** Something upright in the light: where it stands, how high it is and how thick. */
export type Upright=readonly [x:number,y:number,z:number,high:number,radius:number]
/** Half the width and half the height of a bright window, how bright its face is for each watt of its lamp, into how many panes the posts
 * divide it, and what stands in its light. */
export type Pane=readonly [wide:number,tall:number,face:number,parts:number,shades?:readonly Upright[]]
/** The most things that one window throws shadows of. */
export const SHADES=4

const unit=(v:V3)=>v.mul(inverseSqrt(max(dot(v,v),.00001))).toVar()
/** The part of the light of a bright shape that comes in past one of its edges, seen from where both ends are one metre away.
 * The fraction stands for an arc cosine, which would be slow (Heitz and Hill, 2017). */
function edge(a:V3,b:V3){
  const x=dot(a,b).toVar(),y=abs(x).toVar()
  const v=y.mul(.0145206).add(.4965155).mul(y).add(.8543985).div(y.add(4.1616724).mul(y).add(3.417594)).toVar()
  return cross(a,b).mul(select(x.greaterThan(0),v,inverseSqrt(max(float(1).sub(x.mul(x)),.0000001)).mul(.5).sub(v)))
}
const along=(turn:F)=>vec3(cos(turn),0,sin(turn).negate())
/** How much of what a surface sees is a window: 0 for none of it and 1 for all. The middle of the window is `delta` away, it faces
 * `turn`, an angle around the vertical, and `normal` is the way that the surface faces. Close by it is a wide soft patch in the
 * shape of the window, and far away it is no more than a lamp. */
export function seen(delta:V3,normal:V3,turn:F,wide:F,tall:F):F{
  const across=along(turn).mul(wide).toVar(),up=vec3(0,tall,0)
  const [a,b,c,d]=[delta.sub(across).sub(up),delta.add(across).sub(up),delta.add(across).add(up),delta.sub(across).add(up)].map(unit)
  const sum=edge(b,a).add(edge(c,b)).add(edge(d,c)).add(edge(a,d)).toVar(),whole=length(sum).toVar()
  // A window that is half below the horizon of the surface still gives some light.
  return max(whole.mul(whole).add(dot(sum,normal)).div(whole.add(1)),0)
}
/** The square of the metres to the nearest point of the window, taken as a level line. */
export function away(delta:V3,turn:F,wide:F){
  const aside=abs(dot(delta,along(turn))).toVar(),past=max(aside.sub(wide),0)
  return dot(delta,delta).sub(aside.mul(aside)).add(past.mul(past))
}
/** The lamps hang this far behind the glass, in metres. Along the car there are many, so a row of panes throws its patches almost straight ahead,
 * as one lamp `ROW` metres behind it would. Through a single opening they are seen at a slant too, so its patch widens as from a lamp `LONE` metres behind. */
const DEEP=1.2,ROW=4,LONE=1.7
/** How far behind a window with so many parts its light seems to come from. */
export const behind=(parts:F):F=>select(parts.greaterThan(1.5),ROW,LONE)
/** Half the width of a post between two panes, and the light of one square metre of lamp. */
const POST=.11,LAMP=4.5
/** The way from a surface to the lamps behind a window, in metres. `before` is how far in front of the glass the surface lies. */
export function lampWay(delta:V3,turn:F,tall:F,before:F,row:F):V3{
  const aside=dot(delta,along(turn)).toVar()
  return vec3(sin(turn).negate(),0,cos(turn).negate()).mul(before.add(DEEP)).add(along(turn).mul(aside.mul(before.div(before.add(row))))).add(vec3(0,delta.y.add(tall.mul(1.15)),0))
}
/** The patch that the lamps behind a window throw through it: sharp close to the glass and softer further away, with the posts dark in between. */
export function thrown(delta:V3,normal:V3,way:V3,turn:F,wide:F,tall:F,parts:F,before:F,row:F):F{
  const soft=before.mul(.08).add(.04).toVar(),aside=dot(delta,along(turn)).mul(row).div(before.add(row)).toVar()
  // Where the light on its way here has passed the glass, up from the middle of it.
  const high=way.y.mul(before.div(before.add(DEEP))).sub(delta.y).toVar()
  // The lamps hang in two rows, so the edges above and below are the softest.
  const inside=(at:F,half:F,soft:F)=>smoothstep(soft.negate(),soft,half.sub(abs(at)))
  const pitch=wide.mul(2).div(parts).toVar(),part=fract(aside.add(wide).div(pitch)).toVar()
  const posts=smoothstep(float(POST).sub(soft),soft.add(POST),min(part,part.oneMinus()).mul(pitch))
  const far=dot(way,way).toVar()
  return inside(aside,wide,soft).mul(inside(high,tall,soft.mul(2))).mul(select(parts.greaterThan(1.5),posts,1)).mul(max(dot(normal,way),0)).mul(inverseSqrt(far)).div(far).mul(LAMP)
}
/** How much of the light along `way` something upright leaves over at a surface. It stands `gap` metres from the surface as seen from above, its
 * foot is `foot` metres higher, and the further off it is, the softer is its shadow. */
export function left(way:V3,gap:V2,foot:F,high:F,radius:F):F{
  const run=max(length(way.xz),.01).toVar(),ahead=way.xz.div(run).toVar(),far=dot(gap,ahead).toVar()
  const aside=abs(gap.x.mul(ahead.y).sub(gap.y.mul(ahead.x))),soft=max(far,0).mul(.13).add(.03).toVar()
  const wide=smoothstep(soft.negate(),soft,radius.sub(aside)).mul(min(radius.div(soft),1))
  const above=smoothstep(soft.negate(),soft,foot.add(high).sub(way.y.mul(far).div(run)))
  return mix(1,0,wide.mul(above).mul(smoothstep(0,.12,far)))
}
/** Where a mirror at the surface that throws its light to `eye` would show the window, or the point of it that comes closest to that. */
export function glossWay(delta:V3,normal:V3,eye:V3,turn:F,wide:F,tall:F,before:F):V3{
  const mirror=normal.mul(dot(normal,eye).mul(2)).sub(eye).toVar(),front=vec3(sin(turn),0,cos(turn)),speed=max(dot(mirror,front).negate(),.02)
  const off=mirror.mul(before.div(speed)).sub(delta).toVar(),across=along(turn).toVar()
  return delta.add(across.mul(dot(off,across).clamp(wide.negate(),wide))).add(vec3(0,off.y.clamp(tall.negate(),tall),0))
}
