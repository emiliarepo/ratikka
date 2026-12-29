import type {Node} from 'three/webgpu'
import {cameraPosition,clamp,float,max,min,mix,smoothstep,vec2,vec3} from 'three/tsl'
import {initialLevel} from './levels.js'
import {PLASTER,SNOW,noise,rutAt,scan,tyrePaths} from './materials.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V4=Node<'vec4'>
type Paths=ReturnType<typeof tyrePaths>

/** The share of the ground that `snowCover` leaves white: ploughed carriageways, and pavements. */
export const COVERED=[.86,.9] as const
/** Tracks and the snow between them, too far away to tell apart. */
export const MINGLED=[.735,.725,.715] as const
/** Metres of snow that the plough leaves on a street. */
export const LAYER=.08
/** Snow under the tyres of a few cars: flat, grey and a little glassy. */
const PRESSED=vec3(.235,.21,.18)
/** Slush full of grit, where it lies thick and where it is wet through. */
export const slush=(lump:F,dirt:F)=>mix(vec3(.74,.72,.69),vec3(.17,.137,.108),dirt).mul(lump.mul(1.5).add(1))

/** Clods of snow and slush, 4 to 40 cm across, around 0. */
function clods(p:V2,x:V2,y:V2,fine=true){
  // Each size lies at its own angle, or the squares of the noise would show as a weave.
  const at=(scale:number,shift:number,c:number,s:number)=>{
    const lie=(v:V2)=>vec2(v.x.mul(c).sub(v.y.mul(s)),v.x.mul(s).add(v.y.mul(c))).mul(scale/256)
    return noise.sample(lie(p).add(shift)).grad(lie(x),lie(y)) as unknown as V4
  }
  const large=at(2.9,0,.96,.28).r.sub(.5).mul(.62)
  // A phone has no relief on them, so its second size is finer and stronger.
  if(initialLevel.compact)return large.add(at(10,.37,.72,-.694).g.sub(.5).mul(.56))
  const both=large.add(at(8.3,.37,.72,-.694).g.sub(.5).mul(.42))
  return fine?both.add(at(21,.71,.5,.866).b.sub(.5).mul(.26)):both
}
/** Where snow lies, and what colour the wheels gave it. `pavement` is 1 where people walk: a trodden sheet with bare islands. It is 0 on
 * carriageways. There the snow stays white beside the lanes, wheels rub it grey and press two darker paths into it, and only many wear
 * through to the wet stone. Ground and road paint must agree on it. `dirt` is 0 on clean snow, and `shine` where it is wet. */
export function thinned(p:V2,x:V2,y:V2,pavement:F,paths:Paths){
  // The scans are read as if through a wide pixel: islands of snow, not grains.
  const part=(layer:number,at:(v:V2)=>V2,wide:F|number)=>scan(float(layer),at(p),at(x.add(vec2(wide,0))),at(y.add(vec2(0,wide)))).w
  const fine=mix(3.12,5.3,pavement)
  const {mark,tread}=paths,lump=clods(p,x,y).toVar()
  const small=lump.mul(.6).add(.54)
  const field=part(PLASTER,v=>v.div(17),mix(.3,.5,pavement)).mul(mix(.5,.62,pavement)).add(small.mul(mix(.4,.32,pavement))).sub(.49).toVar()
  // Tracks run on down the street. Along them a pixel may be long, as long as it is narrow across.
  const close=smoothstep(33,53,p.sub(cameraPosition.xz).length()).oneMinus().mul(smoothstep(.2,.6,x.length().mul(y.length()).sqrt()).oneMinus())
  const walk=smoothstep(.36,.62,float(.96).sub(tread.mul(.68)).add(field.mul(.4)).add(lump.mul(.24))).mul(.69).add(.29)
  // The noise only scales the pressure. So it frays and bends the edge of a track, and where no tyre rolls it draws nothing.
  const worn=mark.mul(clamp(field.add(lump.mul(1.2)),-.3,.3).add(1)).toVar()
  const rubbed=smoothstep(.05,.34,worn),pressed=smoothstep(.26,.78,worn).toVar(),bare=smoothstep(.7,.98,mark).toVar()
  const white=vec3(...SNOW).mul(lump.mul(.16).add(.97))
  const tone=mix(mix(white,slush(lump,float(.34)),rubbed),PRESSED.mul(lump.mul(.4).add(1)),pressed)
  const road=bare.mul(.4).oneMinus().mul(.97)
  // Wheels and feet never press as hard as this at once, so it marks what lies below a roof. See ground/ruts.ts.
  const open=smoothstep(.985,.999,min(mark,tread)).mul(close).oneMinus()
  return {open,cover:mix(mix(COVERED[0],road,close),mix(COVERED[1],walk,close),pavement).mul(open),tone:mix(vec3(...MINGLED),tone,close),
    dirt:max(pressed,rubbed.mul(.5)).mul(close),shine:pressed.mul(.25).add(bare.mul(.7)).mul(close)}
}

