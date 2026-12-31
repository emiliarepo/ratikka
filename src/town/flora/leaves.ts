import type {Node} from 'three/webgpu'
import {dot,fract,mix,sin,smoothstep,vec3} from 'three/tsl'
import {byKind} from './bark.js'
import {FULL,LATE} from './seasons.js'
import {smooth} from '../../core/route.js'
import type {FloraUniforms} from './shader.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** The colours of a kind while it turns: the first that comes after the green, the one of the outer leaves, and the last, which only comes where most of the
 * sun was. A lime stays yellow and a birch gold, a maple goes on to red, and an oak turns brown. */
const TURNS={first:[[.42,.33,.035],[.36,.335,.04],[.46,.34,.03],[.2,.18,.045],[.42,.27,.03],[.3,.3,.07]],
  outer:[[.52,.335,.03],[.46,.34,.035],[.55,.27,.022],[.27,.165,.045],[.46,.17,.03],[.42,.35,.07]],
  last:[[.44,.235,.03],[.36,.225,.04],[.43,.07,.022],[.19,.09,.035],[.36,.05,.028],[.36,.27,.06]]} as const
/** How far a kind is ahead of the others in October. */
const AHEAD=[.08,.02,.14,-.3,.12,-.2]
/** The share of its leaves that a kind still has then, beside the others. */
const KEEPS=[.95,.95,1,1.35,.8,1.2]
/** How much light the leaves of a kind let through: those of a birch are thin, and those of an oak are like leather. */
const SHEER=[1.12,1.1,1.05,.66,.84,.95]
const own=(table:readonly number[],kind:F)=>byKind(table.map(v=>[v,0,0] as const),kind).x
export const sheerOf=(kind:F)=>own(SHEER,kind)
/** From -1 to 1 by bough: neighbouring leaves have about the same. `at` is the place in the crown as shares of the height of the tree. */
export const boughOf=(at:V3,phase:F)=>sin(at.x.mul(13).add(phase.mul(7.3))).add(sin(at.z.mul(15).add(phase.mul(3.1)))).add(sin(at.y.mul(11).add(at.x.mul(6)).add(phase.mul(5.7)))).div(3)
/** The share of its leaves that a bough still has in autumn, beside that of the season. Some trees of a street are half bare while the next is full. */
export const keptOf=(kind:F,phase:F,bough:F)=>mix(.14,1.12,smoothstep(.02,.4,fract(phase.mul(3.17)))).mul(own(KEEPS,kind)).mul(bough.mul(.42).add(1))
/** What a tree has lost by October, from 0 to 1, by the rule of `keptOf`. The leaves below it are as many. */
export function lostBy(kind:number,x:number,z:number){
  const phase=(x*.43+z*.29)*3.17
  return Math.max(0,1-FULL.autumn[0]*(.14+.98*smooth((phase-Math.floor(phase)-.02)/.38))*(KEEPS[kind]??1))
}
/** A leaf that has just come down from a tree of a kind. The outer ones go first, so there are hardly any green ones. */
export const shedBy=(kind:number,lot:number)=>TURNS[lot<.25?'first':lot<.75?'outer':'last'][kind]??TURNS.outer[1]
/** The colour of one leaf in this season, from that of its tree. A crown turns from its outside and its top, one bough before the other. What is left inside
 * is green. `sky` is how much light it gets, `height` its share of the height of the tree, and `lot` its own number. */
export function seasonOf(u:FloraUniforms,tree:V3,kind:F,phase:F,sky:F,height:F,lot:F,bough:F){
  // Some trees are still green when others are done.
  const turned=sky.mul(.42).add(height.mul(.32)).add(lot.mul(.2)).add(fract(phase.mul(.73)).sub(.42).mul(.62)).add(bough.mul(.2)).add(own(AHEAD,kind)).toVar()
  const light=fract(phase.mul(9.1)).mul(.3).add(.85).mul(lot.mul(.24).add(.88))
  const colours=mix(mix(byKind(TURNS.first,kind),byKind(TURNS.outer,kind),smoothstep(.62,.88,turned)),byKind(TURNS.last,kind),smoothstep(.86,1.12,turned.add(fract(phase.mul(5.3)).sub(.5).mul(.3)))).mul(light)
  const autumn=mix(vec3(...LATE),colours,smoothstep(.42,.64,turned))
  // Each leaf turns on a day of its own, those outside and on top first.
  const late=turned.mul(-.75).add(1.1).clamp(0,1).mul(.72).toVar()
  return mix(tree,autumn,smoothstep(late,late.add(.28),u.autumn))
}
/** No two leaves have the same green: old ones are blue and dark, and young ones at the light are yellower. */
export const leafTone=(colour:V3,tone:F,sky:F)=>colour.mul(mix(vec3(.77,.81,.9),vec3(1.24,1.14,.86),tone.mul(.75).add(sky.mul(.25))))
/** In the light a real leaf is a dull green with some of the sky in it. Autumn keeps its colours. */
export function freshOf(u:FloraUniforms,own:V3){
  const plain=u.autumn.mul(-.8).add(1)
  return mix(own,vec3(dot(own,vec3(.3,.59,.11))),plain.mul(.14)).mul(plain.mul(.42).add(1))
}
/** How much of the light from `way` gets to a place in a crown. `from` and `mean` are what `shadeIn` found there. */
export const reaches=(from:V3,mean:F,way:V3)=>smoothstep(.12,.92,mean.add(dot(from,way)))
