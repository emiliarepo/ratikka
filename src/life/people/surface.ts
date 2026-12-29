import type {Node} from 'three/webgpu'
import {abs,dot,exp,float,fract,fwidth,length,max,mix,mx_noise_float,normalViewGeometry,normalize,positionViewDirection,select,sin,smoothstep,step,varyingProperty,vec2,vec3} from 'three/tsl'
import {initialLevel} from '../../render/levels.js'
import {raised} from '../../render/dress.js'
import {stuffs,type Stuff} from './body/clay.js'

/** Phones and the lower steps keep one plain surface for all of a person. Ask when the material is made. */
export const fine=()=>!initialLevel.compact

/** Where a point is on the body at rest, and how sharply it is bent there. Folds keep their place as the body moves. */
export const rest=varyingProperty('vec4','personRest')
/** The number of the stuff, and a number for the person, so that no two coats fold alike. */
export const kind=varyingProperty('vec2','personKind')

/** Cloth hangs in folds that deepen where a joint bends it, hair falls in strands, and skin, leather and nylon each shine in their own way. */
export function surface(){
  const {xyz:at,w:bend}=rest,stuff=kind.x.toVar()
  const is=(name:Stuff)=>abs(stuff.sub(stuffs[name])).lessThan(.5)
  const share=(name:Stuff)=>select(is(name),float(1),float(0))
  const cloth=share('cloth').toVar(),worn=max(cloth,share('shell')).toVar(),hair=share('hair').toVar(),skin=share('skin').toVar(),crop=share('stubble').toVar()
  // Metres in one pixel. Every pattern goes before it is too fine to draw.
  const grain=length(fwidth(at)).toVar(),seen=(size:number)=>smoothstep(size*.22,size*.55,grain).oneMinus()
  const p=at.add(vec3(kind.y.mul(3.7),0,kind.y.mul(1.9))).toVar(),round=normalize(at.xz.add(vec2(0,.036))).toVar()
  const strands=(n:number,down:number)=>vec3(round.x.mul(n),at.y.mul(down),round.y.mul(n))
  const broad=mx_noise_float(select(is('hair'),strands(30,7),p.mul(mix(vec3(45),vec3(19,4.5,19),worn)))).toVar()
  const small=mx_noise_float(select(is('hair'),strands(85,15),p.mul(vec3(8,25,8)))).toVar()
  const loose=mx_noise_float(p.mul(vec3(5,3.4,5))).mul(.55).add(.6)
  // Round crests. A crease with a sharp edge would look like a facet.
  const ridge=(n:Node<'float'>)=>exp(n.mul(n).mul(-11))
  const fold=ridge(broad).mul(loose).mul(.62).add(ridge(small).mul(smoothstep(.003,.05,bend)).mul(.8)).mul(worn).mul(seen(.05)).toVar()
  const strand=broad.add(small.mul(.5)).mul(hair).mul(seen(.012)).toVar()
  const stitch=vec2(at.x.add(at.z.mul(.7)),at.y.sub(at.z.mul(.7))).mul(850)
  const weave=sin(stitch.x).mul(sin(stitch.y)).mul(cloth).mul(seen(.0042)).toVar()
  // Wool and jersey are never one colour, and many cloths have a rib or a twill that shows across a tram.
  // Cropped hair stands on end, so it shows as dots and not as strands.
  const fleck=mx_noise_float(p.mul(mix(vec3(150,95,150),vec3(560,420,560),crop))).mul(mix(worn.mul(seen(.011)),seen(.0045),crop)).toVar()
  const rib=sin(dot(at,vec3(1,step(.5,fract(kind.y.mul(7.3))),.7)).mul(500)).mul(cloth).mul(seen(.0125)).mul(fract(kind.y.mul(3.1)).mul(.8).add(.2)).toVar()
  const edge=dot(normalViewGeometry,positionViewDirection).clamp(0,1).oneMinus()
  const tone=fold.mul(.42).add(worn.mul(seen(.05)).mul(-.17)).add(fleck.mul(cloth.mul(.09).add(crop.mul(.5)).add(.04))).add(rib.mul(.06)).add(strand.mul(.42)).add(weave.mul(.07)).add(edge.pow(3).mul(max(cloth,crop)).mul(.3)).add(1)
  const blush=vec3(.11,.03,.02).mul(broad).mul(skin).mul(seen(.02))
  return {
    tint:blush.add(tone),
    normalNode:raised(fold.mul(.0058).add(strand.mul(.0009)).add(weave.mul(.00012)).add(rib.mul(.00022)).add(fleck.mul(crop).mul(.0007))),
    roughnessNode:cloth.mul(.92).add(worn.sub(cloth).mul(.56)).add(hair.mul(.5)).add(skin.mul(.58)).add(crop.mul(.78)).add(share('hard').mul(.42)).add(weave.mul(.06)),
  }
}