/** How snow stands at a place. `height` is 0 on the stone and 1 on the untouched layer. Wheels and feet do not thin it. They break it, so that
 * clods with steep sides are left, and in the end the pressed floor. `edge` is more than 0 where the layer holds. `kerb` is 1 where the plough heaps it up. */
export function crust(p:V2,x:V2,y:V2,{pavement,kerb=float(0)}:{pavement:F;kerb?:F},marks:{mark:F;tread:F}=footing(p),fine=true){
  const wide=noise.sample(p.mul(1.1/256)).level(float(0)) as unknown as V4,sway=wide.b.sub(.5).mul(.7).add(1),lump=clods(p,x,y,fine).toVar()
  const press=mix(smoothstep(.06,.62,marks.mark.mul(sway)),smoothstep(.1,.7,marks.tread.mul(sway)),pavement).mul(kerb.mul(.8).oneMinus()).toVar()
  const edge=lump.add(.52).sub(press.mul(mix(.88,.74,pavement))).toVar(),whole=smoothstep(-.1,.1,edge)
  const top=mix(wide.r.sub(.5).mul(.3).add(.86),lump.mul(.65).add(.43),press).add(lump.mul(.1))
  const floor=mix(smoothstep(.72,.98,marks.mark).oneMinus().mul(.1),.26,pavement).add(lump.mul(mix(.06,.16,pavement)))
  return {height:max(whole.mul(top),floor).clamp(0,1).toVar(),press,edge,lump}
}
const footing=(p:V2)=>{const marks=rutAt(p);return {mark:marks.r,tread:marks.g}}

/** The same as `thinned`, for a layer that stands. */
export function broken(p:V2,x:V2,y:V2,pavement:F,paths:Paths,kerb?:F){
  const {mark,tread}=paths,stand=crust(p,x,y,{pavement,kerb},paths),{height,press,edge,lump}=stand
  const close=smoothstep(33,53,p.sub(cameraPosition.xz).length()).oneMinus().mul(smoothstep(.2,.6,x.length().mul(y.length()).sqrt()).oneMinus()).toVar()
  const low=smoothstep(mix(.16,.3,pavement),mix(.34,.62,pavement),height).oneMinus().toVar(),bare=smoothstep(.74,1,mark.add(lump.mul(.4))).mul(low).toVar()
  const stained=smoothstep(.02,.75,press.add(lump.mul(.35))).mul(.9).toVar(),white=vec3(...SNOW).mul(lump.mul(.12).add(1)).toVar()
  const road=mix(mix(white,vec3(.46,.42,.375).mul(lump.mul(.9).add(1)),stained),vec3(.3,.285,.27).mul(lump.mul(.6).add(1)),low)
  const walk=mix(white,white.mul(.66).mul(lump.mul(.35).add(1)),low)
  const open=smoothstep(.985,.999,min(mark,tread)).mul(close).oneMinus()
  return {...stand,low,open,cover:mix(mix(COVERED[0],bare.mul(.85).oneMinus().mul(.97),close),mix(COVERED[1],low.mul(-.07).add(.97),close),pavement).mul(open),
    tone:mix(vec3(...MINGLED),mix(road,walk,pavement),close),dirt:max(low,stained.mul(.5)).mul(close),
    shine:smoothstep(.3,.8,mark).mul(.25).add(bare.mul(.7)).mul(low).mul(close)}
}
/** Where snow lies for what is painted on a carriageway. */
export const snowCover=(p:V2,x:V2,y:V2)=>{
  const paths=tyrePaths(p,x,y)
  return initialLevel.compact?thinned(p,x,y,float(0),paths):broken(p,x,y,float(0),paths)
}
