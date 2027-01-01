import type {Node} from 'three/webgpu'
import {boxShade} from './box-shade.js'
import {abs,atan,clamp,cos,cross,dot,float,fract,inverseSqrt,length,max,min,mix,normalize,pow,select,sin,smoothstep,sqrt,vec2,vec3} from 'three/tsl'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** Something upright in the light: where it stands, how high it is and how thick. */
export type Upright=readonly [x:number,y:number,z:number,high:number,radius:number]
/** Half the width and half the height of a bright window, how bright its face is for each watt of its lamp, into how many panes the posts
 * divide it, and what stands in its light. */
export type Pane=readonly [wide:number,tall:number,face:number,parts:number,shades?:readonly Upright[],blocks?:readonly Block[]]
/** A vehicle in the light: its middle and half its height, the way it points, and half its width and length. */
export type Block=readonly [x:number,y:number,z:number,high:number,u:number,v:number,wide:number,long:number]
/** The most things that one window throws shadows of, and the most vehicles. */
export const SHADES=4,BLOCKS=3
/** Metres that the light of a shop reaches, and from what reach on a window fades as a wide bright area does. */
export const SHOP_REACH=26,LONG=12
/** Metres within which the lamps behind the glass of a shop still draw patches. Further out only the glow of the whole window is left. */
const PATCH=8
/** How much of those patches a shop throws. Its lamps shine down on what it sells. With all of it the pavement at the glass was four times as bright as in light
 * that is followed ray by ray. */
const THROWN=.08

/** A way in the world as a window that faces `front` has it: along the glass, up and towards the glass. */
export const turned=(v:V3,front:V2):V3=>vec3(dot(v.xz,vec2(front.y,front.x.negate())),v.y,dot(v.xz,front).negate())
/** The way that the light of a window comes from, as `turned` gives it, and as long as the share of its sight that the window takes from a surface that faces it straight.
 * The middle of the window is `delta` away. The window counts as a bright line as long as it is wide, which is exact from some way off and costs a third of the sum over
 * its four edges. */
export function sight(delta:V3,wide:F,tall:F):V3{
  const off=delta.y.mul(delta.y).add(delta.z.mul(delta.z)).add(tall.mul(tall).mul(.4)).toVar(),near=inverseSqrt(off).toVar()
  const from=delta.x.sub(wide).toVar(),to=delta.x.add(wide).toVar(),a=float(1).div(off.add(from.mul(from))).toVar(),b=float(1).div(off.add(to.mul(to))).toVar()
  const middle=to.mul(b).sub(from.mul(a)).add(atan(wide.mul(2).div(near),off.add(from.mul(to))).mul(near)).mul(near).mul(near).toVar()
  return vec3(a.sub(b),delta.y.mul(middle),delta.z.mul(middle)).mul(delta.z.mul(tall).div(Math.PI))
}
/** How much of what a surface sees is a window: 0 for none of it and 1 for all. The surface faces `normal`, as `turned` gives it. */
export const seen=(delta:V3,normal:V3,wide:F,tall:F):F=>max(dot(normal,sight(delta,wide,tall)),0)
/** How much of what a rough stone mirrors is a window: the share of its small faces that show the glass to the eye, and what each of them gives back. `view` is the way
 * to the eye, and all ways are as `turned` gives them. The slopes of the faces along the view and across are taken each for itself, which keeps the sum within a third
 * of the exact one. */
