import type {Node} from 'three/webgpu'
import type {Texture} from 'three'
import {abs,cameraViewMatrix,clamp,dot,exp,float,floor,fract,fwidth,max,mix,normalWorldGeometry,normalize,positionWorld,select,sign,smoothstep,texture,vec2,vec3} from 'three/tsl'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
const one=float(1)
/** Four rough numbers that change every metre. */
export type Grains=(p:V2)=>V4
/** What a surface does to the paint of its wall, how it leans along and up the wall, and how rough it is. */
export interface Face {paint:V3;lean:V2;rough:F}
/** A grain of `size` metres is gone before it is smaller than a pixel. */
const clear=(size:number,pixel:F)=>one.sub(smoothstep(size*.3,size*.95,pixel))
const turned=(p:V2)=>vec2(p.x.mul(.8).sub(p.y.mul(.6)),p.x.mul(.6).add(p.y.mul(.8)))

/** Red and grey Finnish granite: pale and rosy crystals of a centimetre with black mica of 3 mm between them, in clouds of a hand's width.
 * `dressed` is 1 for a face worked with a chisel, 0 for a sawn one. */
export function granite(grains:Grains,p:V2,pixel:F,dressed:F):Face{
  const fine=clear(.0042,pixel).toVar(),middle=clear(.02,pixel).toVar()
  const a=grains(p.mul(330)).sub(.5).toVar(),b=grains(turned(p).mul(88)).sub(.5).toVar(),c=grains(p.mul(4.7).add(3)).sub(.5).toVar()
  // The grains of feldspar have edges, unlike the noise they come from.
  const grain=smoothstep(-.13,.13,b.x).sub(.5),mica=smoothstep(.1,.27,a.y.add(b.w.mul(.4))).mul(.58).mul(fine)
  const spar=a.x.mul(.55).mul(fine).add(grain.mul(.3).mul(middle)).add(c.x.mul(.16))
  const rosy=b.z.mul(middle).add(c.y.mul(.5)).mul(vec3(.17,.02,-.09))
  const chisel=b.yw.mul(vec2(1.05,.8)).mul(middle).add(a.zw.mul(.5).mul(fine)).mul(dressed.mul(.8).add(.2))
  return {paint:vec3(1).add(rosy).mul(spar.add(1)).mul(mica.oneMinus()),lean:chisel.add(c.zw.mul(.12).mul(dressed)),rough:mica.mul(-.4).add(mix(.55,.84,dressed))}
}

/** Lime plaster: sand under the float, the long sweeps of the trowel, and hairline cracks where it has settled. */
export function plaster(grains:Grains,p:V2,pixel:F,age:F):Face{
  const sand=clear(.006,pixel).toVar(),sweep=clear(.3,pixel).toVar()
  const a=grains(p.mul(230)).sub(.5).toVar(),b=grains(turned(p).mul(vec2(3.1,5.3))).sub(.5).toVar(),c=grains(p.mul(.83).add(7)).sub(.5).toVar()
  // A crack runs along the middle value of a slow field, bent by a faster one. It keeps its shade when it gets thinner than a pixel.
  const path=abs(c.x.add(b.x.mul(.17))).div(.55),wide=pixel.mul(.8).add(.0011)
  const crack=one.sub(smoothstep(wide.mul(.4),wide,path)).mul(float(.0011).div(wide)).mul(smoothstep(.04,.19,c.y)).mul(age).toVar()
  const lean=a.xy.mul(.5).mul(sand).add(b.yz.mul(.13).add(c.zw.mul(.05)).mul(sweep)).add(vec2(0,crack.mul(-.5)))
  const paint=a.z.mul(.16).mul(sand).add(b.w.mul(.055).mul(sweep)).add(c.w.mul(.09)).add(1).mul(one.sub(crack.mul(.62)))
  return {paint:vec3(paint),lean,rough:float(.9)}
}

/** Cast concrete: pores, the grain of the form and pale lime that has come out of it. */
export function concrete(grains:Grains,p:V2,pixel:F):Face{
  const fine=clear(.012,pixel).toVar()
  const a=grains(p.mul(95)).sub(.5).toVar(),b=grains(p.mul(vec2(.9,2.3)).add(5)).sub(.5).toVar()
  const pores=smoothstep(.29,.42,a.x).mul(fine)
  return {paint:vec3(b.x.mul(.13).add(a.y.mul(.12).mul(fine)).add(1).mul(one.sub(pores.mul(.4)))),lean:a.zw.mul(.42).mul(fine).add(b.zw.mul(.05)),rough:float(.86)}
}

