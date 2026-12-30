import {CustomToneMapping,type Color} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,clamp,dot,float,max,mix,pow,select,sqrt,toneMappingExposure,vec3} from 'three/tsl'
import type {Display} from './gpu/display.js'
import {number,triple} from './gpu/nodes.js'
import {initialLevel} from './levels.js'

type V3=Node<'vec3'>
type Share=number|Node<'float'>
type Three=readonly [number,number,number]
const weights=vec3(.2126,.7152,.0722),one=float(1)
/* One curve for the whole picture, as film has: light over light plus a constant, raised to the contrast. It is straight
 * around middle grey, which it keeps. There it is 1.3 times as steep as the light, as in the pictures of a camera, so that
 * shade is deep and sunlit stone stands out. Towards the light it gets steeper by `lift`, so that white stone in the sun is as
 * bright as the paper and still has its shape. Nothing is cut off before five times that light. */
const white=1.005,lift=.16,grey=.18
function unlifted(lit:number){return (Math.sqrt(1+4*lift*lit)-1)/(2*lift)}
export interface Film<V=Share,C=Three|V3>{
  /** A harder film leaves less of the shade and burns the sun sooner. */
  contrast:V
  half:V
  /** How much the channels meet before the curve. They part again after it. A bright colour then pales on its way to white and keeps its
   * hue, where each channel by itself would turn orange into yellow and sky into cyan. Contrast deepens every colour, blue shade into navy,
   * so a harder film needs more of this, but plaster in the sun loses its colour by it. */
  meet:V
  /** How far light above `KNEE` is held back, all channels alike, so that plaster in the sun keeps its colour. */
  bend:V
  /** What the light is multiplied by, so that the sun looks nearly white and shade as blue as it is next to it. */
  balance?:C
}
const part=.21,KNEE=.3
export const filmOf=(contrast:number,meet=.27,bend=0,balance?:Three):Film<number,Three>=>({contrast,half:grey/unlifted(grey/(white-grey))**(1/contrast),meet,bend,balance})
/** A camera set to the light of the sun, from warm to cold only. More green too would turn cream plaster in the shade into mint. */
export function balanceOf({r,g,b}:Color,share:number):Three{
  const cold=((r+g)/2/b)**share,rest=1/(1+.0722*(cold-1))
  return [rest,rest,cold*rest]
}
const plain=filmOf(1.55)
/** Ultra changes its film with the light. Nobody else does, so there the numbers are written into the shaders. */
const loaded={contrast:number(plain.contrast),half:number(plain.half),meet:number(plain.meet),bend:number(),balance:triple(1,1,1)}
const inside=():Film=>initialLevel.passes===3?loaded:plain
export function loadFilm({balance:[r,g,b]=[1,1,1],...film}:Film<number,Three>){
  loaded.contrast.value=film.contrast
  loaded.half.value=film.half
  loaded.meet.value=film.meet
  loaded.bend.value=film.bend
  loaded.balance.value.set(r,g,b)
}

const tint=(balance:Three|V3)=>'isNode' in balance?balance:vec3(...balance)
const node=(share:Share)=>typeof share==='number'?float(share):share
const together=(c:V3,share:Share)=>mix(c,vec3(dot(c,weights)),node(share))
const apart=(c:V3,share:Share)=>c.sub(vec3(dot(c,weights)).mul(share)).div(typeof share==='number'?1-share:one.sub(share))
const bent=(c:V3,bend:Share)=>{
  if(bend===0)return c
  const over=max(one.sub(float(KNEE).div(max(dot(c,weights),1e-4))),0).toVar()
  return c.mul(one.sub(over.mul(over).mul(bend)))
}
/** The light that `bent` turns into `c`. */
const straight=(c:V3,bend:Share)=>{
  if(bend===0)return c
  const l=dot(c,weights).toVar(),b=float(2*KNEE).sub(l).toVar(),left=one.sub(bend).toVar()
  const more=sqrt(b.mul(b).add(left.mul(max(l.sub(KNEE),0)).mul(4*KNEE))).sub(b).div(left.mul(2))
  return c.mul(select(l.greaterThan(KNEE),more.add(KNEE).div(max(l,1e-4)),1))
}
export const develop=(light:V3,{contrast,half,meet,bend,balance}:Film=inside())=>{
  const plain=pow(together(bent(balance?light.mul(tint(balance)).toVar():light,bend),meet).div(node(half)).toVar(),vec3(node(contrast))).toVar(),lit=plain.mul(plain.mul(lift).add(1)).toVar()
  return clamp(apart(lit.mul(white).div(lit.add(1)).toVar(),part),0,1)
}
const film=Fn(([colour,exposure]:[V3,Node<'float'>])=>develop(max(colour,0).mul(exposure).toVar()))
/** The colour that the film turns into `wanted`, for signs that keep their own. */
export const exposedBeforeFilm=(wanted:V3,{contrast,half,meet,bend,balance}:Film=inside())=>{
  const shown=together(clamp(wanted,0,.97).toVar(),part).toVar()
  const plain=sqrt(shown.div(vec3(white).sub(shown)).mul(4*lift).add(1)).sub(1).div(2*lift)
  const light=straight(max(0,apart(pow(plain,vec3(one.div(contrast))).mul(node(half)).toVar(),meet)).toVar(),bend)
  return balance?light.div(tint(balance)):light
}
export const beforeFilm=Fn(([wanted]:[V3])=>exposedBeforeFilm(wanted).div(toneMappingExposure as unknown as Node<'float'>))

/** Give direct draws and lettering the same curve as the film pass. */
export function installFilm(display:Display){
  display.library.addToneMapping(film as unknown as Parameters<Display['library']['addToneMapping']>[0],CustomToneMapping)
  display.toneMapping=CustomToneMapping
}
