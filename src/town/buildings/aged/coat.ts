import type {Node} from 'three/webgpu'
import {If,abs,dot,exp,float,floor,fract,length,max,mix,select,sign,sin,smoothstep,step,vec2,vec3} from 'three/tsl'
import {rainClock} from '../../../render/rain/air.js'
import {cut,groove,type Face,type Grains} from '../masonry.js'
import {CAST,CLAY,GRANITE,SAND} from './grains.js'
import {matterAt,stained,type Steps} from './maps.js'
import {FOOT,LEDGE,PIPE,SILL} from './runs.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
const one=float(1)
const turned=(p:V2)=>vec2(p.x.mul(.8).sub(p.y.mul(.6)),p.x.mul(.6).add(p.y.mul(.8)))

/** How far a house has aged, from 0 for a coat of this summer to 1. `lot` is one number of the house. Helsinki keeps its houses well: one in six is newly
 * painted, half show their traces from across the street, a quarter is due for paint, and one in twelve is bad. */
export const upkeep=(lot:F)=>select(lot.lessThan(.17),float(.08),select(lot.lessThan(.67),lot.mul(.55).add(.2),select(lot.lessThan(.92),lot.mul(.8),float(1))))

/** Painted lime plaster: sand under the paint, and the slow waves that the float left. */
export function plasterWall(grains:Grains,p:V2,steps:Steps,pixel:F,worn:F):Face{
  const own=matterAt(SAND,p,steps),b=grains(turned(p).mul(vec2(3.1,5.3))).sub(.5).toVar(),c=grains(p.mul(.83).add(7)).sub(.5).toVar()
  // A crack runs along the middle value of a slow field, bent by a faster one. It keeps its shade when it gets thinner than a pixel.
  const path=abs(c.x.add(b.x.mul(.17))).div(.55),wide=pixel.mul(.8).add(.0009)
  const crack=one.sub(smoothstep(wide.mul(.4),wide,path)).mul(float(.0009).div(wide)).mul(smoothstep(.1,.24,c.y)).mul(smoothstep(.35,.9,worn)).toVar()
  return {paint:vec3(own.shade.mul(.85).add(b.w.mul(.03)).add(c.w.mul(.05)).add(1).mul(one.sub(crack.mul(.55)))),
    lean:own.lean.mul(.8).add(b.yz.mul(.03)).add(vec2(0,crack.mul(-.4))),rough:float(.88)}
}
/** Concrete of a slab. Where the steel lies too near the surface it rusts, breaks a piece off and leaves a brown run.
 * `washed` is 1 where the cement has been washed off the pebbles, as on most slabs of the suburbs. */
export function castWall(grains:Grains,hash:(p:V2)=>F,p:V2,steps:Steps,pixel:F,worn:F,washed:F):Face{
  const size=vec2(1.7,1.3),cell=floor(p.div(size)).toVar(),lot=hash(cell.add(71)).toVar(),at=p.sub(cell.add(vec2(hash(cell.add(5)),hash(cell.add(19))).mul(.6).add(.2)).mul(size)).toVar()
  const bad=step(lot,worn.mul(worn).mul(.16)).toVar(),wide=pixel.add(.012),low=at.y.negate().toVar()
  const chip=smoothstep(.006,wide.add(.012),length(at.mul(vec2(.45,1)))).oneMinus().mul(bad),run=exp(abs(at.x).div(low.max(0).mul(.03).add(wide)).negate()).mul(exp(low.max(0).mul(-3.2))).mul(smoothstep(-.01,.02,low)).mul(bad)
  const own=matterAt(CAST,p,steps),pebbles=matterAt(GRANITE,p.mul(.6),{x:steps.x.mul(.6),y:steps.y.mul(.6)}),b=grains(p.mul(vec2(.9,2.3)).add(5)).sub(.5)
  return {paint:vec3(mix(own.shade.mul(.7),pebbles.shade.mul(.75),washed).add(b.x.mul(.05)).add(1)).mul(mix(vec3(1),vec3(.74,.5,.33),run.mul(.8))).mul(mix(vec3(1),vec3(.42,.27,.19),chip)),lean:mix(own.lean,pebbles.lean.mul(1.3),washed).add(b.zw.mul(.02)),rough:float(.84)}
}
/** Granite with its crystals. `dressed` is 1 for a face worked with a chisel and 0 for a sawn one, where the blade has left faint bows. */
export function graniteWall(grains:Grains,p:V2,steps:Steps,pixel:F,dressed:F):Face{
  const own=matterAt(GRANITE,p,steps),c=grains(p.mul(4.7).add(3)).sub(.5).toVar(),spar=smoothstep(.6,.95,own.more).toVar(),mica=smoothstep(.02,.2,own.more).oneMinus()
  const chisel=grains(turned(p).mul(vec2(61,73))).yw.sub(.5).mul(smoothstep(.004,.016,pixel).oneMinus())
  const saw=sin(p.y.add(c.x.mul(.03)).add(p.x.mul(p.x).mul(.004)).mul(760)).mul(smoothstep(.0015,.004,pixel).oneMinus()).mul(dressed.oneMinus())
  const rosy=vec3(.14,.01,-.07).mul(spar.sub(.55).add(c.y.mul(.5)))
  return {paint:vec3(1).add(rosy).mul(own.shade.add(c.x.mul(.12)).add(1)).mul(saw.mul(.018).add(1)),
    lean:own.lean.mul(dressed.mul(.8).add(.35)).add(chisel.mul(vec2(.75,.6)).mul(dressed)).add(vec2(0,saw.mul(.03))),rough:mica.mul(-.2).add(dressed.mul(.3)).add(.5)}
}

