import {Mesh,MeshBasicMaterial,type Group} from 'three'
import {Fn,abs,cameraPosition,cos,cross,dFdx,dFdy,dot,exp,floor,float,fract,fwidth,length,max,min,mix,modelWorldMatrixInverse,normalize,positionLocal,sign,sin,smoothstep,step,uv,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {dress,ink,painted} from '../../../render/dress.js'
import {grain,grain3,speck} from '../../../render/gpu/grain.js'
import {turned} from './gleam.js'

/* What Ultra adds to the baked surfaces of a station: every tile, brick and sheet of steel a little different from the next, worn, and with the
 * gloss that photographs show. All of it works from the picture and the light that the other levels draw. */

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
const one=float(1),pixel=length(fwidth(positionLocal)),place=uv()
/** Full below `size` metres to a pixel, gone when the pattern would shimmer. */
const near=(size:number)=>one.sub(smoothstep(size*.25,size,pixel))
const sight=positionLocal.sub(modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).xyz)

/** A terrazzo floor under many feet. `tiles` go into one repeat of its picture. */
export const trodden=(base:V3,tiles:number,spread=.13)=>Fn(()=>{
  const at=place.mul(tiles).toVar(),tile=floor(at),p=positionLocal.xz
  const own=speck(tile.add(.5)).mul(spread).add(.985-spread/2),stone=speck(floor(p.mul(125))).toVar()
  const chips=step(.86,stone).mul(.22).sub(step(stone,.2).mul(.3)).mul(near(.016)).add(1)
  // Dirt stays where few people walk, and the machine leaves long pale swathes.
  const dull=grain(p.mul(.55)).mul(.13).add(grain(p.mul(2.7)).mul(.09)).add(.87),spot=smoothstep(.83,.9,grain(p.mul(5.3))).mul(smoothstep(.55,.8,grain(p.mul(.8)))).mul(.22)
  return base.mul(own).mul(chips).mul(dull).mul(one.sub(spot)).mul(vec3(1,.995,.975))
})() as V3

/** Burnt bricks with deep joints, lit from above. The picture has eight in a row and sixteen rows. */
export const laidBricks=Fn(()=>{
  const row=floor(place.y.mul(16)).toVar(),shift=one.sub(fract(row.mul(.5)).mul(2)).mul(.5)
  const at=vec2(place.x.mul(8).sub(shift),place.y.mul(16)).toVar(),brick=floor(at).toVar(),f=fract(at).toVar()
  const own=speck(brick.add(.5)).toVar(),other=speck(brick.add(71.5)).toVar()
  const tone=mix(.86,1.24,own).mul(one.sub(step(other,.06).mul(.32)))
  const hue=mix(vec3(1,.96,.92),vec3(.93,1.08,1.16),other)
  const edge=smoothstep(.74,.93,f.y).mul(.2).sub(smoothstep(.26,.06,f.y).mul(.34)).mul(near(.05)).add(1)
  const rough=grain(place.mul(vec2(330,260))).sub(.5).mul(.36).add(grain(place.mul(vec2(95,60))).sub(.5).mul(.3)).mul(near(.02)).add(1)
  const lime=smoothstep(.72,.95,grain(place.mul(vec2(7,9)))).mul(grain(place.mul(vec2(60,46)))).mul(.17)
  return mix(painted.mul(tone).mul(hue).mul(edge).mul(rough),vec3(.4,.37,.33).mul(ink.g),lime)
})() as V3

/** Enamelled sheets, one to every whole number of its picture. Hands, shoulders and bags have left their marks on them. */
export const enamelled=Fn(()=>{
  const sheet=floor(place).toVar(),at=fract(place).toVar(),p=place.mul(vec2(1.1,.64)).toVar(),edge=at.min(at.oneMinus())
  const own=speck(sheet.add(.5)).mul(.16).add(.9),other=speck(sheet.add(23.5))
  const scuff=smoothstep(.52,.86,grain(p.mul(2.1)).mul(.7).add(grain(p.mul(7.3)).mul(.3))).mul(other.pow2().mul(.75).add(.08))
  const wiped=grain(vec2(p.x.mul(9).add(p.y.mul(3)),p.y.mul(2))).mul(.09).add(.955)
  const rim=smoothstep(0,.05,edge.x.min(edge.y)).mul(.3).add(.7)
  const lit=smoothstep(.1,1,at.y).mul(.16).add(.9)
  const coat=ink.mul(vec3(1.26,1.16,.3))
  return mix(coat,coat.mul(vec3(.5,.52,.8)),scuff.mul(.75)).mul(own).mul(wiped).mul(rim).mul(lit)
})() as V3

/** Concrete as it came out of the boards. */
export const rawConcrete=(shade=.93)=>Fn(()=>{
  const p=positionLocal,cloud=grain3(p.mul(.8)).mul(.34).add(grain3(p.mul(vec3(4,2.1,4))).mul(.24)).add(.7)
  const pore=one.sub(step(speck(floor(vec2(p.x.add(p.z),p.y.add(p.x.sub(p.z))).mul(75))),.045).mul(.4).mul(near(.02)))
  return painted.mul(shade).mul(vec3(1,.99,.98)).mul(cloud).mul(pore)
})() as V3

