import type {Node} from 'three/webgpu'
import {dot,fract,max,mix,smoothstep,step,vec3} from 'three/tsl'
import {byKind} from './bark.js'
import {GOLD,LATE} from './seasons.js'
import type {FloraUniforms} from './shader.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** The colour of one leaf in this season, from that of its tree. A crown turns from its outside and its top. What is left inside is green, and between
 * them it is yellow. `sky` is how much light it gets, `height` its share of the height of the tree, and `lot` its own number. */
export function seasonOf(u:FloraUniforms,own:V3,kind:F,phase:F,sky:F,height:F,lot:F){
  const turned=sky.mul(.5).add(height.mul(.35)).add(lot.mul(.3)).add(fract(phase.mul(.73)).sub(.4).mul(.5)).toVar()
  // While a year goes by a tree has the green of summer in its own colour, and gold is that of its kind.
  const tree=mix(own,byKind(GOLD,kind).mul(fract(phase.mul(9.1)).mul(.3).add(.85)),u.passing).toVar()
  const yellow=vec3(max(tree.x,.42),max(tree.x.mul(.64),.27),.022),red=mix(tree,mix(vec3(.5,.17,.02),vec3(.42,.055,.025),smoothstep(.3,.9,lot)),mix(.45,.9,step(1.5,kind).mul(step(kind,2.5))))
  // Red comes where most of the sun was, and not on every tree.
  const autumn=mix(mix(mix(vec3(...LATE),yellow,smoothstep(.46,.62,turned)),tree,smoothstep(.66,.82,turned)),red,smoothstep(.84,1.06,turned.add(fract(phase.mul(5.3)).sub(.5).mul(.3))))
  // Each leaf turns on a day of its own, those outside and on top first.
  const late=turned.mul(-.75).add(1.1).clamp(0,1).mul(.72).toVar()
  return mix(own,autumn,smoothstep(late,late.add(.28),u.autumn))
}
/** No two leaves have the same green: old ones are blue and dark, and young ones at the light are yellower. */
export const leafTone=(colour:V3,tone:F,sky:F)=>colour.mul(mix(vec3(.72,.82,.96),vec3(1.24,1.14,.86),tone.mul(.75).add(sky.mul(.25))))
/** In the light a real leaf is a dull green with some of the sky in it. Autumn keeps its colours. */
export function freshOf(u:FloraUniforms,own:V3){
  const plain=u.autumn.mul(-.8).add(1)
  return mix(own,vec3(dot(own,vec3(.3,.59,.11))),plain.mul(.14)).mul(plain.mul(.42).add(1))
}
/** How much of the light from `way` gets to a place in a crown. `from` and `mean` are what `shadeIn` found there. */
export const reaches=(from:V3,mean:F,way:V3)=>smoothstep(.12,.92,mean.add(dot(from,way)))
