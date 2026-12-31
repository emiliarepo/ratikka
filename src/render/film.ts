import {CustomToneMapping} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,clamp,dot,exp2,float,log2,max,min,mix,pow,select,sqrt,toneMappingExposure,vec3} from 'three/tsl'
import type {Display} from './gpu/display.js'
import {number} from './gpu/nodes.js'
import {initialLevel} from './levels.js'

type V3=Node<'vec3'>
type Share=number|Node<'float'>
const weights=vec3(.2126,.7152,.0722),one=float(1)
/* One curve for the whole picture, as film has: light over light plus a constant, raised to the contrast. It is straight
 * around middle grey, which it keeps. There it is 1.3 times as steep as the light, as in the pictures of a camera, so that
 * shade is deep and sunlit stone stands out. Towards the light it gets steeper by `lift`, so that white stone in the sun is as
 * bright as the paper and still has its shape. Nothing is cut off before five times that light. */
const white=1.005,lift=.16,grey=.18
function unlifted(lit:number){return (Math.sqrt(1+4*lift*lit)-1)/(2*lift)}
export interface Film<V=Share>{
  /** A harder film leaves less of the shade and burns the sun sooner. */
  contrast:V
  half:V
  /** How much the channels meet before the curve. They part again after it. A bright colour then pales on its way to white and keeps its
   * hue, where each channel by itself would turn orange into yellow and sky into cyan. Contrast deepens every colour, blue shade into navy,
   * so a harder film needs more of this, but plaster in the sun loses its colour by it. */
  meet:V
  /** How far light above `KNEE` is held back, all channels alike, so that plaster in the sun keeps its colour. */
  bend:V
  /** The foot of the curve, as light. Far above it nothing changes, and below it light falls to black twice as fast, as in a camera. Without it the
   * gap under a car stays dark grey where the film is soft, and a photograph has black. */
  toe:V
  /** How far strong warm and green colours stop short of the edge of what a screen can show. All the way, the sunlit red of a metro train
   * goes from 201 9 0 to 201 71 34, as in a photograph. Up to it the paint lost its folds and dirt. */
  soft:V
}
const part=.21,KNEE=.3,LEAN=24
export const filmOf=(contrast:number,meet=.27,bend=0,toe=0,soft=0):Film<number>=>({contrast,half:grey/unlifted(grey/(white-grey))**(1/contrast),meet,bend,toe,soft})
/** How far the white of the picture goes to that of the shade: where the view lies in the shade, and where it lies in the sun. All the way would turn
 * granite yellow, as a film multiplies what is left. In photographs paving in the sun is warm, so there is no white for the sun. */
export const WHITE=[.6,.15] as const
/** What a camera multiplies the picture by, as powers of two, to come `share` of the way to a white that is white in this `light`. Blue light gets more
 * red and less blue. Warm light only gets more blue: less red too would turn cream plaster into mint. */
export const whiteIn=(light:V3,share:Share)=>{
  const {r,g,b}=max(light,1e-4).toVar(),gain=vec3(max(log2(g.div(r)),0),0,log2(r.add(g).div(2).div(b))).mul(node(share)).toVar()
  return gain.sub(log2(dot(exp2(gain),weights)))
}
const plain=filmOf(1.55)
/** Ultra changes its film with the light. Nobody else does, so there the numbers are written into the shaders. */
const loaded={contrast:number(plain.contrast),half:number(plain.half),meet:number(plain.meet),bend:number(),toe:number(),soft:number()}
const inside=():Film=>initialLevel.passes===3?loaded:plain
export function loadFilm(film:Film<number>){
  loaded.contrast.value=film.contrast
  loaded.half.value=film.half
  loaded.meet.value=film.meet
  loaded.bend.value=film.bend
  loaded.toe.value=film.toe
  loaded.soft.value=film.soft
}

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
/** Middle grey stays where it is. */
const footed=(c:V3,toe:Share)=>{
  if(toe===0)return c
  const l=max(dot(c,weights),1e-6).toVar()
  return c.mul(l.mul(node(toe).div(grey).add(1)).div(l.add(node(toe))))
}
/** The light that `footed` turns into `c`. */
const unfooted=(c:V3,toe:Share)=>{
  if(toe===0)return c
  const l=max(dot(c,weights),1e-6).toVar(),more=node(toe).div(grey).add(1).toVar()
  return c.mul(l.add(sqrt(l.mul(l).add(l.mul(node(toe)).mul(more).mul(4)))).div(more.mul(2).mul(l)))
}
/** From which distance to grey on a channel is pressed together, and where the edge of the screen comes to lie. Blue may go further, so that the orange red of
 * a metro train pales towards orange and leaves stay green. A red that leans to no side keeps its hue: green then stops where blue does, or the wine red of a
 * pub tram would turn into brick. `lean` is how much further blue lies from the strongest channel than green does. */
