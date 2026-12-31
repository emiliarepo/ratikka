import {DoubleSide,MeshBasicMaterial} from 'three'
import {abs,attribute,cameraPosition,dot,exp,float,floor,fract,fwidth,length,mix,modelWorldMatrixInverse,normalize,positionLocal,select,sign,smoothstep,step,uv,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {dress,painted} from '../../../render/dress.js'
import {grain} from '../../../render/gpu/grain.js'

/* The sides of an escalator and the walls of its shaft on Ultra, as photographs show them: polished steel in which the lamps overhead break into bent
 * streaks, and dark panels with a dull gloss that mirror the adverts across the steps. A ray goes from the eye over the surface into the shaft. */

type F=Node<'float'>
type V3=Node<'vec3'>
/** What a ray can meet above the steps. All lengths are metres, those along the shaft go along its slope. */
export interface Shaft {
  /** From the middle to a wall, and from the steps up to the ceiling. */
  half:number;clear:number
  /** Rows of lamps on both sides of the middle: how far out, how wide, how far from one lamp to the next and how much of that is dark. */
  out:number;wide:number;every:number;gap:number
  /** Every second panel of the wall has an advert, and panels are this long. None without it. */
  panel?:number
}
/** An escalator in a hall with ordinary lamps. */
export const openShaft:Shaft={half:6,clear:3.6,out:1.2,wide:.07,every:2.6,gap:.9}

const one=float(1),pixel=length(fwidth(positionLocal))
const eye=modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).xyz,place=uv()
// Along the steps, away from them, and across.
const run=attribute<'vec3'>('brush','vec3'),face=attribute<'vec3'>('face','vec3')
const inShaft=(v:V3)=>vec3(dot(v,run),v.y.mul(run.x).sub(v.x.mul(run.y)),v.z)
const sight=inShaft(normalize(positionLocal.sub(eye))).toVar()
const facing=(()=>{const n=inShaft(face).toVar();return n.mul(sign(dot(n,sight)).negate())})().toVar()

function seen({half,clear,out,wide,every,gap,panel}:Shaft,normal:V3,rough:number){
  const n=normalize(normal).toVar(),r=sight.sub(n.mul(dot(sight,n).mul(2))).toVar()
  const s=place.x,h=place.y.mul(run.x),z=positionLocal.z
  const up=float(clear).mul(run.x).sub(h).div(r.y.max(.002)).toVar(),aside=float(half).sub(z.mul(sign(r.z))).max(.02).div(abs(r.z).max(.002)).toVar()
  // The ceiling with its lamps.
  const spread=up.mul(rough).add(.012).add(pixel).toVar(),off=abs(abs(z.add(up.mul(r.z))).sub(out)),body=spread.add(wide/2).toVar()
  const between=abs(fract(s.add(up.mul(r.x)).div(every)).sub(.5)).mul(every),lit=smoothstep(spread.negate(),spread,between.sub(gap/2)).mul(1-gap/every*.3).add(.1)
  const strip=exp(off.div(body).pow2().negate()).mul(float(wide/2).div(body)).mul(lit).mul(7)
  const above=vec3(1,.965,.9).mul(strip.add(exp(off.mul(-1.7)).mul(.085)).add(.018))
  // The far wall, with its adverts when it has some.
  const blur=aside.mul(rough).add(.02).add(pixel).toVar(),high=h.add(aside.mul(r.y)).div(run.x).toVar()
  let wall:V3=vec3(mix(.1,.022,smoothstep(.8,1,high)))
  if(panel){
    const t=s.add(aside.mul(r.x)).div(panel*2).sub(.25).toVar(),x=abs(fract(t).sub(.5)).mul(panel*2),y=abs(high.sub(1.14))
    const print=smoothstep(blur.negate(),blur,float(.38).sub(x)).mul(smoothstep(blur.negate(),blur,float(.57).sub(y)))
    const kind=fract(floor(t).mul(.381)),tint=mix(vec3(.95,.86,.5),vec3(.62,.8,1),step(.4,kind))
    wall=wall.add(tint.mul(print).mul(.8)) as V3
  }
  // A hard change from ceiling to wall would tear along every dent.
  const upward=smoothstep(-.03,.12,r.y).mul(smoothstep(.7,1.5,aside.div(up)))
  const across=step(aside,h.div(r.y.negate().max(.002))).max(step(0,r.y))
  return mix(mix(vec3(.045),wall,across),above,upward) as V3
}