/** A cut `half` metres to each side of its middle, `d` metres away. One flank turns to the light and the other from it,
 * and its floor sees little sky. A pixel keeps the exact mean of the shade, however wide it is. */
export function cut(d:F,half:number,pixel:F){
  const w=pixel.mul(.6).add(.0004),within=(at:F,reach:number)=>clamp(at.add(w),-reach,reach).sub(clamp(at.sub(w),-reach,reach)).div(w.mul(2))
  const shade=within(d,half).toVar(),rim=within(d,half*2)
  return {shade,lean:sign(d).negate().mul(rim.sub(shade)).mul(one.sub(smoothstep(half*.8,half*3,pixel)))}
}
/** Stones of `size` metres in a running bond, with joints `half` metres to each side: which stone this is, and its joints. */
export function ashlar(p:V2,size:V2,half:number,pixel:V2){
  const row=p.y.div(size.y).toVar(),at=vec2(p.x.div(size.x).add(fract(floor(row).mul(.5))),row).toVar()
  const off=fract(at.add(.5)).sub(.5).mul(size).toVar(),post=cut(off.x,half,pixel.x),bed=cut(off.y,half,pixel.y)
  return {stone:floor(at),shade:max(post.shade,bed.shade).toVar(),lean:vec2(post.lean,bed.lean)}
}

interface Weather {
  p:V2;grains:Grains
  /** Metres above the pavement and below the eaves. */
  foot:F;head:F
  /** Which way the wall faces, and 0 to 1 for how old its coat is. */
  n:V3;worn:F
}
/** Where water and wheels leave their marks: spray and salt in the lowest metre, soot run down from the eaves,
 * and algae on the side that never dries. */
export function weathering({p,grains,foot,head,n,worn}:Weather):V3{
  const a=grains(p.mul(vec2(3.3,.21))).toVar(),b=grains(p.mul(vec2(1.7,2.9)).add(11)).toVar()
  const low=foot.add(b.x.sub(.5).mul(.55)).toVar()
  const spray=one.sub(smoothstep(.02,.75,low)).mul(b.y.mul(.5).add(.5)),salt=smoothstep(.3,.5,low).mul(one.sub(smoothstep(.5,.95,low))).mul(smoothstep(.45,.8,b.z))
  const run=smoothstep(.5,.84,a.x.mul(.65).add(a.y.mul(.35))).mul(exp(max(0,head).mul(-.55)).mul(.85).add(.06))
  const damp=smoothstep(.1,.9,n.z.negate()).mul(max(one.sub(smoothstep(.1,2.1,low)),exp(max(0,head).mul(-1.4)))).mul(smoothstep(.35,.75,b.w))
  return mix(vec3(1),vec3(.62,.57,.5),spray.mul(.75)).mul(mix(vec3(1),vec3(1.22,1.2,1.17),salt.mul(.5)))
    .mul(vec3(1).sub(vec3(.42,.44,.47).mul(run.mul(worn)))).mul(mix(vec3(1),vec3(.68,.8,.55),damp.mul(worn).mul(.7)))
}
/** How much more or less sky a leaning face sees than an upright one. */
export const skywards=(lean:V2)=>lean.y.mul(.5).add(1).sub(dot(lean,lean).mul(.12)).max(.3)

/** Sills, cornices and piers that have a shape of their own. Dust lies on what looks up, and what looks down sees only the street. */
export function carved(noise:Texture){
  const map=texture(noise),grains:Grains=p=>map.sample(p.div(256)) as unknown as V4
  const n=normalWorldGeometry,flat=abs(n.y).greaterThan(.7)
  const p=select(flat,positionWorld.xz,vec2(dot(positionWorld.xz,vec2(n.z.negate(),n.x)),positionWorld.y)).toVar(),size=fwidth(p)
  const face=plaster(grains,p,max(size.x,size.y),float(0)),run=grains(p.mul(vec2(7,.6))).toVar()
  const soot=smoothstep(.5,.85,run.x.mul(.7).add(run.y.mul(.3))).mul(select(flat,.1,.24)),shade=smoothstep(-.9,-.3,n.y).mul(.3).add(.7)
  const tilt=select(flat,vec3(face.lean.x,0,face.lean.y),vec3(n.z.negate().mul(face.lean.x),face.lean.y,n.x.mul(face.lean.x)))
  return {colorNode:face.paint.mul(one.sub(soot)).mul(shade).mul(one.sub(smoothstep(.5,.9,n.y).mul(.14))),
    normalNode:normalize(cameraViewMatrix.transformDirection(n.add(tilt))) as V3}
}
