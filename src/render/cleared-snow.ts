import type {Node,TextureNode,VarNode} from 'three/webgpu'
import {If,clamp,float,max,min,mix,select,smoothstep,texture,vec2,vec3,vec4} from 'three/tsl'
import {grit} from './grit.js'
import {SNOW,clods,rutAt,slush} from './materials.js'
import {fresh,lacking,wintry} from './winter-day.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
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
    const worked=mix(road,walk,pavement).add(loose).add(lumps.mul(mix(.05,.042,pavement)))
    // New snow lies on all of it, and the first wheels and feet press it down.
    return mix(worked,max(worked,0).mul(.7).add(.05).add(lumps.mul(.016)).sub(max(mark,tread.mul(pavement)).min(1).mul(.024)),fresh).sub(lacking)
  }
  const high=height(here,lump).toVar(),slope=vec2(0).toVar()
  If(reach.lessThan(44).and(seen.greaterThan(0)),()=>{
    const step=max(pixel,.035).toVar(),rise=(e:V2)=>height(marked(p.add(e)),clods(p.add(e),across,down)).sub(high).div(step)
    slope.assign(vec2(rise(vec2(step,0)),rise(vec2(0,step))).negate().mul(smoothstep(30,44,reach).oneMinus()))
  })
  const soft=pixel.mul(.1).add(.005),cover=smoothstep(soft.negate(),soft,high).toVar()
  // Wheels turn it brown. Where nobody drives it is grey at worst, and what lies thick stays white on top.
  const used=mix(mix(smoothstep(.01,.2,here.r).mul(.42).add(.6),smoothstep(.05,.5,here.r).mul(.5).add(.12),bed),smoothstep(.01,.24,here.g).mul(.55).add(.1),pavement)
  const dirt=clamp(used.sub(smoothstep(.02,.07,high).mul(.24)).add(wide.a.sub(.5).mul(.3)),.04,1).mul(fresh.mul(.86).oneMinus()).toVar()
  const thin=smoothstep(0,.03,high).toVar(),fine=at(57,.41).toVar()
  const tone=mix(vec3(...SNOW).mul(lump.mul(.2).add(.96)),slush(lump.mul(.55),float(1)),dirt).mul(fine.g.mul(.34).add(.83)).mul(mix(.62,1,thin))
  // Nothing lies below a roof. The map marks one by wheels and feet at full pressure at once.
  const open=smoothstep(.985,.999,min(here.r,here.g)).mul(seen).oneMinus()
  const far=mix(mix(.44,.7,bed),.34,pavement).mul(smoothstep(0,.16,lacking).oneMinus()),share=mix(far,cover,seen).mul(open).toVar()
  // Crushed stone against the ice: single grains close by, and further off only their colour.
  const grains=at(150,.73),laid=smoothstep(.3,.68,wide.a.mul(.6).add(wide.r.mul(.4))).mul(.7).add(.3)
  const single=smoothstep(.69,.77,grains.r.add(laid.mul(.1)).sub(.05)).mul(smoothstep(.003,.011,pixel).oneMinus())
  return {cover:share,tone:mix(slush(lump.mul(.2),mix(float(.5),.36,pavement)),tone,seen).toVar(),slope,dirt:mix(.45,dirt,seen).toVar(),
    /** Little light reaches the hollows and the foot of a rim. */
    shade:clamp(lump.mul(.55).add(1.03).sub(slope.length().min(1.4).mul(.2)),.45,1.3).mul(seen).add(seen.oneMinus()).toVar(),
    foot:smoothstep(-.035,.004,high).mul(cover.oneMinus()).mul(seen).toVar(),
    sand:vec4(mix(vec3(.17,.135,.1),vec3(.52,.45,.36),grains.b),max(single,laid.mul(.1)).mul(mix(.3,1,pavement)).mul(smoothstep(20,60,reach).oneMinus())).toVar()}
}
export type Cleared={[K in keyof ReturnType<typeof clearedSnow>]:Node<K extends 'cover'|'dirt'|'shade'|'foot'?'float':K extends 'slope'?'vec2':K extends 'tone'?'vec3':'vec4'>}
/** A place that no plough has looked at yet, for a shader that finds out in a branch. */
export const untouched=()=>({cover:(float(0) as F).toVar(),tone:(vec3(0) as V3).toVar(),slope:(vec2(0) as V2).toVar(),dirt:(float(0) as F).toVar(),shade:(float(1) as F).toVar(),
  foot:(float(0) as F).toVar(),sand:(vec4(0) as Node<'vec4'>).toVar()})
export function sweep(into:ReturnType<typeof untouched>,place:Swept){
  const {cover,tone,slope,dirt,shade,foot,sand}=clearedSnow(place)
  into.cover.assign(cover);into.tone.assign(tone);into.slope.assign(slope);into.dirt.assign(dirt);into.shade.assign(shade);into.foot.assign(foot);into.sand.assign(sand)
}

/** What still lies on the ledges, sills and cornices of a house: its colour, and how much of it there is. Here and there one has thawed. `up`
 * is how much a face looks up. Off the cloth of an awning it slides. */
export function onLedges(p:V3,up:F){
  const at=(scale:number)=>texture(grit).sample(p.xz.add(p.y.mul(.37)).mul(scale/256)) as unknown as Node<'vec4'>
  const wide=at(.9).toVar(),fine=at(37),lies=smoothstep(.26,.31,wide.x.mul(.72).add(at(6).y.mul(.24)).add(fine.y.mul(.04)).add(fresh.mul(.3)))
  return vec4(vec3(...SNOW).mul(fine.x.mul(.2).add(.86)),lies.mul(smoothstep(.86,.95,up)).mul(wintry))
}

/** Lays it over the colour of the stone. `snow` is how much of it is winter. */
export function layCleared(albedo:VarNode<'vec3',V3>,{cover,tone,slope,dirt,shade,foot,sand}:Cleared,snow:F){
  const lies=cover.mul(snow).toVar(),clean=dirt.oneMinus()
  albedo.assign(mix(albedo,sand.rgb,sand.a.mul(snow)))
  // Snow keeps its foot wet and in the dark.
  albedo.mulAssign(foot.mul(snow).mul(.34).oneMinus())
  albedo.assign(mix(albedo,tone.mul(mix(1,.9,sand.a)),lies))
  return {cover:lies,ice:float(0),shade:mix(1,shade,lies),slope:slope.mul(lies),powder:clean.mul(lies),dirt,packed:lies.mul(dirt.mul(.55).oneMinus()),bare:lies.oneMinus()}
}
