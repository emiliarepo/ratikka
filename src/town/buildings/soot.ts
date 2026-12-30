import type {Node,TextureNode} from 'three/webgpu'
import {If,abs,exp,float,floor,fract,max,mix,select,smoothstep,step,vec2,vec3} from 'three/tsl'
import type {Grains} from './masonry.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
const one=float(1)
/** Dry street dirt, and the sheet metal that covers whatever looks up. */
const DIRT=vec3(.105,.089,.072),SHEET=vec3(.17,.175,.18)
/** A step at `middle` that is as wide as the pixel is large, so that far off it is the mean of what it was. */
const over=(v:F,middle:number,soft:F)=>smoothstep(float(middle).sub(soft),float(middle).add(soft),v)
const softness=(pixel:F,cells:number)=>pixel.mul(cells).mul(.3).add(.055).min(.42)
const turned=(p:V2)=>vec2(p.x.mul(.8).sub(p.y.mul(.6)),p.x.mul(.6).add(p.y.mul(.8)))

/** The threads that rain draws in the soot of a face, 3 to 15 cm wide. They have edges, and no beginning. */
export function threads(grains:Grains,p:V2,pixel:F){
  const thin=grains(p.mul(vec2(23,.7))),wide=grains(p.mul(vec2(6.7,.29)).add(17))
  return over(thin.x.mul(.5).add(wide.x.mul(.5)),.57,softness(pixel,23))
}
/** What runs down from an edge `down` metres above: each thread has a length of its own, and keeps its line. */
function drips(grains:Grains,p:V2,down:F,pixel:F){
  const edge=p.y.add(down).mul(2.7).toVar(),along=p.x.add(grains(p.mul(vec2(.9,1.7))).x.sub(.5).mul(.035)).toVar()
  const thin=grains(vec2(along.mul(19),edge)).toVar(),wide=grains(vec2(along.mul(2.9),edge.add(31))).toVar()
  const there=over(thin.x.mul(.6).add(wide.x.mul(.4)),.5,softness(pixel,19)),long=wide.y.mul(wide.y).mul(2.9).add(.14)
  // Iron in the wall rusts, and lime comes out of a joint.
  const rare=over(wide.z.mul(.7).add(thin.z.mul(.3)),.71,softness(pixel,19))
  return {soot:there.mul(exp(down.div(long).negate())),rust:rare.mul(exp(down.mul(-1.3))).mul(smoothstep(.02,.1,down))}
}

interface Place {
  /** Metres along and up the wall, and to a pixel. */
  p:V2;pixel:F
  grains:Grains
  /** 0 to 1 for how old the coat is. */
  worn:F
}
/** What years do to the coat of a wall, for a camera in the street: `rendered` is 1 for plaster and less for what has a grain of its own.
 * Where somebody has mended it, it is smooth and has another shade, and its edge is as sharp as the trowel. */