/** What a whole front shows between a hand's width and four metres, at any distance: each lift of the scaffold was painted on another day, the sun
 * bleaches some of it, dust lies under the cornice, and the surface has a slow wave. A tenth or less each. `much` is how lively the house is. */
export function livelyPlaster(grains:Grains,hash:(p:V2)=>F,p:V2,{head,n,seed,pixel,much}:{head:F;n:V3;seed:F;pixel:F;much:F}){
  const wide=grains(p.mul(.27).add(3)).sub(.5).toVar(),near=grains(turned(p).mul(.93).add(17)).sub(.5).toVar(),small=grains(p.mul(vec2(2.9,2.3)).add(41)).sub(.5).toVar(),dragged=grains(p.mul(vec2(1.9,.31)).add(23)).sub(.5)
  // One lift is as high as a man reaches, and one day's work seven metres long. The edge is where two coats overlap.
  const y=p.y.div(2.05).add(near.x.mul(.09)).add(small.y.mul(.03)).toVar(),row=floor(y).toVar(),x=p.x.div(7.3).add(hash(vec2(row,seed))).add(near.y.mul(.05)).toVar()
  const day=hash(vec2(floor(x).add(row.mul(7)),seed.add(5))).sub(.5),lap=pixel.mul(.7).add(.03),seam=one.sub(smoothstep(0,lap,abs(fract(y).sub(.5)).sub(.5).negate().mul(2.05))).mul(float(.03).div(lap))
  const tone=wide.x.mul(.28).add(near.z.mul(.22)).add(small.x.mul(.14)).add(dragged.x.mul(.09)).add(day.mul(.14)).sub(seam.mul(.05))
  const sun=smoothstep(-.2,.9,n.z).mul(wide.y.add(.5)).mul(.07),dust=exp(head.max(0).mul(-.6)).mul(near.w.add(.8)).mul(.24)
  return {paint:mix(vec3(1),vec3(1).add(tone.add(sun).sub(dust)).mul(vec3(1).add(vec3(.05,.004,-.07).mul(wide.z.add(small.z.mul(.6)).add(dust)))),much),lean:near.xy.mul(.07).add(small.zw.mul(.06)).mul(much)}
}
/** The same for brick: a load of the kiln is a band of some courses, and bricks from its hot and its cool side lie in clouds. */
export function livelyBrick(grains:Grains,hash:(p:V2)=>F,p:V2,{seed,row,pixel,much}:{seed:F;row:F;pixel:F;much:F}){
  const load=grains(p.mul(vec2(.11,1.15)).add(9)).sub(.5),wide=grains(p.mul(.37).add(31)).sub(.5).toVar(),near=grains(turned(p).mul(1.3).add(13)).sub(.5).toVar(),small=grains(p.mul(vec2(2.1,3.9)).add(27)).sub(.5)
  const course=hash(vec2(row,seed)).sub(.5).mul(smoothstep(.03,.08,pixel).oneMinus())
  const tone=load.x.mul(.17).add(wide.x.mul(.18)).add(near.x.mul(.17)).add(small.x.mul(.12)).add(course.mul(.06))
  return mix(vec3(1),vec3(1).add(tone).mul(vec3(1).add(vec3(.07,0,-.08).mul(wide.y.add(near.y.mul(.7))))),much)
}

