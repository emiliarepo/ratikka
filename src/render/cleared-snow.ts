import type {Node,TextureNode,VarNode} from 'three/webgpu'
import {If,abs,clamp,float,max,min,mix,select,smoothstep,texture,vec2,vec3,vec4} from 'three/tsl'
import {grit} from './grit.js'
import {initialLevel} from './levels.js'
import {SNOW,clods,rutAt,slush} from './materials.js'
import {fresh,wintry} from './winter-day.js'
import {wearTexture} from '../town/ground/wear.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
/** On Ultra old snow has a body: crushed lumps on top, a rim that thins out over a forearm, and stones that come through it one by one. */
const old=initialLevel.passes===3
/** The picture of crushed snow lies twice, each time at its own angle: metres that it covers, metres from its lowest place to its highest,
 * and the angle. Once its lumps are as large as a fist, and once they are crumbs. */
const LUMPS=[2.3,.034,.8,.6] as const,CRUMBS=[.61,.009,-.47,.883] as const
/** Crushed snow at one place: how high it stands above its mean, which way it leans, and how open it is to the sky, from about -1 to 1. */
function crushed(p:V2,across:V2,down:V2,pixel:F){
  const picture=texture(wearTexture())
  const layer=([metres,tall,c,s]:readonly [number,number,number,number])=>{
    const turn=(v:V2)=>vec2(v.x.mul(c).sub(v.y.mul(s)),v.x.mul(s).add(v.y.mul(c))).div(metres),step=max(pixel.mul(.7),metres/512).toVar()
    const at=(x:F|number,y:F|number)=>(picture.sample(turn(p.add(vec2(x,y)))) as unknown as TextureNode).grad(turn(across),turn(down)) as unknown as Node<'vec4'>
    const here=at(0,0).rg.toVar()
    return {high:here.r.sub(.36).mul(tall),open:here.g.sub(.5).mul(2),lean:vec2(here.r.sub(at(step,0).r),here.r.sub(at(0,step).r)).mul(tall).div(step)}
  }
  const large=layer(LUMPS),small=layer(CRUMBS)
  return {high:large.high.add(small.high),open:large.open.mul(.7).add(small.open.mul(.5)),lean:large.lean.add(small.lean)}
}
export interface Swept {
  p:V2
  /** How far `p` moves in a pixel. Take them before any branch. */
  across:V2;down:V2
  /** Metres from the eye. */
  reach:F
  /** 1 where people walk, 0 where wheels roll. */
  pavement:F
  /** A track bed that no car uses. */
  own?:Node<'bool'>
  /** How much people walk there, where the map of wheels and feet knows nothing. */
  trodden?:F
}

/** How much of a layer this deep is slush. */
const soaking=(depth:F)=>smoothstep(.013,.001,depth)
const soaked=(clean:V3,soak:Node<'vec4'>,depth:F)=>mix(clean,soak.rgb,soaking(depth).mul(soak.a))

/** What is left of the snow on a cleared street, as a height over the stone: ploughs, wheels, feet and salt take it down to the stone where
 * they pass, and it stays in lumps where nobody goes. So it has a thickness and a ragged rim, and never lies as a film. The ground, the decks
 * of bridges and the paint on the road all ask here. */