export function lived({p,pixel,grains,worn,foot,head,n,rendered}:Place&{foot:F;head:F;n:V3;rendered:F}){
  const clear=(size:number)=>one.sub(smoothstep(size*.35,size*1.1,pixel)),q=turned(p).toVar()
  const cloud=grains(q.mul(.24).add(5)).toVar(),hand=grains(p.mul(vec2(1.9,3.1)).add(11)).toVar(),palm=grains(p.mul(11)).toVar(),thumb=grains(q.mul(27)).toVar(),nail=grains(p.mul(73)).toVar()
  const ragged=palm.y.sub(.5).mul(.075).add(thumb.y.sub(.5).mul(.03)).toVar(),line=pixel.mul(.6).add(.003).toVar()
  const inside=(gap:F)=>one.sub(smoothstep(line.negate(),line,gap)),seam=(gap:F)=>one.sub(smoothstep(line,line.mul(2).add(.006),abs(gap))).mul(float(.006).div(line.add(.006)))
  // As far as the mason reaches from his plank.
  const wide=vec2(3.7,2.3),place=p.div(wide).add(cloud.xy.mul(.05)).toVar(),own=(grains(floor(place).add(.5)) as TextureNode).level(float(0)).toVar()
  const off=abs(fract(place).sub(.5)).mul(wide).sub(own.yz.mul(vec2(1.05,.65)).add(vec2(.3,.2))).toVar(),area=max(off.x,off.y).add(ragged).toVar(),is=step(own.x,.05).toVar()
  // And where a pipe or a cable went into the wall: a narrow strip, a storey high.
  const run=vec2(p.x.div(6.3).add(.37),p.y.div(5.1)).toVar(),cut=(grains(floor(run).add(vec2(77.5,19.5))) as TextureNode).level(float(0)).toVar()
  const slot=abs(fract(run).sub(.5).add(vec2(cut.y.sub(.5).mul(.6),0))).mul(vec2(6.3,5.1)).sub(vec2(cut.z.mul(.11).add(.07),cut.w.mul(1.2).add(1.1))).toVar(),narrow=max(slot.x,slot.y).add(ragged.mul(.5)).toVar(),dug=step(cut.x,.06).toVar()
  const first=inside(area).mul(is).toVar(),second=inside(narrow).mul(dug).toVar(),mended=max(first,second).mul(rendered).toVar()
  const shade=mix(mix(1,own.w.mul(.2).add(.88),first),cut.w.mul(.18).add(.89),second),edge=max(seam(area).mul(is),seam(narrow).mul(dug)).mul(rendered)
  const smooth=one.sub(mended.mul(.6)).mul(rendered.mul(.75).add(.25)).toVar()
  const grain=palm.x.sub(.5).mul(.1).mul(clear(.09)).add(thumb.x.sub(.5).mul(.17).mul(clear(.037))).add(nail.x.sub(.5).mul(.26).mul(clear(.014))).mul(smooth)
  // An older coat shows where the paint has come off, most of all near the wet foot and below the gutter.
  const weak=exp(max(0,foot).mul(-.7)).mul(.13).add(exp(max(0,head).mul(-.8)).mul(.1)),bare=over(cloud.w.mul(.42).add(hand.z.mul(.3)).add(palm.z.mul(.2)).add(thumb.z.mul(.08)).add(weak),.77,softness(pixel,11)).mul(smoothstep(.55,.95,worn)).mul(.7).mul(mended.oneMinus()).mul(rendered).toVar()
  const soot=exp(max(0,foot).mul(-.24)).mul(cloud.z.mul(.55).add(.5)).toVar(),green=smoothstep(.1,.9,n.z.negate()).mul(max(one.sub(smoothstep(.1,.5,foot.add(hand.x.sub(.5).mul(.4)))),exp(max(0,head).mul(-4)))).mul(smoothstep(.35,.7,hand.w))
  return {
    paint:vec3(1).mul(mix(1,shade,mended)).mul(edge.mul(-.34).add(1)).mul(grain.add(1)).mul(mix(vec3(1),vec3(.76,.71,.655),bare.mul(.85)))
      .mul(mix(vec3(1),vec3(.62,.595,.56),soot.mul(worn.mul(.6).add(.1)).mul(exp(max(0,foot).mul(-.35))))).mul(mix(vec3(1),vec3(.6,.72,.45),green.mul(.75)))
      .mul(vec3(cloud.x.sub(.5).mul(.075).add(1)).add(vec3(.035,.005,-.035).mul(cloud.y.sub(.5)))).mul(hand.y.sub(.5).mul(.035).add(1)).toVar(),
    /** How much of its colour has gone. */
    faded:max(smoothstep(-.1,.8,n.z).mul(smoothstep(2,11,foot)).mul(cloud.w.mul(.5).add(.5)).mul(worn).mul(.32),mended.mul(.4)),
    // A mason levels a wall to a millimetre or two. A hand's width of it that leans by a tenth looks like a camouflage net in low sun.
    lean:palm.zw.sub(.5).mul(.022).add(thumb.zw.sub(.5).mul(.05).mul(clear(.037))).add(nail.zw.sub(.5).mul(.24).mul(clear(.014))).mul(smooth),
    rough:mended.mul(-.12)
  }
}
/** The wall beside a rain pipe, which stands `off` metres away: grey all the way down, with runs of water below the joints that leak. */
function leaks(grains:Grains,p:V2,off:F,foot:F,pixel:F){
  const joints=foot.div(3.1).toVar(),below=fract(joints).oneMinus().mul(3.1).toVar(),lot=(grains(vec2(floor(joints).mul(7).add(.5),floor(p.x.div(9)).mul(5).add(.5))) as TextureNode).level(float(0)).toVar()
  const wander=grains(p.mul(vec2(3.1,1.3))).x.sub(.5).toVar(),thin=grains(p.mul(vec2(21,.8)).add(41)).x.toVar(),from=abs(off.add(wander.mul(.22))).toVar()
  const wide=below.mul(.05).add(.1),run=one.sub(smoothstep(wide.mul(.3),wide,from)).mul(over(thin.add(wander.mul(.5)),.42,softness(pixel,21)))
  const leak=run.mul(exp(below.mul(lot.y.mul(-.9).sub(.25)))).mul(step(.5,lot.x)),grey=one.sub(smoothstep(.05,.62,from)).mul(thin.mul(.7).add(.3))
  return {soot:max(leak,grey.mul(.42)),rust:leak.mul(step(.72,lot.x)).mul(exp(below.mul(-1.6)))}
}
/** What lies on a wall when everything on it is in place: soot below every ledge and sill, and what wheels and boots throw up from the street.
 * `down` is how far the nearest ledge above is, and `gush` how much water comes off it. Most fronts have a pipe by their corners, `pipe` metres away. */