/** Bricks of 270 by 75 mm in joints of 12 mm. Each has its own fire, and here and there somebody has put in one from another kiln. */
export function brickWall(hash:(p:V2)=>F,p:V2,steps:Steps,pixel:V2,worn:F,seed:F,ray:V2,pale:F){
  const size=vec2(.282,.087),row=p.y.div(size.y).toVar(),at=vec2(p.x.div(size.x).add(fract(floor(row).mul(.5))),row).toVar(),off=fract(at.add(.5)).sub(.5).mul(size).toVar()
  const deep=float(worn.mul(.004).add(.003)),post=groove(off.x,.006,deep,ray.x,pixel.x),bed=groove(off.y,.006,deep,ray.y,pixel.y),joint=max(post.open,bed.open).toVar(),stone=floor(at).toVar()
  // Whole bricks fade into their mean before one is as small as two pixels.
  const told=smoothstep(.024,.06,max(pixel.x.mul(.31),pixel.y)).oneMinus().toVar(),lot=hash(stone.add(seed)).toVar(),other=hash(stone.mul(3).add(seed).add(57)).toVar()
  const face=matterAt(CLAY,p.add(vec2(lot.mul(3.7),other.mul(5.3))),steps),lime=matterAt(SAND,p.mul(1.3),{x:steps.x.mul(1.3),y:steps.y.mul(1.3)})
  const odd=step(.975,other).toVar(),burnt=step(.93,lot).mul(odd.oneMinus())
  const fired=vec3(lot.sub(.5).mul(.15).add(1)).add(vec3(.05,0,-.05).mul(other.sub(.5))).mul(mix(vec3(1),mix(vec3(.72,.7,.75),vec3(.47,.45,.5),step(.985,lot)),burnt)).mul(mix(vec3(1),vec3(1.12,1.18,1.22),odd))
  // Rain washes the lime out of the joints, so that they lie deeper and darker from year to year.
  // Beside pale bricks it is the darker of the two, or their courses would be gone from across the street.
  const mortar=mix(vec3(.5,.475,.43),vec3(.27,.25,.225),smoothstep(.22,.42,pale)).mul(lime.shade.mul(1.3).add(1)).mul(mix(1,.78,worn))
  return {paint:mix(vec3(1),fired,told).mul(face.shade.mul(.9).add(1)),lean:mix(face.lean.add(vec2(other.sub(.5),lot.sub(.5)).mul(.035).mul(told)),lime.lean.mul(.8),joint).add(vec2(post.lean,bed.lean).mul(.22)),
    rough:mix(float(.8),float(.93),joint),bed:joint,dark:max(post.dark,bed.dark),mortar}
}

/** Sheet metal in folded cassettes of about 1.2 m by a floor's fourth: each hangs a little differently and is dented between its seams. `at` counts from
 * the middle of one in metres, `size` is how large it is, and `lot` and `other` are its own numbers. */
export function metalWall(grains:Grains,p:V2,at:V2,size:V2,pixel:V2,lot:F,other:F){
  const reach=size.mul(.5).sub(abs(at)).toVar(),post=cut(reach.x,.007,pixel.x),bed=cut(reach.y,.007,pixel.y),open=max(post.shade,bed.shade).toVar()
  const wave=grains(p.mul(vec2(1.7,2.3)).add(lot.mul(90))).sub(.5).toVar(),bulge=at.div(size).mul(lot.mul(.09).sub(.02))
  // Somebody has leaned a ladder or thrown a stone.
  const hit=at.sub(size.mul(vec2(lot.sub(.5),other.sub(.5)).mul(.7))).toVar(),near=exp(dot(hit,hit).mul(-260)).mul(step(.83,other))
  return {open,lean:bulge.add(wave.xy.mul(.05)).add(vec2(lot.sub(.5),other.sub(.5)).mul(.02)).sub(hit.mul(near).mul(4)).add(vec2(sign(at.x).mul(post.lean).negate(),sign(at.y).mul(bed.lean).negate()).mul(.8)),
    tone:lot.sub(.5).mul(.06).add(1)}
}

