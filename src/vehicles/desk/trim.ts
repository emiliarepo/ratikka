import {Vector3} from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,abs,attribute,cameraPosition,dot,float,fwidth,length,max,min,mix,modelWorldMatrix,modelWorldMatrixInverse,normalize,positionGeometry,reflect,select,sign,smoothstep,
  step,uv,varying,vec2,vec3,vec4} from 'three/tsl'
import {initialLevel} from '../../render/levels.js'
import {grain,speck} from '../../render/gpu/grain.js'
import {cabGlow} from '../../render/gpu/lamplight.js'
import {openSky} from '../../render/gpu/lit.js'
import {blankDrawing,ownTexture,ownTriple,steady} from '../../render/gpu/nodes.js'
import {skyLight} from './light.js'
import {skyAt,tones,windowSun} from '../../render/rainlight/shaders.js'
import {CLOTH,GLASS,GRAINED,LAMP,RUBBER,SMOOTH,STEEL,type CabKit} from './kit.js'
import {legends} from './legends.js'
import {Cab} from './parts.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** The openings of a cab, in metres from its tip: the windscreen leans back by `rake` and bows by `bow` towards its ends. */
export interface Opening {rake:number;bow:number;width:number;foot:number;top:number;side:number;hood:readonly [half:number,height:number,depth:number]}
class TrimMaterial extends MeshBasicNodeMaterial {
  readonly pane:Vector3
  readonly rim:Vector3
  readonly hood:Vector3
  constructor({rake,bow,width,foot,top,side,hood}:Opening){
    super()
    this.pane=new Vector3(rake,bow,width)
    this.rim=new Vector3(foot,top,side)
    this.hood=new Vector3(...hood)
  }
}
const pane=ownTriple<TrimMaterial>(m=>m.pane),rim=ownTriple<TrimMaterial>(m=>m.rim),hood=ownTriple<TrimMaterial>(m=>m.hood)
const print=ownTexture<TrimMaterial>(blankDrawing(),legends)
const one=float(1)
const p=varying(positionGeometry),normal=varying(attribute<'vec3'>('normal','vec3'))
const trim=varying(attribute<'vec2'>('trim','vec2')),kind=trim.x,worn=trim.y
const local=(way:V3)=>vec4(way,0).mul(modelWorldMatrix).xyz
const sun=varying(local(tones.sunDir as unknown as V3))
const lamp=varying(local(normalize(cabGlow.xyz.add(vec3(0,.001,0)))))
const eye=varying(modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).xyz)
const isKind=(which:number)=>abs(kind.sub(which)).lessThan(.5)