export function gleam(delta:V3,normal:V3,view:V3,wide:F,tall:F,rough:F):F{
  const across=normalize(vec3(1,0,0).sub(normal.mul(normal.x)).add(vec3(0,0,.0001))).toVar(),along=cross(normal,across).toVar(),up=dot(normal,view).max(.05).toVar()
  const mirrored=normal.mul(up.mul(2)).sub(view).toVar(),reach=delta.z.div(max(mirrored.z,.05)).toVar(),spread=rough.mul(rough).max(.03).toVar(),flat=spread.mul(spread).toVar()
  // The place in the glass that a smooth stone would show, or the nearest to it.
  const x=clamp(mirrored.x.mul(reach),delta.x.sub(wide),delta.x.add(wide)).toVar(),y=clamp(mirrored.y.mul(reach),delta.y.sub(tall),delta.y.add(tall)).toVar()
  const below=(x:F,y:F,axis:V3)=>{
    const half=view.add(normalize(vec3(x,y,delta.z))).toVar(),slope=dot(half,axis).div(dot(half,normal).max(.05)).toVar()
    return slope.mul(inverseSqrt(flat.add(slope.mul(slope)))).mul(.5)
  }
  const share=abs(below(delta.x.add(wide),y,across).sub(below(delta.x.sub(wide),y,across))).mul(abs(below(x,delta.y.add(tall),along).sub(below(x,delta.y.sub(tall),along))))
  const light=normalize(vec3(x,y,delta.z)).toVar(),half=normalize(view.add(light)).toVar(),met=max(dot(normal,light),0).toVar(),turn=dot(view,half).toVar()
  const past=(to:F)=>to.mul(to).mul(flat.oneMinus()).add(flat).sqrt()
  const hidden=met.mul(2).div(met.mul(past(up)).add(up.mul(past(met))).add(.00001))
  return share.mul(hidden).mul(pow(turn.oneMinus().max(0),5).mul(.96).add(.04)).mul(turn).div(dot(half,normal).max(.1))
}
/** The way that a window of the list looks, by the last number of its light. */
export const frontOf=(turn:F):V2=>vec2(sin(turn),cos(turn))
/** Metres from the glass of a shop over which its light passes from each pixel to the points of `shop-air.ts`, which are too far apart for what is sharp beside it. */
const HANDS=[3,10] as const
export const NEAR_SHOP=HANDS[1]
/** How much of the light of a shop each pixel still adds up by itself. `gap` is the square of the metres to it. */
export const nearby=(gap:F):F=>smoothstep(...HANDS,sqrt(gap)).oneMinus()
/** The square of the metres to the nearest point of the window, taken as a level line. */
export function away({x,y,z}:V3,wide:F){
  const past=max(abs(x).sub(wide),0)
  return y.mul(y).add(z.mul(z)).add(past.mul(past))
}
/** What is left at the end of the reach: of the light from the whole face of a window, and of the patches that its lamps throw. The face fades by its own size and distance already (`seen`).
 * With one more fade over 8 m on top, the light of a shop ended at the kerb. The windows of a tram keep that, as there are many. `gap` is the square of the metres to it. */
export function fades(gap:F,room:F):V2{
  const part=gap.div(room.mul(room)).toVar(),short=max(part.oneMinus(),0).toVar(),long=max(part.mul(part).oneMinus(),0).toVar(),near=max(gap.div(PATCH*PATCH).oneMinus(),0).toVar()
  return select(room.greaterThan(LONG),vec2(long.mul(long),near.mul(near).mul(THROWN)),vec2(short.mul(short)))
}
/** The lamps hang this far behind the glass, in metres. Along the car there are many, so a row of panes throws its patches almost straight ahead,
 * as one lamp `ROW` metres behind it would. Through a single opening they are seen at a slant too, so its patch widens as from a lamp `LONE` metres behind. */
const DEEP=1.2,ROW=4,LONE=2.8
/** How far behind a window with so many parts its light seems to come from. */
export const behind=(parts:F):F=>select(parts.greaterThan(1.5),ROW,LONE)
/** Half the width of a post between two panes, and the light of one square metre of lamp. */
const POST=.11,LAMP=4.5
/** The way from a surface to the lamps behind a window, in metres. */
export const lampWay=(delta:V3,tall:F,row:F):V3=>vec3(delta.x.mul(delta.z.div(delta.z.add(row))),delta.y.add(tall.mul(1.15)),delta.z.add(DEEP))
/** Whether a surface sees any part of a window or of the lamps behind it. `seen` and `thrown` are 0 for one that looks away. */
export const facesWindow=(delta:V3,normal:V3,way:V3,wide:F)=>dot(normal,delta).add(abs(normal.x).mul(wide)).greaterThan(0).or(dot(normal,way).greaterThan(0))
/** The patch that the lamps behind a window throw through it: sharp close to the glass and softer further away, with the posts dark in between.
 * Along a row of windows many lamps shine through each pane, so its edges melt within a few metres. */