/** Dry street dirt. */
const DIRT=vec3(.105,.089,.072)
interface Weathered {
  p:V2;steps:Steps;pixel:F;grains:Grains
  /** Which way the wall faces and where the sun stands. */
  n:V3;sun:V3
  worn:F
  /** Metres above the pavement, below the nearest edge that sheds water, and from the end of a sill. `sill` is 1 where that edge is one. */
  foot:F;down:F;aside:F;sill:F
  /** How much water comes off that edge, and how far it stands out. */
  gush:F
  /** Metres to the rain pipe, and a number from 0 to 1 for this edge. */
  pipe:F;lot:F
  /** How much of all this shows, and how much of the place is granite. */
  share:F;stone:F
  /** Water on the street and rain in the air, from 0 to 1. */
  wet:F;falls:F
}
/** Which way the rain comes from, east and south. */
const FROM=vec2(-.91,.41)
/** What a hundred years of rain leave on a wall, and the rain that falls now on the same paths. Everything that sheds water has told how far it is.
 * Gives the wall, how dark it is with water, and how much of that still runs and shines. */
export function weatheredWall(wall:V3,{p,steps,pixel,grains,n,sun,worn,foot,down,aside,sill,gush,pipe,lot,share,stone,wet,falls}:Weathered){
  const out=wall.toVar(),dark=float(0).toVar(),film=float(0).toVar()
  If(share.greaterThan(0),()=>{
    const bare=stone.oneMinus().toVar(),old=worn.mul(1.1).add(.16).mul(share).mul(bare.mul(.65).add(.35)).toVar(),path=float(0).toVar(),low=float(0).toVar()
    const cloud=grains(p.mul(vec2(.61,.37)).add(31)).toVar()
    // Stains drink water before the paint does, so they show most in the rain.
    old.mulAssign(wet.mul(.45).add(1))
    const tint=(tone:V3,by:F)=>out.mulAssign(mix(vec3(1),tone,by.min(1)))
    If(sill.greaterThan(.5).and(down.lessThan(2.4)),()=>{
      // Two ends in five are bent up and shed next to nothing, and few leak badly. The same mark under every window is a pattern and not a trace.
      const run=stained(SILL,aside,down,steps,lot).toVar(),leaks=smoothstep(.3,.95,lot.mul(8.7).fract()).mul(.9).add(.12).toVar()
      tint(vec3(.27,.255,.235),run.x.mul(gush).mul(old).mul(leaks))
      tint(vec3(.71,.42,.23),run.w.mul(old).mul(leaks))
      // Each run dries up on its way, some below the next window and some at once. None ends in a straight line.
      const ends=lot.mul(5.3).fract().mul(1.5).add(.8).toVar()
      path.assign(run.y.mul(gush.min(1)).mul(leaks.mul(.6).add(.4)).mul(smoothstep(ends.mul(.25),ends,down.add(run.x.mul(.35))).oneMinus()))
    }).ElseIf(sill.lessThan(.5).and(down.lessThan(4)),()=>{
      const run=stained(LEDGE,p.x,down,steps,lot).toVar(),left=smoothstep(2.2,4,down).oneMinus(),much=gush.mul(left).toVar()
      tint(vec3(.27,.255,.235),run.x.mul(much).mul(old).mul(.95))
      tint(vec3(.71,.42,.23),run.w.mul(much).mul(old))
      out.mulAssign(run.z.mul(old).mul(.12).add(1))
      // Rain never reaches the first hand's widths under a wide ledge. They stay pale, and what soot settles there stays too.
      const lee=exp(down.div(gush.mul(.42)).negate()).toVar()
      out.mulAssign(lee.mul(.12).mul(old).add(1))
      tint(vec3(.5,.48,.45),exp(down.mul(-9)).mul(old).mul(cloud.x.mul(.6).add(.45)))
      path.assign(run.y.mul(much.min(1)))
      // Algae follow the damp where the sun never comes.
      tint(vec3(.76,.88,.6),smoothstep(.1,.8,n.z.negate()).mul(run.y.mul(.7).add(.15)).mul(cloud.y).mul(old).mul(bare))
    })
    // A pipe leaks at one joint in three. There the wall never dries.
    If(abs(pipe).lessThan(.58).and(foot.greaterThan(0)),()=>{
      const joints=foot.div(3.1).toVar(),below=fract(joints).oneMinus().mul(3.1).toVar(),own=fract(lot.mul(13).add(floor(joints).mul(.37))).toVar()
      const run=stained(PIPE,pipe,below,steps,fract(own.mul(7))).toVar(),leaks=step(.66,own).mul(old).toVar(),shut=smoothstep(2.4,3.1,below).oneMinus()
      tint(vec3(.27,.26,.235),run.x.mul(leaks).mul(1.25).add(run.x.mul(old).mul(.12)).mul(shut))
      // Nothing grows on the side that the sun dries.
      tint(vec3(.55,.68,.36),run.w.mul(leaks).mul(1.5).mul(shut).mul(smoothstep(-.35,.25,n.z).oneMinus()))
      tint(vec3(.7,.42,.24),run.x.mul(exp(below.mul(-2.4))).mul(old).mul(step(.45,own)).mul(1.3))
      path.assign(max(path,run.y.mul(shut).mul(leaks.min(.8).add(.12))))
    })
    If(foot.lessThan(1.2),()=>{
      const run=stained(FOOT,p.x,float(1.2).sub(foot),steps,lot).toVar(),street=share.mul(worn.mul(.5).add(.68)).toVar()
      // Where a piece has come off, the grey render under the paint shows, with a shadow along its upper edge.
      const chip=smoothstep(.35,.65,run.w).mul(old).mul(bare).toVar()
      out.assign(mix(out,vec3(.36,.33,.29).mul(cloud.y.mul(.3).add(.8)),chip.mul(.8)))
      out.assign(mix(out,DIRT.mul(cloud.z.mul(.5).add(1)),run.x.mul(.8).mul(street)))
      out.assign(mix(out,vec3(.62,.6,.57),run.z.mul(.4).mul(street).mul(smoothstep(.35,.7,cloud.w))))
      tint(vec3(.55,.54,.5),smoothstep(.02,.15,foot).oneMinus().mul(street))
      // Moss sits on the ledge of the pavement where the sun never comes.
      tint(vec3(.5,.66,.3),smoothstep(.02,.3,foot.add(cloud.x.sub(.5).mul(.25))).oneMinus().mul(smoothstep(0,.8,n.z.negate())).mul(old).mul(.8))
      low.assign(run.y)
    })
    // The rain of today. The windward side gets wet as a whole, beside the lee only the paths and the foot do.
    If(wet.greaterThan(.01),()=>{
      const driven=smoothstep(-.3,.7,dot(n.xz,FROM)).toVar(),open=smoothstep(.1,1,down.div(gush.mul(1.6).add(.2)).add(cloud.x.sub(.5).mul(.7))).toVar()
      const field=open.mul(driven).mul(smoothstep(.1,.75,wet.add(cloud.y.sub(.5).mul(.5)))).mul(.85),runs=smoothstep(.03,.55,path).mul(driven.mul(.35).add(.65))
      const soaked=max(field,max(runs,low.mul(1.25).min(1))).toVar()
      // Afterwards the sun side dries first and the middle of the wall before its foot, and the paths of the water stay longest.
      const late=cloud.w.mul(.3).add(runs.mul(.3)).add(low.mul(.3)).sub(smoothstep(-.1,.8,dot(n,sun)).mul(.25)).add(.2)
      dark.assign(soaked.mul(mix(smoothstep(late.sub(.14),late.add(.12),wet.oneMinus()).oneMinus(),1,falls)))
      // Water slips down in beads along the paths.
      const slip=grains(vec2(p.x.mul(41),p.y.mul(1.1).add(rainClock.mul(.62)))).x.toVar()
      film.assign(falls.mul(max(field.mul(.45),runs.mul(smoothstep(.42,.72,slip).mul(.65).add(.35)))))
      dark.mulAssign(share.min(1))
      film.mulAssign(share.min(1))
    })
  })
  return {wall:out,dark,film}
}