/** How far along a ray it leaves through the windscreen, and how clear of the frame, in metres. `soft` blurs the edge. */
function leaves(from:V3,ray:V3,soft:F){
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
function shaded(from:V3,ray:V3){
  const t=from.z.sub(hood.z).div(max(.02,ray.z.negate())),at=from.add(ray.mul(t))
  const over=smoothstep(-.012,.012,hood.y.sub(at.y)).mul(smoothstep(-.012,.012,hood.x.sub(abs(at.x))))
  return over.mul(step(.004,t)).mul(step(ray.z,-.02))
}
const beam=(from:V3,n:V3,ray:V3)=>{
  const open=leaves(from,ray,float(.014))
  return max(open.x,open.y).mul(shaded(from,ray).oneMinus()).mul(dot(n,ray).max(0))
}
/** What the panes let in from the sky and from the street, on a face at `from` that looks along `n`. */
function daylight(from:V3,n:V3){
  const opening=(centre:V3,area:number)=>{
    const way=centre.sub(from).toVar(),far=dot(way,way).toVar()
    const facing=dot(n,way.div(far.sqrt())).mul(.72).add(.28).max(0)
    return facing.mul(facing).mul(float(area).div(far.mul(3.1).add(area)))
  }
  const front=opening(vec3(0,rim.x.add(rim.y).mul(.5),pane.x.mul(.95)),2.2)
  const sides=opening(vec3(pane.z.add(.08),1.9,1.15),1.1).add(opening(vec3(pane.z.negate().sub(.08),1.9,1.15),1.1))
  // Much of what comes in was thrown back by the houses and the street first.
  const lamps=vec3(.29,.2,.12).mul(one.sub(skyLight))
  const above=vec3(tones.skyMid).mul(.25).add(vec3(tones.horizon).mul(.55)).add(vec3(.27,.21,.15).mul(windowSun)).mul(windowSun.mul(.5).add(.9)).add(lamps)
  const street=vec3(tones.horizon).mul(.22).add(vec3(.5,.37,.23).mul(windowSun)).add(lamps.mul(1.4))
  const up=smoothstep(-.35,.65,n.y)
  return mix(street,above,up).mul(front.mul(3.9).add(sides.mul(2.1)).add(.1)).mul(mix(.05,1,openSky))
}
/** The screens light what is near them, most of all at night. */
function screenLight(from:V3,n:V3){
  const way=vec3(from.x.clamp(hood.x.negate(),hood.x),1.47,.79).sub(from).toVar(),far=dot(way,way).toVar(),ray=way.div(far.sqrt()).toVar()
  return vec3(.0031,.0035,.004).mul(dot(n,ray).max(0)).mul(dot(ray,vec3(0,-.456,-.89)).max(0)).div(far.add(.012))
}
/** How dark it is outside. Under a roof it is dark at noon too. */
const dusk=max(one.sub(smoothstep(.17,.36,windowSun)),openSky.oneMinus())
const lampLight=()=>vec3(3.4,2.05,1.02).mul(cabGlow.w.min(1)).mul(dusk)
/** Under a roof the reading light over the driver's head is on. Its shade keeps it on the desk, off the cowl that would mirror in the glass, and
 * the corners stay dark. */
function reading(from:V3,n:V3){
  const seat=modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).x,way=vec3(seat.add(.2),2.28,1.2).sub(from).toVar(),far=dot(way,way).toVar(),ray=way.div(far.sqrt()).toVar()
  const pool=smoothstep(.3,.92,ray.y).mul(2).add(.5).mul(smoothstep(.76,1,from.z).mul(.65).add(.35))
  return vec3(1,.88,.7).mul(pool).mul(dot(n,ray).mul(.85).add(.15).max(0)).div(far.add(.15)).mul(openSky.oneMinus())
}
const sunLight=()=>vec3(6.4,4.9,3.1).mul(windowSun).mul(openSky)
// Worked out at the corners of the mesh, which are close enough together for the soft light.
const facing=attribute<'vec3'>('normal','vec3')
const soft=varying(Fn(()=>daylight(positionGeometry,facing).add(screenLight(positionGeometry,facing).mul(openSky.oneMinus().mul(1.5).add(1))).add(reading(positionGeometry,facing)))())
const simple=varying(Fn(()=>sunLight().mul(beam(positionGeometry,facing,local(tones.sunDir as unknown as V3)))
  .add(lampLight().mul(beam(positionGeometry,facing,local(normalize(cabGlow.xyz.add(vec3(0,.001,0))))))))())
// A phone has no mirrors in the plastic. More daylight and an even sheen of the sky stand in for them, as grey as the houses around.
const plain=varying(Fn(()=>{
  const day=skyLight.mul(openSky).toVar(),grey=vec3(dot(soft,vec3(.3,.5,.2)))
  return vec4(soft.add(mix(grey,soft,.4).mul(day).mul(6.5)).add(simple),day.mul(.06).mul(smoothstep(-.3,.8,facing.y)))
})())