const presses=(lean:Node<'float'>)=>{
  const orange=clamp(lean.mul(LEAN),0,1).toVar(),free=vec3(.72,mix(.86,.72,orange),.86).toVar(),edge=vec3(.895,mix(.965,.895,orange),.965).toVar()
  return {free,edge,pressed:one.div(one.div(edge.sub(free)).sub(one.div(one.sub(free)))).toVar()}
}
/** The sky and blue paint keep their colour. */
const warm=(c:V3,most:Node<'float'>)=>clamp(one.sub(c.z.sub(c.y).div(most).mul(4)),0,1)
const eased=(c:V3,soft:Share)=>{
  if(soft===0)return c
  const most=max(max(c.x,max(c.y,c.z)),1e-5).toVar(),{free,pressed}=presses(c.y.sub(c.z).div(most)),off=min(one.sub(c.div(most)),1).toVar(),over=max(off.sub(free),0).toVar()
  return mix(c,most.mul(one.sub(min(off,free).add(over.div(over.div(pressed).add(1))))),warm(c,most).mul(node(soft)))
}
/** The colour that `eased` turns into `c`. Beyond the edge there is none. */
const uneased=(c:V3,soft:Share)=>{
  if(soft===0)return c
  const most=max(max(c.x,max(c.y,c.z)),1e-5).toVar(),{free,edge,pressed}=presses(c.y.sub(c.z).div(most)),off=min(one.sub(c.div(most)),edge).toVar(),over=max(off.sub(free),0).toVar()
  return mix(c,most.mul(one.sub(min(off,free).add(over.div(one.sub(over.div(pressed)))))),warm(c,most).mul(node(soft)))
}
/** Sunlit violet loses a part of its colour and none of its light. The film drives green out of it and leaves red, so that the violet of a commuter train came out as
 * candy pink. In photographs of that train in the sun green is half as strong as red, and red two thirds of the white beside it. Shade is right without this. */
const VIOLET=.4,DIM=.08,FULL=.2
const violet=(l:Node<'float'>,soft:Share)=>clamp(l.sub(DIM).div(FULL-DIM),0,1).mul(node(soft)).mul(VIOLET)
/** How far green lies below red and blue, as a share of the light. It is below 0 for the sky, leaves, skin and orange, and they stay. */
const greenless=(c:V3,l:Node<'float'>)=>max(min(c.x,c.z).sub(c.y),0).div(l)
const calmed=(c:V3,soft:Share)=>{
  if(soft===0)return c
  const l=max(dot(c,weights),1e-5).toVar()
  return mix(vec3(l),c,one.div(greenless(c,l).mul(violet(l,soft)).add(1)))
}
/** The colour that `calmed` turns into `c`. */
const uncalmed=(c:V3,soft:Share)=>{
  if(soft===0)return c
  const l=max(dot(c,weights),1e-5).toVar()
  return max(mix(vec3(l),c,one.div(max(one.sub(greenless(c,l).mul(violet(l,soft))),.2))),0)
}
export const develop=(light:V3,{contrast,half,meet,bend,toe,soft}:Film=inside())=>{
  const plain=pow(together(footed(bent(light,bend),toe),meet).div(node(half)).toVar(),vec3(node(contrast))).toVar(),lit=plain.mul(plain.mul(lift).add(1)).toVar()
  return clamp(calmed(eased(apart(lit.mul(white).div(lit.add(1)).toVar(),part).toVar(),soft).toVar(),soft),0,1)
}
const film=Fn(([colour,exposure]:[V3,Node<'float'>])=>develop(max(colour,0).mul(exposure).toVar()))
/** The colour that the film turns into `wanted`, for signs that keep their own. */
export const exposedBeforeFilm=(wanted:V3,{contrast,half,meet,bend,toe,soft}:Film=inside())=>{
  const shown=together(uneased(uncalmed(clamp(wanted,0,.97).toVar(),soft).toVar(),soft).toVar(),part).toVar()
  const plain=sqrt(shown.div(vec3(white).sub(shown)).mul(4*lift).add(1)).sub(1).div(2*lift)
  return straight(unfooted(max(0,apart(pow(plain,vec3(one.div(contrast))).mul(node(half)).toVar(),meet)).toVar(),toe).toVar(),bend)
}
export const beforeFilm=Fn(([wanted]:[V3])=>exposedBeforeFilm(wanted).div(toneMappingExposure as unknown as Node<'float'>))

/** Give direct draws and lettering the same curve as the film pass. */
export function installFilm(display:Display){
  display.library.addToneMapping(film as unknown as Parameters<Display['library']['addToneMapping']>[0],CustomToneMapping)
  display.toneMapping=CustomToneMapping
}