export function soiled(wall:V3,{p,pixel,grains,worn,foot,down,gush,pipe,share}:Place&{foot:F;down:F;gush:F;pipe:F;share:F}){
  const out=wall.toVar()
  If(share.greaterThan(0),()=>{
    If(down.lessThan(9),()=>{
      const {soot,rust}=drips(grains,p,down,pixel),lee=exp(down.mul(-9)).mul(.4)
      const heavy=gush.mul(worn.mul(.7).add(.45)).mul(share).toVar()
      out.mulAssign(mix(vec3(1),vec3(.3,.285,.265),max(soot.mul(.86),lee).mul(heavy).min(.8)))
      out.mulAssign(mix(vec3(1),vec3(.72,.43,.24),rust.mul(heavy).mul(.6)))
    })
    If(abs(pipe).lessThan(.75),()=>{
      const {soot,rust}=leaks(grains,p,pipe,foot,pixel),old=worn.mul(.6).add(.5).mul(share)
      out.mulAssign(mix(vec3(1),vec3(.34,.325,.3),soot.mul(.72).mul(old)))
      out.mulAssign(mix(vec3(1),vec3(.74,.45,.26),rust.mul(.6).mul(old)))
    })
    If(foot.lessThan(2.2),()=>{
      const fine=grains(p.mul(vec2(29,33))).toVar(),palm=grains(p.mul(vec2(5.3,6.1)).add(9)).toVar(),long=grains(vec2(p.x.mul(.61),p.x.mul(.13).add(3))).toVar()
      const high=long.x.mul(.95).add(.22).toVar(),rough=fine.x.sub(.5).mul(.55).add(palm.x.sub(.5).mul(.65))
      const splash=over(one.sub(max(0,foot).div(high)).add(rough.mul(.62)),.36,softness(pixel,29).mul(1.6)).toVar()
      const salt=over(one.sub(abs(foot.sub(high.mul(1.05))).div(.2)).add(rough),.62,softness(pixel,29)).mul(smoothstep(.45,.7,long.y))
      const damp=one.sub(smoothstep(.03,.2,foot.add(palm.y.sub(.5).mul(.16))))
      out.mulAssign(mix(vec3(1),vec3(1.24,1.21,1.17),salt.mul(share)))
      out.assign(mix(out,DIRT.mul(fine.y.mul(.7).add(.65)),splash.mul(.62).mul(share)))
      out.mulAssign(mix(vec3(1),vec3(.5,.49,.44),damp.mul(share)))
    })
  })
  return out
}
/** A crack that starts at the corner of an opening, `at` metres away along and up the wall, and climbs outwards. */
export function cornerCrack(grains:Grains,at:V2,lot:F,pixel:F){
  const long=fract(lot.mul(37)).mul(1.1).add(.3),bend=grains(vec2(at.y.mul(7.3),lot.mul(200))).x.sub(.5).mul(.13).add(grains(vec2(at.y.mul(31),lot.mul(90))).x.sub(.5).mul(.03))
  const off=abs(at.x.sub(at.y.mul(fract(lot.mul(91)).mul(.7).add(.35))).add(bend.mul(smoothstep(0,.1,at.y)))),wide=pixel.mul(.7).add(.0016)
  return one.sub(smoothstep(wide.mul(.5),wide.mul(1.2),off)).mul(float(.0026).div(wide).min(1)).mul(smoothstep(-.01,.01,at.y)).mul(one.sub(smoothstep(long.mul(.6),long,at.y)))
}
/** What a part of the trim has gathered: sheet metal and dust on what looks up, threads of soot on its face and black dirt under it.
 * `up` is how much a face looks up. */
export function gathered(grains:Grains,p:V2,pixel:F,up:F){
  const cloud=grains(p.mul(vec2(2.1,3.7)).add(29)).toVar(),run=threads(grains,p,pixel)
  const face=mix(vec3(1),vec3(.42,.4,.37),run.mul(smoothstep(.35,.75,cloud.z)).mul(.75)).mul(cloud.x.sub(.5).mul(.36).add(.94)).toVar()
  const under=smoothstep(.2,.8,up.negate()),over=smoothstep(.45,.8,up)
  return mix(mix(face,vec3(.36,.34,.31).mul(cloud.y.mul(.5).add(.75)),under),SHEET.mul(cloud.z.mul(.7).add(.75)).mul(select(cloud.w.greaterThan(.72),1.35,1)),over)
}