/** A round column in a sheet of brushed steel. Its brush smears every lamp up and down, so that only the direction along the floor counts.
 * `place` goes once around it, and `axis` is the direction of the rows of lamps. */
export const steelColumn=(axis:readonly number[])=>Fn(()=>{
  const round=place.x.mul(Math.PI*2).toVar(),h=place.y
  const bent=grain(vec2(round.mul(5),h.mul(.7))).sub(.5).mul(.2).add(grain(vec2(round.mul(23),h.mul(.35))).sub(.5).mul(.07))
  const lean=round.add(bent).toVar(),n=vec3(cos(lean),0,sin(lean)),ray=normalize(turned(axis,sight)).toVar()
  const r=ray.sub(n.mul(dot(ray,n).mul(2))).toVar(),aside=abs(r.z).div(length(r.xz).max(.01)).toVar()
  // Towards both ends of the hall the rows of lamps come down to the height of the eye. Across it they pass far overhead.
  const lamps=exp(aside.mul(2.3).pow2().negate()).mul(1.3).add(exp(aside.sub(.68).div(.085).pow2().negate()).mul(.34)).mul(one.sub(exp(aside.div(.05).pow2().negate()).mul(.55)))
  const room=vec3(.115,.108,.1).add(vec3(.15,.145,.135).mul(smoothstep(0,.6,r.y.negate())))
  const brush=grain(vec2(round.mul(160),h.mul(1.6))).sub(.5).mul(.16).mul(near(.008)).add(1)
  const worn=one.sub(smoothstep(.5,0,h).mul(.35)).mul(grain(vec2(round.mul(2),h.mul(3))).mul(.16).add(.92))
  const seam=smoothstep(.002,.006,abs(place.x.sub(.37)))
  return room.add(vec3(1,.965,.91).mul(lamps)).mul(brush).mul(worn).mul(seam.mul(.5).add(.5)).mul(.86).add(painted.mul(.1))
})() as V3

/** How much of a lamp a ray meets that leaves here upwards, blurred over so many metres. */
export type Lamps=(at:V2,blur:F)=>F
/** Glazed tiles or ribbed metal on a wall below lamps that hang `height` metres up. `at` is the same place in metres along the room and across it. */
export function glazed(kind:'tile'|'metal',at:V2,h:F,height:number,axis:readonly number[],lamps:Lamps){
  const cell=place.mul(vec2(32,20)).toVar(),tile=floor(cell).toVar(),f=fract(cell).sub(.5)
  const own=speck(tile.add(.5)).toVar(),other=speck(tile.add(53.5)).toVar()
  const across=cross(dFdx(positionLocal),dFdy(positionLocal)),flat=turned(axis,normalize(across)).toVar(),ray=normalize(turned(axis,sight)).toVar()
  const front=flat.mul(sign(dot(flat,ray)).negate()).toVar(),side=vec3(front.z,0,front.x.negate())
  const tilt=kind==='tile'?vec2(own.sub(.5).mul(.07).add(f.x.mul(.09)),other.sub(.5).mul(.07).add(f.y.mul(.07))):vec2(sin(place.x.mul(32*Math.PI*2)).mul(.55).mul(near(.03)),0)
  const n=normalize(front.add(side.mul(tilt.x)).add(vec3(0,tilt.y,0))).toVar(),r=ray.sub(n.mul(dot(ray,n).mul(2))).toVar()
  const up=float(height).sub(h).max(.05).div(r.y.max(.03)).min(30).toVar()
  const slant=one.sub(abs(dot(ray,n))),blur=up.mul(kind==='tile'?.07:.24).add(.05)
  const glint=lamps(at.add(r.xz.mul(up)),blur).mul(smoothstep(.01,.12,r.y)).mul(slant.pow(3).mul(.8).add(kind==='tile'?.1:.2))
  if(kind==='metal')return painted.mul(grain(place.mul(vec2(3,7))).mul(.22).add(.89)).add(painted.mul(glint).mul(2.6)) as V3
  // The brown tiles came out of the kiln in every shade. The pale ones are nearly alike.
  const brown=smoothstep(.45,.75,ink.r.sub(ink.b).div(ink.r.max(.001))),spread=brown.mul(.2).add(.07)
  const shade=own.sub(.5).mul(2).mul(spread).add(grain(tile.mul(.21)).sub(.5).mul(spread)).add(1)
  const hue=mix(vec3(1),mix(vec3(1.06,.95,.84),vec3(.94,1.05,1.12),other),brown)
  return painted.mul(shade).mul(hue).add(vec3(1,.96,.89).mul(glint)) as V3
}

/** Dress the sheet that a batch has just hung into its group. */
export function dressLast(group:Group,colorNode:V3){
  const mesh=group.children.at(-1)
  if(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial)dress(mesh.material,{colorNode})
  return mesh
}
