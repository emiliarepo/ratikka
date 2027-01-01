import {DoubleSide,Vector3,type Texture} from 'three'
import {mains} from '../../render/mains.js'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {Fn,abs,cameraPosition,dot,float,length,max,min,mix,modelWorldMatrix,modelWorldMatrixInverse,normalize,positionGeometry,sign,smoothstep,step,texture3D,varying,vec2,vec3,vec4} from 'three/tsl'
import {initialLevel} from '../../render/levels.js'
import {cabGlow,cabRed} from '../../render/gpu/lamplight.js'
import {openSky} from '../../render/gpu/lit.js'
import {ownNumber,ownTriple,triple} from '../../render/gpu/nodes.js'
import {lightFrom} from '../../render/gpu/surroundings.js'
import {nothingSeen,reader,type Daylight} from './openings.js'
import {skyIn,wideEye,sunReaches,tones,windowSun} from '../../render/rainlight/shaders.js'

export type F=Node<'float'>
export type V3=Node<'vec3'>
const one=float(1)
/** What is left of the daylight in a cab while the eye is wide open for a grey street. */
export const held=initialLevel.compact?one:mix(1,.45,wideEye)
/** How much day there is in the sky, from 0 at night to 1. */
export const skyLight=smoothstep(.04,.44,tones.skyMid.b)
const lampColour=vec3(1,.78,.52)
/** How dark it is outside. Under a roof it is dark at noon too. */
export const dusk=one.sub(smoothstep(.17,.36,windowSun.mul(openSky)))
/** The openings of a cab, in metres from its tip: the windscreen leans back by `rake` and bows by `bow` towards its ends. */
export interface Opening {rake:number;bow:number;width:number;foot:number;top:number;side:number
  /** Half the width of the hood over the screens, its height and its depth, and how far its middle is to the right. */
  hood:readonly [half:number,height:number,depth:number];aside?:number
  /** A sheet of paper lies before the hood. */
  paper?:boolean
  /** An old windscreen has dirt that the wiper does not reach, and shows the saloon and the sleeves of the driver at night. */
  riders?:Texture
  aged?:boolean
  /** Where a wiper turns, and what its blade covers. With a `radius` the blade stays upright and moves along a circle, and
   * `from` and `to` are the heights of its ends over the circle. Without one they are distances from the pivot. `most` is
   * the furthest that it swings, as a part of the circle or in radians. */
  blade?:{x:number;y:number;radius:number;from:number;to:number;most:number}}
