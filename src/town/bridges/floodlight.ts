import type {MeshStandardMaterial} from 'three'
import type {Node} from 'three/webgpu'
import {abs,dot,float,floor,fract,fwidth,hash,materialEmissive,max,mix,mx_noise_float,normalWorld,positionWorld,smoothstep,vec2,vec3} from 'three/tsl'
import {dress,painted} from '../../render/dress.js'
import {rime} from '../../render/frost.js'
import {seaworn} from '../../render/waterline.js'
import {initialLevel} from '../../render/levels.js'
import type {Point} from '../../core/route.js'

type F=Node<'float'>
/** A dark line of this width at every whole number of `q`, which fades out before it is thinner than a pixel. */
const line=(q:F,width:F|number)=>{
  const pixel=fwidth(q).toVar(),off=fract(q.add(.5)).sub(.5)
  return smoothstep(max(pixel,width),0,abs(off)).mul(smoothstep(.45,.1,pixel))
}

/** Concrete cast in lifts, lit at night by floodlights that stand before both ends and shine up. `deck` is the height of the street and `along`
 * the way it runs. One even glow made the tower a blank sheet of paper beside a tram. */
export function floodlit(material:MeshStandardMaterial,deck:number,along:Point){
  const p=positionWorld,n=normalWorld,way=vec2(along[0],along[2]),above=p.y.sub(deck)
  // The lamps on the foundation light the legs, those beside the street the rest. A lamp lights little at its own height.
  const beam=(h:F)=>smoothstep(-.5,11,h).mul(float(.95).div(h.div(38).pow2().add(1)).add(.16))
  // What they spill dies away towards the water below them.
  const height=max(beam(above),beam(above.add(15)).add(initialLevel.compact?0:smoothstep(-26,-10,above).mul(.2)).mul(smoothstep(4,-3,above)).mul(.8)).toVar()
  // The ends face the lamps. The sides catch them at a low angle, and the slanted corners lie between.
  const facing=abs(dot(n.xz,way)),light=mix(.26,1,facing.mul(facing)).mul(n.y.mul(-.5).add(1)).mul(height)
  if(initialLevel.compact)return dress(material,{emissiveNode:painted.mul(materialEmissive as unknown as Node<'vec3'>).mul(light)})
  const across=dot(p.xz,mix(way,vec2(way.y.negate(),way.x),smoothstep(.6,.8,facing))).toVar()
  // Boards 14 cm wide run up the tower, in panels of 1.2 by 3.9 m that all took the concrete a little differently.
  const panel=vec2(across.div(1.2),above.div(3.9)).toVar(),board=across.div(.14).toVar(),near=smoothstep(.5,.15,fwidth(board))
  const cloud=mx_noise_float(vec3(across.mul(.35),p.y.mul(.22),facing.mul(3))).mul(.11).add(mx_noise_float(vec3(across.mul(2.6),p.y.mul(.5),7)).mul(.07))
  // Rain runs down from every joint.
  const run=mx_noise_float(vec3(across.mul(5.5),p.y.mul(.09),2)).max(0).mul(fract(panel.y)).mul(.3)
  const tone=hash(floor(panel.x).add(floor(panel.y).mul(37)).add(500)).sub(.5).mul(.1).add(hash(floor(board).add(4000)).sub(.5).mul(.09).mul(near))
    .add(cloud).sub(run).add(1).mul(line(panel.x,.012).mul(.3).oneMinus()).mul(line(board,.08).mul(near).mul(.12).oneMinus()).toVar()
  // In deep frost the sea freezes on to the foot, and what splashes and smokes higher up turns into rime.
  const up=p.y.sub(mx_noise_float(vec3(across.mul(.8),p.y.mul(.3),4)).mul(.7).add(mx_noise_float(vec3(across.mul(4),p.y.mul(2.5),9)).mul(.22))).toVar()
  const ice=smoothstep(1.7,1.35,up).max(smoothstep(6.5,1,up).mul(.55)).mul(rime)
  const stone=mix(seaworn(painted.mul(tone)),vec3(.72,.79,.86),ice).toVar()
  // Light from below draws the edge of every board and lift.
  const relief=tone.sub(1).mul(1.3).add(1).max(0)
  return dress(material,{colorNode:stone,emissiveNode:stone.mul(relief).mul(materialEmissive as unknown as Node<'vec3'>).mul(light)})
}