export function thrown(delta:V3,normal:V3,way:V3,wide:F,tall:F,parts:F):F{
  const before=delta.z,soft=before.mul(select(parts.greaterThan(1.5),.17,.08)).add(.04).toVar(),aside=delta.x.sub(way.x).toVar()
  // Where the light on its way here has passed the glass, up from the middle of it.
  const high=way.y.mul(before.div(way.z)).sub(delta.y)
  // The lamps hang in two rows, so the edges above and below are the softest.
  const inside=(at:F,half:F,soft:F)=>smoothstep(soft.negate(),soft,half.sub(abs(at)))
  const pitch=wide.mul(2).div(parts).toVar(),part=fract(aside.add(wide).div(pitch)).toVar()
  const posts=smoothstep(float(POST).sub(soft),soft.add(POST),min(part,part.oneMinus()).mul(pitch))
  const far=dot(way,way).toVar()
  return inside(aside,wide,soft).mul(inside(high,tall,soft.mul(2))).mul(select(parts.greaterThan(1.5),posts,1)).mul(max(dot(normal,way),0)).mul(inverseSqrt(far)).div(far).mul(LAMP)
}
/** How much of the light along `way` something upright leaves over at a surface. Its foot is `gap` away, and the further off it is, the
 * softer is its shadow. */
export function left(way:V3,gap:V3,high:F,radius:F):F{
  const run=max(length(way.xz),.01).toVar(),ahead=way.xz.div(run).toVar(),far=dot(gap.xz,ahead).toVar()
  const aside=abs(gap.x.mul(ahead.y).sub(gap.z.mul(ahead.x))),soft=max(far,0).mul(.13).add(.03).toVar()
  const wide=smoothstep(soft.negate(),soft,radius.sub(aside)).mul(min(radius.div(soft),1))
  const above=smoothstep(soft.negate(),soft,gap.y.add(high).sub(way.y.mul(far).div(run)))
  return mix(1,0,wide.mul(above).mul(smoothstep(0,.12,far)))
}
/** Half the width of the lamp that a window is to the shadow of a vehicle, and the widest edge of that, in metres. */
const broadly=(wide:F)=>wide.div(3).add(.3),EDGE=4
/** Whether the way from a place to a window passes a vehicle so closely that it can hide any of the light. Both ways are as the vehicle has them from its middle. The box is
 * taken larger by the edge of the shadow and by how far the window reaches to the sides, where the way is nearest to it. */
export function between(place:V3,middle:V3,size:V3,wide:F):Node<'bool'>{
  const at=clamp(dot(place.xz,middle.xz).negate().div(max(dot(middle.xz,middle.xz),.01)).add(size.z.mul(.5).div(max(length(middle.xz),.1))),0,1).toVar()
  const room=size.add(min(at.div(max(at.oneMinus(),.05)).mul(broadly(wide)).add(.1),EDGE)).add(vec3(1,0,1).mul(wide.mul(at).mul(.67))).toVar()
  const turn=vec3(1).div(middle.add(1e-5)).toVar(),near=place.mul(turn).negate().toVar(),deep=abs(turn).mul(room).toVar(),from=near.sub(deep).toVar(),until=near.add(deep).toVar()
  return max(max(from.x,from.y),max(from.z,0)).lessThan(min(min(until.x,until.y),min(until.z,1)))
}
/** How much of the light of a window a vehicle leaves over at a place. `to` is the way to the middle of the window and `along` the way along half of it, `off` the way
 * from the middle of the vehicle, all in the world. Three points stand for the whole width. */
export function past(off:V3,to:V3,along:V3,wide:F,high:F,own:Node<'vec4'>):F{
  const seenBy=(v:V3)=>vec3(v.x.mul(own.y).sub(v.z.mul(own.x)),v.y,v.x.mul(own.x).add(v.z.mul(own.y))).toVar()
  const place=seenBy(off),middle=seenBy(to),half=seenBy(along),size=vec3(own.z,high,own.w).toVar()
  const one=(at:number)=>boxShade(place,middle.add(half.mul(at)),size,broadly(wide),EDGE)
  // Most vehicles stand aside, and three ways through the box cost more than one look.
  return select(between(place,middle,size,wide),one(-.67).add(one(0)).add(one(.67)).div(3).oneMinus(),1)
}
