import type {Node,TextureNode,VarNode} from 'three/webgpu'
import {If,abs,clamp,float,max,min,mix,select,smoothstep,texture,vec2,vec3,vec4} from 'three/tsl'
import {blizzard} from './blizzard.js'
import {grit} from './grit.js'
import {initialLevel} from './levels.js'
import {SNOW,clods,rutAt,slush} from './materials.js'
import {DEEPEST} from './stir/settled.js'
import {sides,traced,tracesAt} from './traces.js'
import {fresh,lacking,thawed,wintry} from './winter-day.js'
import {wearTexture} from './wear.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
/** On Ultra old snow has a body: crushed lumps on top, a rim that thins out over a forearm, and stones that come through it one by one. */
const old=initialLevel.passes===3
/** New snow hides a street long before it lies at its full height. 1 where no stone shows. */
export const snowedIn=smoothstep(0,.55,fresh)
/** The picture of crushed snow lies three times, each time at its own angle: metres that it covers, metres from its lowest place to its highest,
 * and the angle. Its lumps are as large as a foot, which is what is left of it from ten metres on, then as a fist, and then they are crumbs. */
const CLODS=[7.3,.062,.28,-.96] as const,LUMPS=[2.3,.034,.8,.6] as const,CRUMBS=[.61,.009,-.47,.883] as const
/** Crushed snow at one place: how high it stands above its mean, which way it leans, and how open it is to the sky, from about -1 to 1. */
export function crushed(p:V2,across:V2,down:V2,pixel:F){
  const picture=texture(wearTexture())
  const layer=([metres,tall,c,s]:readonly [number,number,number,number])=>{
    const turn=(v:V2)=>vec2(v.x.mul(c).sub(v.y.mul(s)),v.x.mul(s).add(v.y.mul(c))).div(metres),step=max(pixel.mul(.7),metres/512).toVar()
    const at=(x:F|number,y:F|number)=>(picture.sample(turn(p.add(vec2(x,y)))) as unknown as TextureNode).grad(turn(across),turn(down)) as unknown as Node<'vec4'>
    const here=at(0,0).rg.toVar()
    return {high:here.r.sub(.36).mul(tall),open:here.g.sub(.5).mul(2),lean:vec2(here.r.sub(at(step,0).r),here.r.sub(at(0,step).r)).mul(tall).div(step)}
  }
  const huge=layer(CLODS),far=smoothstep(.002,.022,pixel).mul(.65).add(.35).toVar()
  const high=huge.high.mul(far).toVar(),open=huge.open.mul(far).toVar(),lean=huge.lean.mul(far).toVar()
  // Where a pixel is wider than a lump, only its mean is left, and three more looks at the picture would add nothing.
  for(const [size,sky,wide] of [[LUMPS,.7,.09],[CRUMBS,.5,.025]] as const)If(pixel.lessThan(wide),()=>{
    const own=layer(size),near=smoothstep(wide*.5,wide,pixel).oneMinus().toVar()
    high.addAssign(own.high.mul(near))
    open.addAssign(own.open.mul(near).mul(sky))
    lean.addAssign(own.lean.mul(near))
  })
  return {high,open,lean}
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
  /** Setts around the rails of a tram, where few cars drive. */
  rails?:Node<'bool'>
  /** How much people walk there, where the map of wheels and feet knows nothing. */
  trodden?:F
  /** Where the sun stands, if the snow shall throw shadows. */
  sun?:V3
  /** Powder that passing vehicles have laid there, from 0 to 1. */
  dusted?:F
}

/** How much of a layer this deep is slush. */
const soaking=(depth:F)=>smoothstep(.02,.001,depth)
const soaked=(clean:V3,soak:Node<'vec4'>,depth:F)=>mix(clean,soak.rgb,soaking(depth).mul(soak.a))

/** One layer of the same lumps for the corners of a bank, from 0 to 1: metres that the picture covers, its angle and how soft it is. */
export const block=(p:V2,metres:number,c:number,s:number,soft:number)=>texture(wearTexture()).sample(vec2(p.x.mul(c).sub(p.y.mul(s)),p.x.mul(s).add(p.y.mul(c))).div(metres)).level(float(soft)).r

/** What is left of the snow on a cleared street, as a height over the stone: ploughs, wheels, feet and salt take it down to the stone where
 * they pass, and it stays in lumps where nobody goes. So it has a thickness and a ragged rim, and never lies as a film. The ground, the decks
 * of bridges and the paint on the road all ask here. */
