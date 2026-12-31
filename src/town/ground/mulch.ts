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
  // Grey with a little of the warmth of the map. Damp lies in broad patches, and feet and rakes leave the dust uneven.
  const damp=smoothstep(.3,.7,grown(p,.31).mul(.6).add(grown(p,1.1).mul(.4))).toVar(),medium=one.sub(smoothstep(.012,.05,footprint)).toVar()
  const dust=mix(base,vec3(dot(base,vec3(.3,.59,.11))),.5).mul(.62).toVar()
  const colour=dust.mul(mix(vec3(.74,.72,.7),vec3(1.1,1.09,1.07),damp)).mul(grown(p,4.7).sub(.5).mul(.34).add(1)).toVar()
  colour.mulAssign(grown(p,21).sub(.5).mul(.26).add(grown(p,57,.21).sub(.5).mul(.42)).mul(medium).add(1))
  colour.mulAssign(grown(p,230).sub(.5).mul(.6).add(grown(p,470,.37).sub(.5).mul(.6)).mul(fine).add(1))
  const loose=smoothstep(.42,.74,grown(p,2.3).mul(.6).add(grown(p,7.1).mul(.4))).mul(.6).add(edge).min(1).toVar()
  colour.mulAssign(loose.mul(-.16).add(1))
  for(const [scale,few,many] of [[95,.4,.85],[46,.16,.65],[21,.03,.3],[11,.006,.07]] as const){
    const row=stones(soil,scale,loose.mul(many-few).add(few))
    colour.mulAssign(row.shade.mul(-.5).add(1))
    colour.assign(mix(colour,mix(row.colour,dust.mul(1.15),.3),row.body.mul(.92)))
    lean.assign(mix(lean,row.lean.mul(.8),row.body))
  }
  return {colour,lean}
}

/** What use leaves on an open square of sand or soil, each from 0 to 1. People cross it on the same ways, which are firm and dark there. A
 * van has been here. Weeds come up at the rim, where the `edge` is 1, and here and there in the middle. */
export function useOf({p,grown,footprint}:Pick<Ground,'p'|'grown'|'footprint'>,edge:F){
  const ragged=grown(p,1.3).sub(.5).mul(.05).add(grown(p,7).sub(.5).mul(.03)).toVar()
  const walked=(scale:number,shift:number)=>smoothstep(.05,.012,abs(grown(p,scale,shift).sub(.5).add(ragged)))
  const firm=max(walked(.047,.13),walked(.081,.57).mul(.7)).toVar()
  const across=dot(p,vec2(.91,.41)).add(grown(p,.05,.31).sub(.5).mul(15)).toVar(),lane=fract(across.div(37)).mul(37).sub(18.5)
  const wheels=smoothstep(.2,.07,abs(abs(lane).sub(.79)).add(ragged)).mul(smoothstep(.42,.6,grown(p,.13,.71)))
  const clump=grown(p,2.7).mul(.5).add(grown(p,11).mul(.3)).add(grown(p,37).mul(.2).mul(one.sub(smoothstep(.02,.06,footprint)))).toVar()
  const weeds=smoothstep(.63,.74,clump.add(edge.mul(.2)).add(grown(p,.21,.43).sub(.5).mul(.16)).sub(firm.mul(.3)).sub(wheels.mul(.3)))
  return {firm,wheels,weeds}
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
  // Clods as large as a fist are still seen from across the path, where the crumbs are not.
  const clods=grown(p,8.3).sub(.5).mul(.9).add(grown(p,27,.4).sub(.5).mul(1.1)).mul(one.sub(smoothstep(.02,.07,footprint))).toVar()
  const colour=vec3(.044,.031,.022).mul(grown(p,3.7).mul(.6).add(.7)).mul(clods.add(1).max(.35)).mul(grown(p,190).sub(.5).mul(1.1).mul(fine).add(1)).toVar()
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