/** Everything in a cab that its panes light. */
export class CabMaterial extends MeshBasicNodeMaterial {
  readonly riders?:Texture
  readonly pane:Vector3
  readonly rim:Vector3
  readonly hood:Vector3
  readonly pivot:Vector3
  readonly sweep:Vector3
  /** What its windows let in, from openings.ts. Only Ultra has it. */
  daylight?:Daylight
  constructor({riders,rake,bow,width,foot,top,side,hood,aside=0,aged=false,paper=false,blade}:Opening){
    super()
    this.riders=riders
    this.pane=new Vector3(rake,bow,width)
    this.rim=new Vector3(foot,top,side)
    this.hood=new Vector3(...hood)
    this.pivot=new Vector3(blade?.x,blade?.y,blade?.radius)
    this.sweep=new Vector3(blade?.from,blade?.to,blade?.most)
    this.aside.set(aside,Number(aged),Number(paper))
    // Most parts are sheets with no back.
    this.shadowSide=DoubleSide
  }
  readonly aside=new Vector3()
}
export const pane=ownTriple<CabMaterial>(m=>m.pane),rim=ownTriple<CabMaterial>(m=>m.rim),hood=ownTriple<CabMaterial>(m=>m.hood)
const sort=ownTriple<CabMaterial>(m=>m.aside)
export const aside=sort.x,aged=sort.y,paper=sort.z
export const place=varying(positionGeometry)
const local=(way:V3)=>vec4(way,0).mul(modelWorldMatrix).xyz
/** The ways to the sun and to the street lamps in the frame of the cab, at a corner of the mesh and between them. */
export const toSun=local(tones.sunDir as unknown as V3),toLamp=local(normalize(cabGlow.xyz.add(vec3(0,.001,0))))
export const sun=varying(toSun),lamp=varying(toLamp)
export const eye=varying(modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).xyz)
/** How far along a ray it leaves through the windscreen, and how clear of the frame, in metres. `soft` blurs the edge. */
export function leaves(from:V3,ray:V3,soft:F){
  // The glass leans back and bows. Two steps find its place well enough.
  const flat=(bend:F)=>from.z.sub(pane.x.mul(from.y.sub(.97))).sub(bend).div(max(.02,ray.y.mul(pane.x).sub(ray.z)))
  const bend=(at:V3)=>min(at.x.mul(at.x),pane.z.mul(pane.z)).mul(pane.y)
  const near=from.add(ray.mul(flat(bend(from)))),far=flat(bend(near)).toVar(),at=from.add(ray.mul(far)).toVar()
  const front=smoothstep(soft.negate(),soft,pane.z.sub(abs(at.x))).mul(smoothstep(soft.negate(),soft,at.y.sub(rim.x))).mul(smoothstep(soft.negate(),soft,rim.y.sub(at.y)))
    .mul(step(ray.z.sub(ray.y.mul(pane.x)),-.02))
  const out=pane.z.add(.09).sub(from.x.mul(sign(ray.x))).div(max(.02,abs(ray.x))).toVar(),beside=from.add(ray.mul(out)).toVar()
  const side=smoothstep(soft.negate(),soft,beside.y.sub(rim.z)).mul(smoothstep(soft.negate(),soft,rim.y.sub(beside.y)))
    .mul(smoothstep(soft.negate(),soft,beside.z.sub(pane.x.mul(beside.y.sub(.97))).sub(pane.y.mul(pane.z).mul(pane.z).add(.09))))
    .mul(smoothstep(soft.negate(),soft,float(1.62).sub(beside.z)))
  return vec2(front,side)
}
/** The hood over the screens is the one thing on the desk that is tall enough to shade the rest. */
export function shaded(from:V3,ray:V3){
  const t=from.z.sub(hood.z).div(max(.02,ray.z.negate())),at=from.add(ray.mul(t))
  const over=smoothstep(-.012,.012,hood.y.sub(at.y)).mul(smoothstep(-.012,.012,hood.x.sub(abs(at.x.sub(aside)))))
  return over.mul(step(.004,t)).mul(step(ray.z,-.02))
}
/** The arms of the driver, each from the hand to the elbow. Far below the floor while nobody drives. */
export const armsAt=[0,1].map(()=>({hand:triple(0,-9,0),elbow:triple(0,-9,1)}))
/** How far a ray passes from the nearer arm, in metres. */
export const pastArm=(from:V3,ray:V3)=>armsAt.map(({hand,elbow})=>{
  const along=elbow.sub(hand).toVar(),back=from.sub(hand).toVar(),b=dot(ray,along).toVar()
  const t=dot(along,back).sub(b.mul(dot(ray,back))).div(max(.0001,dot(along,along).sub(b.mul(b)))).clamp(0,1)
  const near=hand.add(along.mul(t)).sub(from).toVar()
  return length(near.sub(ray.mul(dot(near,ray).max(0))))
}).reduce((a,b)=>min(a,b))
/** `whole` leaves out the shadow of the hood, for a face that reads the shadow of everything from the map. */
export const beam=(from:V3,n:V3,ray:V3,whole=false)=>{
  const open=leaves(from,ray,float(.014)),lit=max(open.x,open.y).mul(dot(n,ray).max(0))
  return whole?lit:lit.mul(shaded(from,ray).oneMinus())
}
/** What the panes let in from the sky and from the street, on a face at `from` that looks along `n`. */
export function daylight(from:V3,n:V3){
  const opening=(centre:V3,area:number)=>{
    const way=centre.sub(from).toVar(),far=dot(way,way).toVar()
    const facing=dot(n,way.div(far.sqrt())).mul(.72).add(.28).max(0)
    return facing.mul(facing).mul(float(area).div(far.mul(3.1).add(area)))
  }
  const front=opening(vec3(0,rim.x.add(rim.y).mul(.5),pane.x.mul(.95)),2.2)
  const sides=opening(vec3(pane.z.add(.08),1.9,1.15),1.1).add(opening(vec3(pane.z.negate().sub(.08),1.9,1.15),1.1))
  // Much of what comes in was thrown back by the houses and the street first.
  const town=vec3(.29,.2,.12).mul(one.sub(skyLight)),lamps=initialLevel.compact?town:town.mul(mains.gone.oneMinus()),glow=lampColour.mul(cabGlow.w.min(3)).mul(.022).add(vec3(1,.07,.04).mul(cabRed.min(.3)))
  const above=vec3(tones.skyMid).mul(.25).add(vec3(skyIn).mul(.55)).add(vec3(.27,.21,.15).mul(windowSun)).mul(windowSun.mul(.5).add(.9)).add(lamps)
  const street=vec3(skyIn).mul(.22).add(vec3(.5,.37,.23).mul(windowSun)).add(lamps.mul(1.4))
  const up=smoothstep(-.35,.65,n.y)
  // By day the street is far brighter than the cab, and the seat and the walls hand on some of it to the faces that look away from every
  // pane. The desk looks up to the sky and gains less. A phone has its own share in trim.ts.
  const day=initialLevel.compact?float(0):skyLight,around=mix(.1,.3,day)
  return mix(street.mul(mix(1,2.2,day)),above.mul(mix(1,1.4,day)),up).mul(front.mul(3.9).add(sides.mul(2.1)).add(around)).mul(mix(.05,1,openSky)).add(glow.mul(front).mul(dusk))
}
// The material of each cab brings its own grid.
const outside=texture3D(nothingSeen)
Object.assign(outside.onObjectUpdate(({material}:{material?:unknown})=>material instanceof CabMaterial?material.daylight?.map??nothingSeen:nothingSeen),{mergeable:false})
const seenAt=reader(outside)
/** How far the light through the windows takes the place of the plain one: by day, and once it is known. */
export const throughWindows=skyLight.mul(ownNumber<CabMaterial>(m=>m.daylight?.there.value??0))
/** Tinted glass that needs a wash. */
const THROUGH=.72
/** What the lining, the seat and the driver throw back of the light that has come in. */
const WITHIN=.5,/** What finds its way below the desk after many turns. */FLOOR=.02
/** Eyes in the cab are used to the cab. A camera that is set for the street would show its plastic black. */
export const ADAPTED=5
/** The light that waits outside: above the bonnet, on the street ahead, on the left and on the right. The city knows it at points in the air, so it is blue under the sky,
 * warm beside a wall in the sun and dark under a bridge or a tree. The same for the whole cab, so each corner of a mesh may ask. */