const surface=Fn(()=>{
  const sign=print.sample(uv()) as unknown as Node<'vec4'>
  const base=mix(attribute<'vec3'>('color','vec3'),sign.rgb,sign.a).toVar()
  const lit:F=isKind(LAMP).select(worn,0)
  const glow=base.mul(lit).mul(mix(.2,.55,dusk))
  if(initialLevel.compact)return base.mul(plain.xyz).add(vec3(tones.horizon).mul(plain.w)).add(glow)
  const n=normalize(normal).toVar(),view=normalize(eye.sub(p)).toVar()
  // Grain of a millimetre, gone before it could shimmer, and worn flat where hands lie.
  const laid=select(abs(n.y).greaterThan(.6),p.xz,select(abs(n.x).greaterThan(.6),p.yz,p.xy)).mul(780).toVar()
  const near=one.sub(smoothstep(.35,1.1,length(fwidth(laid)))).toVar()
  const rough=isKind(GRAINED).or(isKind(RUBBER)).select(one,isKind(CLOTH).select(1.3,0)).mul(one.sub(worn.mul(.7))).mul(near).toVar()
  If(rough.greaterThan(.01),()=>{
    const a=grain(laid),b=grain(laid.yx.add(17.3))
    n.assign(normalize(n.add(vec3(a.sub(.5),b.sub(.5),a.sub(b)).mul(rough).mul(.42))))
    base.mulAssign(a.mul(.5).add(.75).sub(1).mul(rough).add(1))
  })
  const got=soft.toVar()
  got.addAssign(sunLight().mul(beam(p,n,sun)))
  got.addAssign(lampLight().mul(beam(p,n,lamp)))
  // The panes mirror in the plastic, long and dull along the grain, small and clear in glass and paint.
  const ray=reflect(view.negate(),n).toVar(),face=dot(view,n).clamp(0,1).toVar()
  const dull=isKind(GLASS).select(.02,isKind(SMOOTH).or(isKind(LAMP)).select(.1,isKind(STEEL).select(.14,.3))).mul(one.sub(worn.mul(.45))).toVar()
  const open=leaves(p,ray,dull),seen=max(open.x,open.y).mul(shaded(p,ray).oneMinus()).toVar()
  const beyond=mix(vec3(tones.horizon).mul(.4).add(vec3(.32,.25,.17).mul(windowSun)),skyAt(tones,modelWorldMatrix.mul(vec4(ray,0)).xyz),smoothstep(-.12,.2,ray.y)).toVar()
  // Matt plastic mixes the blue above with the grey around it.
  const outside=mix(vec3(dot(beyond,vec3(.3,.5,.2))),beyond,isKind(GLASS).select(1,.55)).mul(openSky)
  const fresnel=one.sub(face).pow(5).mul(.96).add(.04)
  const gloss=isKind(GLASS).select(1,isKind(SMOOTH).or(isKind(LAMP)).select(.75,isKind(STEEL).select(0,isKind(CLOTH).select(.08,.36)))).add(worn.mul(.3)).min(1)
  const mirror=outside.mul(seen).add(got.mul(.02)).toVar()
  const colour=base.mul(got).add(mirror.mul(fresnel).mul(gloss)).toVar()
  If(isKind(STEEL),()=>{colour.assign(base.mul(mirror.mul(.8).add(got.mul(.35))))})
  // Dust shows where the sun comes in low over the desk.
  const dust=speck(p.xz.mul(1900).floor()).mul(.5).add(grain(p.xz.mul(vec2(23,61)))).mul(near)
  colour.addAssign(got.mul(.011).mul(dust).mul(n.y.max(0)).mul(one.sub(face).pow(2)))
  // The blind is thin enough for the sky behind it.
  return colour.add(glow).add(vec3(tones.horizon).mul(openSky).mul(isKind(CLOTH).select(worn,0)).mul(.045))
})

/** A cab with its light worked out from the panes. */
export function cabMesh(kit:CabKit,opening:Opening){
  const material=new TrimMaterial(opening)
  material.colorNode=surface()
  return new Cab(kit.build(),steady(material),kit.controls,kit.fitted)
}