/** Cloudy tilt of a sheet that is nowhere quite flat. */
const dent=(q:Node<'vec2'>,by:number)=>vec2(grain(q).sub(.5),grain(q.add(31.7)).sub(.5)).mul(by)
const tipped=(by:Node<'vec2'>)=>facing.add(vec3(by.x,by.y.mul(abs(facing.z)),by.y.mul(abs(facing.y))).mul(abs(facing.y).mul(.7).add(.3))) as V3
const fine=(q:Node<'vec2'>,size:number)=>grain(q).sub(.5).mul(one.sub(smoothstep(size*.3,size,pixel)))

function polished(shaft:Shaft){
  const across=place.y.add(positionLocal.z),sheet=floor(place.x.div(2.1)),within=abs(fract(place.x.div(2.1)).sub(.5)).mul(2.1)
  // Each sheet hangs a little differently. Feet and bags have bent and scratched it.
  const own=vec2(fract(sheet.mul(.618)).sub(.5),fract(sheet.mul(.381)).sub(.5)).mul(.022)
  const scratch=fine(vec2(place.x.mul(2.3),across.mul(170)),.02)
  const normal=tipped(own.add(dent(vec2(place.x.mul(1.9),across.mul(5.1)),.15)).add(dent(vec2(place.x.mul(4.3),across.mul(7)),.014)).add(vec2(0,scratch.mul(.09))))
  const worn=grain(vec2(place.x.mul(.9),across.mul(3))).mul(.3).add(.72),seam=smoothstep(.004,.012,float(1.05).sub(within))
  const mirror=seen(shaft,normal,.055).mul(.62).add(seen(shaft,normal,.5).mul(1.1))
  return vec3(.92,.925,.93).mul(mirror).mul(worn).add(painted.mul(scratch.mul(.5).add(1)).mul(.2)).mul(seam.mul(.7).add(.3)) as V3
}

function panelled(shaft:Shaft){
  const long=shaft.panel??1.2,sheet=floor(place.x.div(long)),within=abs(fract(place.x.div(long)).sub(.5)).mul(long)
  const own=vec2(fract(sheet.mul(.618)).sub(.5),fract(sheet.mul(.381)).sub(.5)).mul(.012)
  const normal=tipped(own.add(dent(vec2(place.x.mul(1.1),place.y.mul(1.3)),.03)))
  const seam=smoothstep(.003,.009,float(long/2).sub(within)).mul(smoothstep(.003,.009,abs(place.y.sub(1.32))))
  // Lacquer mirrors little from the front and much along the wall.
  const slant=one.sub(abs(dot(sight,facing))),gloss=slant.pow(4).mul(.7).add(.07)
  const dust=grain(vec2(place.x.mul(3.1),place.y.mul(2.3))).mul(.28).add(.86),wiped=grain(vec2(place.x.mul(.8),place.y.mul(1.7))).mul(.5).add(.7)
  const base=painted.mul(dust).mul(fract(sheet.mul(.755)).mul(.16).add(.92))
  return base.add(seen(shaft,normal,.13).mul(gloss).mul(wiped)).mul(seam.mul(.75).add(.25)) as V3
}

const made=new Map<Shaft,{steel?:MeshBasicMaterial;wall?:MeshBasicMaterial}>()
const bare=()=>new MeshBasicMaterial({vertexColors:true,side:DoubleSide,fog:false})
/** The two materials of a shaft. All sheets of one shaft share them. */
export function shaftMaterial(shaft:Shaft,kind:'steel'|'wall'){
  let pair=made.get(shaft)
  if(!pair)made.set(shaft,pair={})
  return pair[kind]??=dress(bare(),{colorNode:kind==='steel'?polished(shaft):panelled(shaft)})
}