export function clearedSnow({p,across,down,reach,pavement,own,rails,trodden,sun,dusted}:Swept){
  const marked=(q:V2)=>trodden?vec4(0,trodden,0,0):rutAt(q)
  const at=(scale:number,shift:number)=>(texture(grit).sample(p.mul(scale/256).add(shift)) as unknown as TextureNode).grad(across.mul(scale/256),down.mul(scale/256)) as unknown as Node<'vec4'>
  const pixel=max(across.length(),down.length()).toVar(),bed=own?select(own,1,0):float(0)
  // From afar only the mean of tracks and snow is left.
  const seen=smoothstep(50,61,reach).oneMinus().mul(smoothstep(.3,.9,min(across.length(),down.length())).oneMinus()).toVar()
  const wide=at(.43,.13).toVar(),lump=clods(p,across,down).toVar(),blot=(old?at(.19,.57):wide).toVar(),here=marked(p).toVar()
  const loose=wide.r.sub(.5).mul(.05).add(wide.g.sub(.5).mul(.03)).toVar()
  const over=old?snowedIn.toVar():fresh
  /** Tyres cut lanes into it, and people walk in each other's steps, in a path half as wide as the pavement. */
  const pressed=(marks:Node<'vec4'>)=>{
    const stray=blot.r.sub(.5).mul(.2)
    return mix(smoothstep(.1,.33,marks.r.add(stray.mul(.4))),smoothstep(.42,.78,marks.g.add(stray)).mul(.8),pavement)
  }
  const height=(marks:Node<'vec4'>,lumps:F)=>{
    const mark=marks.r.mul(wide.b.sub(.5).mul(.9).add(1)),tread=marks.g.mul(wide.b.sub(.5).mul(.7).add(1))
    const road=mix(mix(.058,-.042,smoothstep(.05,.36,mark)),mix(.09,-.06,smoothstep(.16,.62,mark)),bed),walk=mix(.08,old?mix(-.055,.004,smoothstep(.5,.68,blot.b)):-.055,smoothstep(.02,.3,tread))
    const plain=mix(road,walk,pavement).add(loose).add(lumps.mul(mix(.05,.042,pavement))).toVar()
    // Near the stone it loses its thickness slowly, so its rim is no line but a strip of slush in patches.
    const worked=old?plain.mul(min(abs(plain).div(.05),1).mul(.74).add(.26)):plain
    // New snow lies on all of it, and the first wheels and feet press it down.
    return mix(worked,old?max(worked,0).mul(.6).add(.066).add(lumps.mul(.012)).sub(pressed(marks).mul(.045)):max(worked,0).mul(.7).add(.05).add(lumps.mul(.016)).sub(max(mark,tread.mul(pavement)).min(1).mul(.024)),over).sub(lacking).add(blizzard.deep.mul(smoothstep(46,58,reach)))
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
    const {high:rise,open:sky,lean}=crushed(p,across,down,pixel),body=smoothstep(-.05,.012,high).mul(over.mul(-.7).add(1)).mul(smoothstep(30,44,reach).oneMinus()).toVar()
    slope.mulAssign(over.mul(-.25).add(.6))
    slope.addAssign(lean.mul(body))
    open.assign(sky.mul(body))
    // At the rim they lie loose, so it breaks up into crumbs and small islands.
    high.addAssign(rise.mul(body).mul(smoothstep(.05,.005,high).mul(1.1).add(1)))
  })
  /** How white the powder on top makes a place. */
  const powdered=float(0).toVar(),/** Where it covers the stone it hides what the street below is like, or the line between a pavement and the road shows through. */buried=float(0).toVar()
  if(dusted)If(dusted.greaterThan(.004),()=>{
    // It gathers in patches first, and wheels and many feet carry it off.
    const lies=dusted.mul(max(here.r,here.g.mul(.5)).mul(1.4).min(1).oneMinus()).toVar(),deep=lies.mul(DEEPEST).add(blot.r.sub(.72).mul(.03).add(lump.mul(.006)).mul(lies.mul(2.2).min(1).oneMinus())).toVar()
    powdered.assign(smoothstep(0,.006,deep))
    buried.assign(smoothstep(.03,.15,lies))
    high.assign(max(high,deep).add(max(min(high,deep),0).mul(.6)))
    slope.mulAssign(powdered.mul(-.5).add(1))
  })
  /** The share of the sun that snow a hand and two hands away keeps off the stone. */
  const cast=float(0).toVar()
  if(old&&sun)If(high.lessThan(.02).and(high.greaterThan(-.09)).and(reach.lessThan(30)).and(sun.y.greaterThan(.01)),()=>{
    const way=sun.xz.normalize().toVar(),fall=sun.y.div(sun.xz.length().max(.05)).toVar()
    const above=(metres:number)=>{
      const q=p.add(way.mul(metres))
      return height(marked(q),clods(q,across,down)).sub(fall.mul(metres))
    }
    cast.assign(smoothstep(0,.012,max(above(.09),above(.2)).sub(max(high,0))).mul(smoothstep(20,30,reach).oneMinus()))
  })
  /** What a sole left on the bare stone. */
  const damp=float(0).toVar()
  if(traced){
    // A single shoe or tyre goes down to the ice, and what it pushes aside stands round it.
    const prints=tracesAt(p,across,down),depth=high.clamp(0,.06).toVar()
    damp.assign(prints.wet)
    If(depth.greaterThan(0).and(prints.cut.add(prints.lip).greaterThan(.01)),()=>{
      slope.assign(mix(slope,slope.mul(.3),prints.cut).add(sides(prints,depth)))
      high.addAssign(prints.lip.mul(.28).sub(prints.cut.mul(.82)).mul(depth))
      open.addAssign(prints.lip.mul(.16).sub(prints.cut.mul(.34)))
    })
  }
  const soft=pixel.mul(.1).add(old?.0025:.005),cover=smoothstep(soft.negate(),soft,high).toVar()
  // Wheels turn it brown, and the dirt sinks between the crumbs. Where nobody drives it is grey at worst, and what lies thick stays white on top.
  const used=mix(mix(old?smoothstep(.015,.15,here.r).mul(blot.g.mul(.5).add(.5)).mul(.95).add(.16):smoothstep(.01,.2,here.r).mul(.42).add(.6),smoothstep(.05,.5,here.r).mul(.5).add(.12),bed),smoothstep(.01,.24,here.g).mul(.55).add(.1),pavement)
  const dirt=clamp(used.sub(smoothstep(.02,.07,high).mul(.24)).add(wide.a.sub(.5).mul(.3)).sub(open.mul(.45)).add(thawed.mul(.38)),.04,1).mul((old?over.mul(.93):fresh.mul(.86)).oneMinus()).mul(powdered.mul(-.8).add(1)).mul(buried.mul(-.9).add(1)).toVar()
  const thin=smoothstep(0,.03,high).toVar(),fine=at(57,.41).toVar()
  const tone=mix(vec3(...SNOW).mul(lump.mul(.2).add(.96)),slush(lump.mul(.55),float(1)),dirt).mul(fine.g.sub(.5).mul(old?.1:.34).add(1)).mul(old?float(1):mix(.62,1,thin)).toVar(),soak=vec4(0).toVar()
  if(old){
    // What wheels leave between them has been ground up with sand for weeks.
    tone.mulAssign(smoothstep(.02,.16,here.r).mul(pavement.oneMinus()).mul(over.oneMinus()).mul(-.3).add(1))
    // The first boots press new snow into ice, with a little over half the light of powder. Tyres also mix the dirt of the road into it, and
    // throw some of that over what lies between them. In a photograph a driven road has about a third of the light of the pavement.
    tone.mulAssign(mix(vec3(1),vec3(.58,.595,.62),pressed(here).mul(mix(1,.72,bed)).mul(blot.g.mul(.4).add(.7)).min(1).mul(over).mul(max(pavement,bed))))
    If(over.greaterThan(0).and(pavement.lessThan(1)),()=>{
      // The map has squares of a quarter of a metre. Asked a little to one side, their edges break up into clumps instead of teeth.
      const clump=at(5.3,.29).toVar(),mark=marked(p.add(clump.rg.sub(.5).mul(.5)).add(wide.rb.sub(.5).mul(.3))).r.toVar()
      const torn=clump.b.sub(.5).mul(.3).add(lump.mul(.15)).add(blot.r.sub(.5).mul(.2)).add(fine.g.sub(.5).mul(.1)).toVar()
      const rolled=smoothstep(.13,.27,mark.add(torn)).toVar(),sprayed=smoothstep(.02,.16,mark.add(torn.mul(.4))),share=over.mul(pavement.oneMinus()).mul(bed.oneMinus()).mul(rails?select(rails,.45,1):1).toVar()
      // Clumps that the tyres have not crushed stay paler. Beside the rails of a tram nobody brings dirt from the road.
      const dirty=mix(vec3(.55,.53,.505),vec3(.74,.72,.7),smoothstep(.5,.66,clump.a.mul(.6).add(blot.g.mul(.25)).add(fine.a.mul(.15))))
      tone.mulAssign(mix(vec3(1),dirty,rolled.mul(share)))
      tone.mulAssign(mix(vec3(1),vec3(.8,.785,.765),sprayed.mul(share)))
    })
    // Exhaust, grit and salt stain what lies for weeks, here more and there less.
    tone.mulAssign(mix(vec3(1),vec3(.9,.8,.66),smoothstep(.4,.66,wide.g.mul(.6).add(wide.b.mul(.4))).mul(over.oneMinus())))
    // The last centimetres are slush: grey and soaked, and brown in patches where wheels throw the dirt of the street on it. Here a hand of it
    // lies before the snow, and there clean snow ends at the stone. A halo of one width would look painted.
    const thrown=smoothstep(.36,.6,wide.a.mul(.55).add(wide.g.mul(.2)).add(fine.r.mul(.25))).toVar()
    soak.assign(vec4(mix(vec3(.36,.345,.325),vec3(.19,.155,.12),thrown.mul(.85)).mul(fine.b.mul(.9).add(.55)),mix(.55,.85,thrown).mul(smoothstep(.36,.58,blot.r)).mul(smoothstep(.36,.6,wide.b.mul(.6).add(lump.mul(.5)).add(fine.a.mul(.4)))).mul(over.oneMinus())))
  }
  if(dusted)tone.assign(mix(tone,vec3(...SNOW).mul(lump.mul(.2).add(.86)).mul(fine.g.sub(.5).mul(.1).add(1)),buried.mul(.9)))
  const clean=tone.toVar()
  if(old)tone.assign(soaked(clean,soak,high))
  // Nothing lies below a roof. The map marks one by wheels and feet at full pressure at once.
  const roofless=smoothstep(.985,.999,min(here.r,here.g)).mul(seen).oneMinus()
  const far=mix(mix(.44,.7,bed),.34,pavement).mul(smoothstep(0,.16,lacking).oneMinus()),share=mix(far,cover,seen).mul(roofless).toVar()
  // Crushed stone against the ice: single grains close by, and further off only their colour.
  const grains=at(150,.73),laid=smoothstep(.3,.68,wide.a.mul(.6).add(wide.r.mul(.4))).mul(.7).add(.3)
  const single=(old?smoothstep(.75,.81,grains.r.add(laid.mul(.1)).sub(.05)).mul(.5):smoothstep(.69,.77,grains.r.add(laid.mul(.1)).sub(.05))).mul(smoothstep(.003,.011,pixel).oneMinus())
  return {cast,/** How wet a sole left the stone. */wet:damp,/** Metres that it rises above the stone, and the share of the place where that is known. */high,known:seen.mul(roofless).toVar(),/** What it looks like where it lies thick, and as slush, with the share of that. */clean,soak,cover:share,tone:mix(slush(lump.mul(.2),mix(float(.5),.36,pavement)),tone,seen).toVar(),slope,dirt:mix(.45,old?max(dirt,soaking(high).mul(soak.a)):dirt,seen).toVar(),
    /** Little light reaches the hollows and the foot of a rim. */
    shade:clamp(old?open.mul(.85).add(lump.mul(.3)).add(1.03):lump.mul(.55).add(1.03).sub(slope.length().min(1.4).mul(.2)),.4,1.3).mul(seen).add(seen.oneMinus()).toVar(),
    foot:smoothstep(old?-.012:-.035,.004,high).mul(cover.oneMinus()).mul(seen).toVar(),
    sand:vec4(old?mix(vec3(.085,.074,.062),vec3(.2,.18,.155),grains.b):mix(vec3(.17,.135,.1),vec3(.52,.45,.36),grains.b),max(single,laid.mul(.1)).mul(mix(old?smoothstep(.02,.16,here.r).mul(.5).add(.3):.3,1,pavement)).mul(smoothstep(20,60,reach).oneMinus())).toVar()}
}
export type Cleared={[K in keyof ReturnType<typeof clearedSnow>]:Node<K extends 'cast'|'wet'|'high'|'known'|'cover'|'dirt'|'shade'|'foot'?'float':K extends 'slope'?'vec2':K extends 'tone'|'clean'?'vec3':'vec4'>}
/** A place that no plough has looked at yet, for a shader that finds out in a branch. */
export const untouched=()=>({cast:(float(0) as F).toVar(),wet:(float(0) as F).toVar(),high:(float(0) as F).toVar(),known:(float(0) as F).toVar(),cover:(float(0) as F).toVar(),tone:(vec3(0) as V3).toVar(),clean:(vec3(0) as V3).toVar(),soak:(vec4(0) as Node<'vec4'>).toVar(),slope:(vec2(0) as V2).toVar(),dirt:(float(0) as F).toVar(),shade:(float(1) as F).toVar(),
  foot:(float(0) as F).toVar(),sand:(vec4(0) as Node<'vec4'>).toVar()})
