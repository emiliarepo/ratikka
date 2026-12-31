import type {Node} from 'three/webgpu'
import {abs,bool,float,max,min,mix,select,sign,smoothstep,sqrt,step,vec2,vec3} from 'three/tsl'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
const one=float(1)

/** How old a house looks to its joiner. Shaders count from 1, and 0 is a wall that has no models. */
export const AGES=['jugend','classic','functional','modern','timber'] as const
export type Age=typeof AGES[number]
export function ageOf(kind:string,year?:number|null):Age|undefined{
  if(kind==='jugend')return 'jugend'
  if(kind==='classic'||kind==='civic')return 'classic'
  if(kind==='timber'||kind==='small'&&!!year&&year<1945)return 'timber'
  // The big stone houses of the twenties still have casements with bars and doors with panels.
  if(kind==='functional'&&!!year&&year<1932)return 'classic'
  if(kind==='functional'||kind==='apartment'||kind==='small'||kind==='office'&&!!year&&year<1970)return year&&year>=1985?'modern':'functional'
  if(kind==='waterfront'||kind==='modern'||kind==='campus'||kind==='office')return 'modern'
}
/** What the painted window takes over from scripts/models/windows.py, for each of the ages: where the post between the leaves stands, from
 * the middle in shares of half the width, and in metres how wide the moulding is and how far the sill reaches past the opening. */
export const POSTS=[0,0,.49,.4,0] as const
const MOULDINGS=[.15,.148,.012,.006,.115]
export const SILLS=[.17,.19,.06,0,.13]
const pick=(age:F,of:readonly number[])=>of.slice(0,-1).reduceRight<F>((rest,v,i)=>select(age.lessThan(i+1.5),v,rest),float(of[of.length-1]))
export const postOf=(age:F)=>pick(age,POSTS),mouldingOf=(age:F)=>pick(age,MOULDINGS),sillOf=(age:F)=>pick(age,SILLS)
/** In metres how deep the glass lies behind the wall, and how far the moulding beside it and the sill below it stand out. */
export const DEPTHS=[.179,.179,.099,.124,.044] as const
const LIPS=[.057,.065,0,0,.024]
export const LEDGES=[.12,.16,.035,.03,.105]
export const depthOf=(age:F)=>pick(age,DEPTHS)

interface Glass {
  /** Metres from the middle of the window and above its sill. */
  at:V2
  half:F;high:F
  post:F
}
/** The leaf that a point of the glass belongs to. Each hangs in its own way, so the picture in the glass breaks at the post between two:
 * where the point lies in it, from -1 to 1, and which of the two it is. */
export function leafOf({at,half,high,post}:Glass){
  const bar=post.mul(half),right=at.x.greaterThan(bar),wide=max(.02,select(right,half.sub(bar),half.add(bar)).mul(.5))
  return {right,at:vec2(at.x.sub(select(right,bar.add(wide),bar.sub(wide))).div(wide),at.y.div(max(.1,high)).mul(2).sub(1)).clamp(-1,1)}
}
/** The three dice of a leaf, from those of its window. */
export const diceOf=(right:Node<'bool'>,{x:tint,y:room,z:glass}:V3)=>select(right,vec3(tint,glass,room),vec3(room,tint,glass)) as unknown as V3

/** What the side of an opening gets of the lamp behind its glass, `out` metres in front of that. */
export const sideLit=(out:F)=>one.sub(out.div(sqrt(out.mul(out).add(.8)))).mul(.34)
/** What somebody sees of the glass who looks along the wall, where `at` is a point of the wall and not of the glass, and `slope` how far the
 * view moves for every metre towards the camera. `gap` is in metres how far the sides and the sill are from hiding the glass there, below 0 where
 * they do. `share` is how much of the whole glass is free. `out` is how far in front of the glass the view meets the side that hides it. */