const outdoors=([[0,.62,-.78],[0,-.3,-.95],[-.96,.28,0],[.96,.28,0]] as const).map(way=>Fn(()=>{
  const ray=normalize(modelWorldMatrix.mul(vec4(...way,0)).xyz).toVar(),from=modelWorldMatrix.mul(vec4(way[0]*2.6,2.1+way[1],.6+way[2]*2.4,1)).xyz
  const known=lightFrom(from,ray).toVar(),up=smoothstep(-.3,.6,float(way[1]))
  // Where the city has no points yet, as in the first pictures of a ride.
  const guess=mix(vec3(skyIn).mul(.22).add(vec3(.5,.37,.23).mul(windowSun)),vec3(tones.skyMid).mul(.25).add(vec3(skyIn).mul(.55)).add(vec3(.27,.21,.15).mul(windowSun)),up)
  return mix(guess,known.rgb,known.w.clamp(0,1)).mul(THROUGH).mul(mix(.05,1,openSky))
})())
// A card hands on sixteen values at most, and one with three numbers counts as much as one with four. So the last way travels beside the others.
const carried=['x','y','z'].map((axis,i)=>varying(vec4(outdoors[i],outdoors[3][axis as 'x'])))
export const waiting=[...carried.map(all=>all.xyz),vec3(carried[0].w,carried[1].w,carried[2].w)]
/** The light of the day on a face at `from` that looks along `n`: what comes straight from outside through the windows that it sees, and the little that the cab hands on. */
export const dayInside=Fn(([from,n]:[V3,V3])=>{
  // A little off the face, or a place right on a panel would mix with what lies behind it.
  const sum=waiting[0].add(waiting[1]).mul(FLOOR).toVar(),off=from.add(n.mul(.075)).toVar()
  for(const [i,seen] of seenAt(off).entries()){
    const share=seen.toVar()
    sum.addAssign(waiting[i].mul(share.xyz.dot(n).max(0).add(share.w.mul(WITHIN))))
  }
  return sum
})
/** The screens light what is near them, most of all at night. */
export function screenLight(from:V3,n:V3){
  const way=vec3(from.x.clamp(aside.sub(hood.x),aside.add(hood.x)),1.47,.79).sub(from).toVar(),far=dot(way,way).toVar(),ray=way.div(far.sqrt()).toVar()
  return vec3(.0031,.0035,.004).mul(dot(n,ray).max(0)).mul(dot(ray,vec3(0,-.456,-.89)).max(0)).div(far.add(.012))
}
/** Under a roof the reading light over the driver's head is on. Its shade keeps it on the desk, off the cowl that would mirror in the glass, and
 * the corners stay dark. */
export function reading(from:V3,n:V3){
  const seat=modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).x,way=vec3(seat.add(.2),2.28,1.2).sub(from).toVar(),far=dot(way,way).toVar(),ray=way.div(far.sqrt()).toVar()
  const pool=smoothstep(.3,.92,ray.y).mul(2).add(.5).mul(smoothstep(.76,1,from.z).mul(.65).add(.35))
  return vec3(1,.88,.7).mul(pool).mul(dot(n,ray).mul(.85).add(.15).max(0)).div(far.add(.15)).mul(openSky.oneMinus())
}
/** The street lamps in the cab. Right below one it bends off instead of stopping at a limit, or a hand and a white cuff burn out like paper. */
export const lampLight=()=>lampColour.mul(cabGlow.w.mul(1.25).div(cabGlow.w.mul(.95).add(1))).mul(dusk)
/** Times `windowSun`, where the street lets the sun through. */
export const sunLight=()=>vec3(6.4,4.9,3.1).mul(openSky)
/** Houses, masts and trees shade the desk too. Two metres towards the sun a ray has left the vehicle. */
export const streetShade=(from:V3)=>sunReaches(modelWorldMatrix.mul(vec4(from.add(sun.mul(2.2)),1)).xyz)
