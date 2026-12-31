import type {Node} from 'three/webgpu'
import {abs,cos,dot,float,fract,max,mix,sin,smoothstep,step,vec2,vec3} from 'three/tsl'
import {stones,type Soil} from './earth.js'

// What lies loose in a park close by: stone dust on its paths and squares, chips of bark below its bushes and compost in its flower
// beds. Each is made of its own pieces, as all three from one noise looked like one thing at three sizes.

type F=Node<'float'>
type V3=Node<'vec3'>
type Ground=Omit<Soil,'slid'>
const one=float(1)

/** Crushed stone rolled flat: an even skin of dust with fine grit in it. Loose stones gather at the `edge`, from 0 to 1. */
export function stoneDust(ground:Ground,base:V3,edge:F){
  const {p,footprint,grown}=ground,soil={...ground,slid:float(0)},fine=one.sub(smoothstep(.003,.012,footprint)).toVar(),lean=vec2(0).toVar()
  // From afar it is nearly one colour, a little darker where the damp stays.
  const damp=smoothstep(.3,.72,grown(p,.31).mul(.6).add(grown(p,1.1).mul(.4))).toVar()
  const colour=base.mul(mix(vec3(.87,.86,.85),vec3(1.05,1.04,1.02),damp)).toVar()
  colour.mulAssign(grown(p,230).sub(.5).mul(.34).add(grown(p,470,.37).sub(.5).mul(.36)).mul(fine).add(1))
  const loose=smoothstep(.5,.78,grown(p,2.3).mul(.6).add(grown(p,7.1).mul(.4))).mul(.5).add(edge).min(1).toVar()
  for(const [scale,few,many] of [[95,.3,.75],[46,.1,.5],[21,.012,.16]] as const){
    const row=stones(soil,scale,loose.mul(many-few).add(few))
    colour.mulAssign(row.shade.mul(-.36).add(1))
    colour.assign(mix(colour,mix(row.colour,base.mul(1.1),.45),row.body.mul(.85)))
    lean.assign(mix(lean,row.lean.mul(.7),row.body))
  }
  return {colour,lean}
}

/** Chips of pine bark as long as a thumb, lying across each other over the dark between them. */
export function barkChips({p,footprint,grown,lot,sun}:Ground){
  const colour=vec3(.034,.021,.014).toVar(),lean=vec2(0).toVar()
  for(const [scale,shift] of [[13,3],[17,41],[15,87],[23,129],[19,171]] as const){
    const cell=p.mul(scale).add(shift*.37).toVar(),own=lot(cell.add(shift)).toVar(),turn=own.x.mul(6.283).add(own.w.mul(3)).toVar(),way=vec2(cos(turn),sin(turn)).toVar()
    const at=fract(cell).sub(.5).add(own.yz.sub(.5).mul(.22)).toVar(),soft=footprint.mul(scale*.7).max(.014).toVar()
    const inside=(shift:Node<'vec2'>)=>{
      const q=at.add(shift),along=abs(dot(q,way)).sub(own.y.mul(.14).add(.24)),aside=abs(dot(q,vec2(way.y.negate(),way.x))).sub(own.z.mul(.09).add(.075)).add(along.mul(.12))
      return smoothstep(soft,soft.negate(),max(along,aside))
    }
    const body=inside(vec2(0)).toVar(),aside=dot(at,vec2(way.y.negate(),way.x)).toVar()
    const tone=mix(mix(vec3(.125,.066,.036),vec3(.23,.128,.072),own.z),vec3(.2,.165,.13),step(.8,own.w)).mul(sin(aside.mul(95).add(own.y.mul(9))).mul(.13).mul(one.sub(smoothstep(.05,.16,soft))).add(1)).mul(dot(at,sun).mul(.9).add(1))
    colour.mulAssign(inside(sun.mul(.07)).mul(one.sub(body)).mul(-.45).add(1))
    colour.assign(mix(colour,tone,body))
    lean.assign(mix(lean,own.xy.sub(.5).mul(.7),body))
  }
  // Too small to tell apart, they are their mean.
  const afar=smoothstep(.012,.035,footprint)
  return {colour:mix(colour,vec3(.108,.063,.037).mul(grown(p,3.1).mul(.5).add(.75)),afar),lean:lean.mul(one.sub(afar))}
}

/** Compost between the plants of a bed: dark crumbs, and here and there a paler one that has dried. */
export function compost(ground:Ground){
  const {p,footprint,grown}=ground,soil={...ground,slid:float(0)},fine=one.sub(smoothstep(.003,.014,footprint)).toVar(),lean=vec2(0).toVar()
  const colour=vec3(.052,.036,.025).mul(grown(p,3.7).mul(.5).add(.75)).mul(grown(p,190).sub(.5).mul(1.1).mul(fine).add(1)).toVar()
  for(const [scale,share] of [[44,.7],[19,.45]] as const){
    const row=stones(soil,scale,share)
    colour.mulAssign(row.shade.mul(-.5).add(1))
    colour.assign(mix(colour,row.colour.mul(vec3(.36,.29,.23)),row.body.mul(.8)))
    lean.assign(mix(lean,row.lean,row.body))
  }
  return {colour,lean}
}

/** What a bed shows from so far away that nothing stands on it: the colours of its drifts among green. */
export function bedAfar(p:Node<'vec2'>,grown:Ground['grown'],blooms:F){
  const pick=grown(p,.47).toVar(),drift=mix(mix(vec3(.3,.09,.15),vec3(.1,.08,.26),smoothstep(.4,.44,pick)),mix(vec3(.4,.2,.025),vec3(.36,.3,.29),smoothstep(.6,.64,pick)),smoothstep(.5,.54,pick))
  return mix(vec3(.052,.09,.028),drift,blooms.mul(.42)).mul(grown(p,2.9).mul(.6).add(.7))
}