export function freeOf({at,half,high}:Omit<Glass,'post'>,age:F,slope:V2){
  const deep=depthOf(age).toVar(),lip=pick(age,LIPS).toVar(),ledge=pick(age,LEDGES).toVar(),steep=max(abs(slope),vec2(.001)).toVar()
  const on=at.sub(slope.mul(deep)).toVar(),before=at.x.add(slope.x.mul(lip))
  const gap=vec2(half.sub(max(abs(on.x),abs(before))),min(min(on.y,at.y.add(slope.y.mul(ledge))),high.sub(on.y)))
  const covered=vec2(steep.x.mul(deep.add(lip)).div(half.mul(2)),steep.y.mul(deep.add(select(slope.y.lessThan(0),ledge,0))).div(high))
  const free=one.sub(covered.clamp(0,1))
  const way=min(half.add(at.x.mul(sign(slope.x))).div(steep.x),select(slope.y.lessThan(0),high.sub(at.y),at.y).div(steep.y))
  return {gap,share:free.x.mul(free.y),out:deep.sub(way).clamp(0,deep)}
}

/** How much of a pixel the wood of a window covers, as far as its model has any. */
export function woodOf({at,half,high,post}:Glass,age:F,pixel:V2){
  const is=(n:number)=>step(n-.5,age).mul(step(age,n+.5)),soft=(d:F,w:number,aa:F)=>one.sub(smoothstep(float(w).sub(aa),float(w).add(aa),d))
  const bar=post.mul(half),off=at.x.sub(bar).toVar(),t=at.y.div(max(.1,high)).toVar(),side=min(half.sub(at.x),at.x.add(half)),end=min(at.y,high.sub(at.y))
  const rim=max(soft(side,.077,pixel.x),soft(end,.077,pixel.y)),posts=soft(abs(off),.046,pixel.x)
  const level=(share:number,w:number)=>soft(abs(t.sub(share)).mul(high),w,pixel.y),upper=step(.66,t)
  const jugend=max(level(.66,.071),upper.mul(max(level(.83,.01),soft(abs(abs(at.x).sub(half.mul(.5))),.01,pixel.x))))
  const rails=is(1).mul(jugend).add(is(2).mul(max(level(.35,.01),level(.68,.01)))).add(is(3).mul(level(.3,.01)).mul(step(0,off))).add(is(5).mul(max(level(.68,.071),level(.36,.01))))
  return max(rim,max(posts,rails))
}

interface Cloth {
  /** Metres from the middle of the window and above its sill, on the plane of the cloth. */
  at:V2
  half:F;high:F
  /** The dice of the window: tint, room and glass. */
  own:V3
  office?:Node<'bool'>
  pixel:V2
}
/** Which windows have curtains and which a blind, by the die of the room. An office has no curtains. */
export const CURTAINS=.46,BLINDS=.7,OFFICE_BLINDS=.5
/** What hangs in a room: how much of the pixel it covers. Two lengths of cloth hang down or are tied back, or a blind is let down some way. */
export function clothOver({at,half,high,own:{x:tint,y:room},office=bool(false),pixel}:Cloth){
  const fall=one.sub(at.y.div(max(.1,high))).clamp(0,1).toVar()
  const tied=mix(.197,.743,smoothstep(0,.6,fall)),inner=select(tint.greaterThan(.5),tied,fall.mul(-.06).add(.48)).mul(half)
  const sides=smoothstep(pixel.x.negate(),pixel.x,abs(at.x).sub(inner))
  const hem=max(0,tint.sub(.3)).mul(1.3).min(.95).mul(high),blind=smoothstep(pixel.y.negate(),pixel.y,at.y.sub(hem))
  return select(room.lessThan(CURTAINS).and(office.not()),sides,select(room.greaterThan(select(office,OFFICE_BLINDS,BLINDS)),blind,0)) as unknown as F
}
/** The niche behind the window, between its glass and the room: how much of the pixel shows its sides. */
export const nicheOver=(at:V2,half:F,high:F,pixel:F)=>smoothstep(pixel.negate(),pixel,max(abs(at.x).sub(half),max(at.y.negate(),at.y.sub(high))))