export function clearedSnow({p,across,down,reach,pavement,own,trodden}:Swept){
  const marked=(q:V2)=>trodden?vec4(0,trodden,0,0):rutAt(q)
  const at=(scale:number,shift:number)=>(texture(grit).sample(p.mul(scale/256).add(shift)) as unknown as TextureNode).grad(across.mul(scale/256),down.mul(scale/256)) as unknown as Node<'vec4'>
  const pixel=max(across.length(),down.length()).toVar(),bed=own?select(own,1,0):float(0)
  // From afar only the mean of tracks and snow is left.
  const seen=smoothstep(50,61,reach).oneMinus().mul(smoothstep(.3,.9,min(across.length(),down.length())).oneMinus()).toVar()
  const wide=at(.43,.13).toVar(),lump=clods(p,across,down).toVar(),here=marked(p).toVar()
  const loose=wide.r.sub(.5).mul(.05).add(wide.g.sub(.5).mul(.03)).toVar()
  const height=(marks:Node<'vec4'>,lumps:F)=>{
    const mark=marks.r.mul(wide.b.sub(.5).mul(.9).add(1)),tread=marks.g.mul(wide.b.sub(.5).mul(.7).add(1))
    const road=mix(mix(.058,-.042,smoothstep(.05,.36,mark)),mix(.09,-.06,smoothstep(.16,.62,mark)),bed),walk=mix(.08,-.055,smoothstep(.02,.3,tread))
    const plain=mix(road,walk,pavement).add(loose).add(lumps.mul(mix(.05,.042,pavement))).toVar()
    // Near the stone it loses its thickness slowly, so its rim is no line but a strip of slush in patches.
    const worked=old?plain.mul(min(abs(plain).div(.05),1).mul(.74).add(.26)):plain
    // New snow lies on all of it, and the first wheels and feet press it down.
    return mix(worked,max(worked,0).mul(.7).add(.05).add(lumps.mul(.016)).sub(max(mark,tread.mul(pavement)).min(1).mul(.024)),fresh)
  }
  const high=height(here,lump).toVar(),slope=vec2(0).toVar()
  If(reach.lessThan(44).and(seen.greaterThan(0)),()=>{
    const step=max(pixel,.035).toVar(),rise=(e:V2)=>height(marked(p.add(e)),clods(p.add(e),across,down)).sub(high).div(step)
    slope.assign(vec2(rise(vec2(step,0)),rise(vec2(0,step))).negate().mul(smoothstep(30,44,reach).oneMinus()))
  })
  /** How open a place is between the lumps. */
  const open=float(0).toVar()
  if(old)If(reach.lessThan(44).and(seen.greaterThan(0)).and(high.greaterThan(-.05)),()=>{
    // Many feet and wheels press it flat, and new snow hides it. Beyond the rim single crumbs lie on the stone.
    const {high:rise,open:sky,lean}=crushed(p,across,down,pixel),body=smoothstep(-.05,.012,high).mul(fresh.mul(-.75).add(1)).mul(smoothstep(30,44,reach).oneMinus()).toVar()
    slope.mulAssign(.6)
    slope.addAssign(lean.mul(body))
    open.assign(sky.mul(body))
    // At the rim they lie loose, so it breaks up into crumbs and small islands.
    high.addAssign(rise.mul(body).mul(smoothstep(.05,.005,high).mul(1.1).add(1)))
  })
  const soft=pixel.mul(.1).add(old?.0025:.005),cover=smoothstep(soft.negate(),soft,high).toVar()
  // Wheels turn it brown. Where nobody drives it is grey at worst, and what lies thick stays white on top.
  const used=mix(mix(smoothstep(.01,.2,here.r).mul(.42).add(.6),smoothstep(.05,.5,here.r).mul(.5).add(.12),bed),smoothstep(.01,.24,here.g).mul(.55).add(.1),pavement)
  const dirt=clamp(used.sub(smoothstep(.02,.07,high).mul(.24)).add(wide.a.sub(.5).mul(.3)),.04,1).mul(fresh.mul(.86).oneMinus()).toVar()
  const thin=smoothstep(0,.03,high).toVar(),fine=at(57,.41).toVar()
  const tone=mix(vec3(...SNOW).mul(lump.mul(.2).add(.96)),slush(lump.mul(.55),float(1)),dirt).mul(fine.g.sub(.5).mul(old?.1:.34).add(1)).mul(old?float(1):mix(.62,1,thin)).toVar(),soak=vec4(0).toVar()
  if(old){
    // Exhaust, grit and salt stain what lies for weeks, here more and there less.
    tone.mulAssign(mix(vec3(1),vec3(.9,.8,.66),smoothstep(.4,.66,wide.g.mul(.6).add(wide.b.mul(.4))).mul(fresh.oneMinus())))
    // The last centimetre is slush: grey and soaked, and brown in patches where wheels throw the dirt of the street on it.
    const thrown=smoothstep(.36,.6,wide.a.mul(.55).add(wide.g.mul(.2)).add(fine.r.mul(.25))).toVar()
    soak.assign(vec4(mix(vec3(.36,.345,.325),vec3(.19,.155,.12),thrown.mul(.85)).mul(fine.b.mul(.9).add(.55)),mix(.55,.85,thrown).mul(fresh.oneMinus())))
  }
  const clean=tone.toVar()
  if(old)tone.assign(soaked(clean,soak,high))
  // Nothing lies below a roof. The map marks one by wheels and feet at full pressure at once.
  const roofless=smoothstep(.985,.999,min(here.r,here.g)).mul(seen).oneMinus()
  const far=mix(mix(.44,.7,bed),.34,pavement),share=mix(far,cover,seen).mul(roofless).toVar()
  // Crushed stone against the ice: single grains close by, and further off only their colour.
  const grains=at(150,.73),laid=smoothstep(.3,.68,wide.a.mul(.6).add(wide.r.mul(.4))).mul(.7).add(.3)
  const single=smoothstep(.69,.77,grains.r.add(laid.mul(.1)).sub(.05)).mul(smoothstep(.003,.011,pixel).oneMinus())
  return {/** Metres that it rises above the stone, and the share of the place where that is known. */high,known:seen.mul(roofless).toVar(),/** What it looks like where it lies thick, and as slush, with the share of that. */clean,soak,cover:share,tone:mix(slush(lump.mul(.2),mix(float(.5),.36,pavement)),tone,seen).toVar(),slope,dirt:mix(.45,old?max(dirt,soaking(high).mul(soak.a)):dirt,seen).toVar(),
    /** Little light reaches the hollows and the foot of a rim. */
    shade:clamp(old?open.mul(.85).add(lump.mul(.3)).add(1.03):lump.mul(.55).add(1.03).sub(slope.length().min(1.4).mul(.2)),.4,1.3).mul(seen).add(seen.oneMinus()).toVar(),
    foot:smoothstep(old?-.012:-.035,.004,high).mul(cover.oneMinus()).mul(seen).toVar(),
    sand:vec4(mix(vec3(.17,.135,.1),vec3(.52,.45,.36),grains.b),max(single,laid.mul(.1)).mul(mix(.3,1,pavement)).mul(smoothstep(20,60,reach).oneMinus())).toVar()}
}
export type Cleared={[K in keyof ReturnType<typeof clearedSnow>]:Node<K extends 'high'|'known'|'cover'|'dirt'|'shade'|'foot'?'float':K extends 'slope'?'vec2':K extends 'tone'|'clean'?'vec3':'vec4'>}
/** A place that no plough has looked at yet, for a shader that finds out in a branch. */
export const untouched=()=>({high:(float(0) as F).toVar(),known:(float(0) as F).toVar(),cover:(float(0) as F).toVar(),tone:(vec3(0) as V3).toVar(),clean:(vec3(0) as V3).toVar(),soak:(vec4(0) as Node<'vec4'>).toVar(),slope:(vec2(0) as V2).toVar(),dirt:(float(0) as F).toVar(),shade:(float(1) as F).toVar(),
  foot:(float(0) as F).toVar(),sand:(vec4(0) as Node<'vec4'>).toVar()})