export function sweep(into:ReturnType<typeof untouched>,place:Swept){
  const {cast,wet,high,known,cover,tone,clean,soak,slope,dirt,shade,foot,sand}=clearedSnow(place)
  into.cast.assign(cast);into.wet.assign(wet)
  into.high.assign(high);into.known.assign(known);into.cover.assign(cover);into.tone.assign(tone);into.clean.assign(clean);into.soak.assign(soak);into.slope.assign(slope);into.dirt.assign(dirt);into.shade.assign(shade);into.foot.assign(foot);into.sand.assign(sand)
}

/** The deepest joint between two stones, in metres. Snow stays in there where the stones beside it are bare. */
export const JOINT=.046
/** Once the stones are known, the high ones come through first, and in the joints it stays longest and cleanest. `rise` is how far this place
 * stands above the middle of its stone, in metres, and `pixel` how wide a pixel is there. */
export function sink({cover,high,known,tone,clean,soak,foot}:ReturnType<typeof untouched>,rise:F,pixel:F){
  const soft=pixel.mul(.1).add(.003),depth=high.sub(old?rise.mul(snowedIn.mul(-.85).add(1)):rise).toVar()
  cover.assign(mix(cover,smoothstep(soft.negate(),soft,depth),known))
  tone.assign(mix(tone,soaked(clean,soak,depth),known))
  // The stone right beside it lies in its shade.
  foot.assign(mix(foot,smoothstep(-.016,0,depth).mul(cover.oneMinus()).mul(1.7),known))
}

