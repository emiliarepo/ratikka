import {CustomToneMapping} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,clamp,dot,exp,exp2,float,log,log2,max,min,mix,pow,select,sqrt,step,toneMappingExposure,vec3} from 'three/tsl'
import type {Display} from './gpu/display.js'
import {initialLevel} from './levels.js'

type V3=Node<'vec3'>
type Share=number|Node<'float'>
const weights=vec3(.2126,.7152,.0722),one=float(1)
/* One curve for the whole picture, as film has: light over light plus a constant, raised to the contrast. It is straight
 * around middle grey, which it keeps. There it is 1.3 times as steep as the light, as in the pictures of a camera, so that
 * shade is deep and sunlit stone stands out. Towards the light it gets steeper by `lift`, so that white stone in the sun is as
 * bright as the paper and still has its shape. Nothing is cut off before five times that light. */
const white=1.005,grey=.18
function unlifted(lit:number,lift:number){return (Math.sqrt(1+4*lift*lit)-1)/(2*lift)}
export interface Film<V=Share>{
  /** A harder film leaves less of the shade and burns the sun sooner. */
  contrast:V
  half:V
  /** How much steeper the curve gets above middle grey. That is where a street in the noon sun lies, while dusk lies below, so one film can have the punch of a
   * noon and the open shade of an evening. */
  lift:number
  /** How much the channels meet before the curve. They part again after it. A bright colour then pales on its way to white and keeps its
   * hue, where each channel by itself would turn orange into yellow and sky into cyan. Contrast deepens every colour, blue shade into navy,
   * so a harder film needs more of this, but plaster in the sun loses its colour by it. */
  meet:V
  /** How much further light above `KNEE` still climbs, all channels alike. Each doubling then adds the same step, so what is brighter than a
   * white wall in the sun keeps its cream and runs to white slowly. White walls lie between .7 and 1.4. A knee below them takes a third off the depth of their joints.
   * 0 leaves it out. */
  climb:number
  /** How far strong warm and green colours stop short of the edge of what a screen can show. All the way, the sunlit red of a metro train
   * goes from 201 9 0 to 201 71 34, as in a photograph. Up to it the paint lost its folds and dirt. */
  soft:V
}
const part=.21,KNEE=2,LEAN=24,SPREAD=2
export const filmOf=(contrast:number,meet=.27,climb=0,soft=0,lift=.16):Film<number>=>({contrast,half:grey/unlifted(grey/(white-grey),lift)**(1/contrast),lift,meet,climb,soft})
/** How far the white of the picture goes to that of the shade: where the view lies in the shade, and where it lies in the sun. All the way would turn
 * granite yellow, as a film multiplies what is left. In photographs paving in the sun is warm, so there is no white for the sun. */
export const WHITE=[.6,.15] as const
/** What a camera multiplies the picture by, as powers of two, to come `share` of the way to a white that is white in this `light`. Blue light gets more
 * red and less blue. Warm light only gets more blue: less red too would turn cream plaster into mint. */
export const whiteIn=(light:V3,share:Share)=>{
  const {r,g,b}=max(light,1e-4).toVar(),gain=vec3(max(log2(g.div(r)),0),0,log2(r.add(g).div(2).div(b))).mul(node(share)).toVar()
  return gain.sub(log2(dot(exp2(gain),weights)))
}
/** The same among lamps, for all three colours alike. Blue alone turned white walls below warm lamps pink. What is left of the warmth is a candle's, not a sunset's. */
export const LAMPS=.7
export const whiteOf=(light:V3,share:Share)=>{
  const c=max(light,1e-4).toVar(),gain=log2(vec3(dot(c,weights)).div(c)).mul(node(share)).toVar()
  return gain.sub(log2(dot(exp2(gain),weights)))
}
/** The film of phones and Balanced. */
export const plain=filmOf(1.55)
/** The one film of High and Ultra, for noon, cloud, rain, dusk and night. Hours and weather differ by the light and by how far the eye opens, never by the film:
 * when noon had a harder one of its own, it looked like another game than dusk. Up to middle grey this is the film that evenings always had, within three steps
 * of 255. Above it is the hard film that noon had. */