export function sweep(into:ReturnType<typeof untouched>,place:Swept){
  const {high,known,cover,tone,clean,soak,slope,dirt,shade,foot,sand}=clearedSnow(place)
  into.high.assign(high);into.known.assign(known);into.cover.assign(cover);into.tone.assign(tone);into.clean.assign(clean);into.soak.assign(soak);into.slope.assign(slope);into.dirt.assign(dirt);into.shade.assign(shade);into.foot.assign(foot);into.sand.assign(sand)
}

/** The deepest joint between two stones, in metres. Snow stays in there where the stones beside it are bare. */
export const JOINT=.046
/** Once the stones are known, the high ones come through first, and in the joints it stays longest and cleanest. `rise` is how far this place
 * stands above the middle of its stone, in metres, and `pixel` how wide a pixel is there. */
export function sink({cover,high,known,tone,clean,soak}:ReturnType<typeof untouched>,rise:F,pixel:F){
  const soft=pixel.mul(.1).add(.003),depth=high.sub(rise).toVar()
  cover.assign(mix(cover,smoothstep(soft.negate(),soft,depth),known))
  tone.assign(mix(tone,soaked(clean,soak,depth),known))
}

/** What still lies on the ledges, sills and cornices of a house: its colour, and how much of it there is. Here and there one has thawed. `up`
 * is how much a face looks up. Off the cloth of an awning it slides. */
export function onLedges(p:V3,up:F){
  const at=(scale:number)=>texture(grit).sample(p.xz.add(p.y.mul(.37)).mul(scale/256)) as unknown as Node<'vec4'>
  const wide=at(.9).toVar(),fine=at(37),lies=smoothstep(.26,.31,wide.x.mul(.72).add(at(6).y.mul(.24)).add(fine.y.mul(.04)).add(fresh.mul(.3)))
  return vec4(vec3(...SNOW).mul(fine.x.mul(.2).add(.86)),lies.mul(smoothstep(.86,.95,up)).mul(wintry))
}

/** Lays it over the colour of the stone. `snow` is how much of it is winter. */
export function layCleared(albedo:VarNode<'vec3',V3>,{cover,tone,slope,dirt,shade,foot,sand}:Omit<Cleared,'high'|'known'|'clean'|'soak'>,snow:F){
  const lies=cover.mul(snow).toVar(),clean=dirt.oneMinus()
  albedo.assign(mix(albedo,sand.rgb,sand.a.mul(snow)))
  // Snow keeps its foot wet and in the dark.
  albedo.mulAssign(foot.mul(snow).mul(.34).oneMinus())
  albedo.assign(mix(albedo,tone.mul(mix(1,.9,sand.a)),lies))
  return {cover:lies,ice:float(0),shade:mix(1,shade,lies),slope:slope.mul(lies),powder:clean.mul(lies),dirt,packed:lies.mul(dirt.mul(.55).oneMinus()),bare:lies.oneMinus()}
}