/** What still lies on the ledges, sills and cornices of a house: its colour, and how much of it there is. Here and there one has thawed. `up`
 * is how much a face looks up. Off the cloth of an awning it slides. */
export function onLedges(p:V3,up:F){
  const at=(scale:number)=>texture(grit).sample(p.xz.add(p.y.mul(.37)).mul(scale/256)) as unknown as Node<'vec4'>
  const wide=at(.9).toVar(),fine=at(37),lies=smoothstep(.26,.31,wide.x.mul(.72).add(at(6).y.mul(.24)).add(fine.y.mul(.04)).add(fresh.mul(.3)))
  return vec4(vec3(...SNOW).mul(fine.x.mul(.2).add(.86)),lies.mul(smoothstep(.86,.95,up)).mul(wintry))
}

/** Lays it over the colour of the stone. `snow` is how much of it is winter. */
export function layCleared(albedo:VarNode<'vec3',V3>,{cover,tone,slope,dirt,shade,foot,sand}:Omit<Cleared,'cast'|'wet'|'high'|'known'|'clean'|'soak'>,snow:F){
  const lies=cover.mul(snow).toVar(),clean=dirt.oneMinus()
  albedo.assign(mix(albedo,sand.rgb,sand.a.mul(snow)))
  // Snow keeps its foot wet and in the dark.
  albedo.mulAssign(foot.mul(snow).mul(.34).oneMinus())
  albedo.assign(mix(albedo,old?mix(tone,sand.rgb.mul(1.4),sand.a.mul(1.3).min(.8)):tone.mul(mix(1,.9,sand.a)),lies))
  return {cover:lies,ice:float(0),shade:mix(1,shade,lies),slope:slope.mul(lies),powder:clean.mul(lies),dirt,packed:lies.mul(dirt.mul(.55).oneMinus()),bare:lies.oneMinus()}
}