export const street=filmOf(1.5,.2,.6,1,.9)
const inside=()=>initialLevel.passes>=2&&!initialLevel.compact?street:plain

const node=(share:Share)=>typeof share==='number'?float(share):share
const together=(c:V3,share:Share)=>mix(c,vec3(dot(c,weights)),node(share))
const apart=(c:V3,share:Share)=>c.sub(vec3(dot(c,weights)).mul(share)).div(typeof share==='number'?1-share:one.sub(share))
const bent=(c:V3,climb:number)=>{
  if(!climb)return c
  const l=max(dot(c,weights),1e-4).toVar()
  return c.mul(select(l.greaterThan(KNEE),log(max(l.div(KNEE).sub(1),0).div(climb).add(1)).mul(climb).add(1).mul(KNEE).div(l),1))
}
/** The light that `bent` turns into `c`. */
const straight=(c:V3,climb:number)=>{
  if(!climb)return c
  const l=max(dot(c,weights),1e-4).toVar()
  return c.mul(select(l.greaterThan(KNEE),exp(max(l.div(KNEE).sub(1),0).div(climb)).sub(1).mul(climb).add(1).mul(KNEE).div(l),1))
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
/** The colour that `eased` turns into `c`. The film has by then spread green and blue of an orange to about `SPREAD` times what set them apart. Beyond the edge there is none. Green then stops as far above blue as an orange needs to be known as one, or the orange
 * of a sign came out as pink. */
const uneased=(c:V3,soft:Share)=>{
  if(soft===0)return c
  const most=max(max(c.x,max(c.y,c.z)),1e-5).toVar(),{free,edge,pressed}=presses(c.y.sub(c.z).div(most).div(SPREAD)),off=min(one.sub(c.div(most)),edge).toVar(),over=max(off.sub(free),0).toVar()
  const open=most.mul(one.sub(min(off,free).add(over.div(one.sub(over.div(pressed)))))).toVar(),lean=clamp(c.y.sub(c.z).div(most),0,1/LEAN).mul(most).mul(step(edge.y,one.sub(c.y.div(most)))).toVar()
  return mix(c,vec3(open.x,select(lean.greaterThan(0),max(open.y,open.z.add(lean)),open.y),open.z),warm(c,most).mul(node(soft)))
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
export const develop=(light:V3,{contrast,half,lift,meet,climb,soft}:Film=inside())=>{
  const plain=pow(together(bent(light,climb),meet).div(node(half)).toVar(),vec3(node(contrast))).toVar(),lit=plain.mul(plain.mul(lift).add(1)).toVar()
  return clamp(calmed(eased(apart(lit.mul(white).div(lit.add(1)).toVar(),part).toVar(),soft).toVar(),soft),0,1)
}
const film=Fn(([colour,exposure]:[V3,Node<'float'>])=>develop(max(colour,0).mul(exposure).toVar()))
/** The colour that the film turns into `wanted`, for signs that keep their own. */
export const exposedBeforeFilm=(wanted:V3,{contrast,half,lift,meet,climb,soft}:Film=inside())=>{
  const shown=together(uneased(uncalmed(clamp(wanted,0,.97).toVar(),soft).toVar(),soft).toVar(),part).toVar()
  const plain=sqrt(shown.div(vec3(white).sub(shown)).mul(4*lift).add(1)).sub(1).div(2*lift)
  return straight(max(0,apart(pow(plain,vec3(one.div(contrast))).mul(node(half)).toVar(),meet)).toVar(),climb)
}
export const beforeFilm=Fn(([wanted]:[V3])=>exposedBeforeFilm(wanted).div(toneMappingExposure as unknown as Node<'float'>))

/** Give direct draws and lettering the same curve as the film pass. */
export function installFilm(display:Display){
  display.library.addToneMapping(film as unknown as Parameters<Display['library']['addToneMapping']>[0],CustomToneMapping)
  display.toneMapping=CustomToneMapping
}
