import type {Node} from 'three/webgpu'
import {abs,cos,cross,dFdx,dFdy,dot,exp,float,fract,fwidth,length,max,mix,mx_noise_float,normalViewGeometry,normalize,positionView,positionViewDirection,select,sign,sin,smoothstep,step,varyingProperty,vec2,vec3} from 'three/tsl'
import {initialLevel} from '../../render/levels.js'
import {strands,type Flesh} from './flesh.js'
import {stuffs,type Stuff} from './body/clay.js'

/** Phones and the lower steps keep one plain surface for all of a person. Ask when the material is made. */
export const fine=()=>!initialLevel.compact

/** Where a point is on the body at rest, and how sharply it is bent there. Folds keep their place as the body moves. */
export const rest=varyingProperty('vec4','personRest')
/** The number of the stuff, and a number for the person, so that no two coats fold alike. */
export const kind=varyingProperty('vec2','personKind')

/** Tilt the surface by how a height in metres changes across the strands of hair. This slope is exact.
 * That of `bumps` is the same in each four pixels, so it is only for what is wide or faint. */
function sloped(combed:Node<'float'>,bumps:Node<'float'>){
  const n=normalViewGeometry,x=dFdx(positionView),y=dFdy(positionView),a=cross(y,n).toVar(),b=cross(n,x),area=dot(x,a).toVar()
  const slope=a.mul(dFdx(strands.x).mul(combed).add(dFdx(bumps))).add(b.mul(dFdy(strands.x).mul(combed).add(dFdy(bumps)))).mul(sign(area)).div(max(abs(area),1e-8))
  return normalize(n.sub(slope)) as Node<'vec3'>
}

/** Cloth hangs in folds that deepen where a joint bends it, hair is cut into strands, and skin, leather and nylon each shine in their own way. */
export function surface(){
  const {xyz:at,w:bend}=rest,stuff=kind.x.toVar()
  const is=(name:Stuff)=>abs(stuff.sub(stuffs[name])).lessThan(.5)
  const share=(name:Stuff)=>select(is(name),float(1),float(0))
  const cloth=share('cloth').toVar(),worn=max(cloth,share('shell')).toVar(),curls=share('curls').toVar(),hair=max(share('hair'),curls).toVar(),skin=share('skin').toVar()
  const haired=hair.greaterThan(.5)
  // Metres in one pixel, and across the strands on hair. Every pattern goes before it is too fine to draw.
  const grain=select(haired,fwidth(strands.x),length(fwidth(at))).toVar(),seen=(size:number)=>smoothstep(size*.22,size*.55,grain).oneMinus()
  const p=at.add(vec3(kind.y.mul(3.7),0,kind.y.mul(1.9))).toVar()
  // Strands keep their number all the way down. Curls swing from side to side.
  const swing=sin(at.y.mul(420).add(strands.x.mul(160)).add(sin(at.y.mul(73)).mul(2))).mul(curls).mul(.003)
  const number=strands.x.add(swing).toVar()
  const lock=(size:number,down:number)=>vec3(number.div(size).add(sin(at.y.mul(23)).mul(.4)),at.y.mul(down),kind.y)
  const broad=mx_noise_float(select(haired,lock(.0075,9),p.mul(mix(vec3(45),vec3(19,4.5,19),worn)))).toVar()
  const small=mx_noise_float(select(haired,lock(.0019,14),p.mul(mix(vec3(820),vec3(8,25,8),worn)))).toVar()
  const loose=mx_noise_float(p.mul(vec3(5,3.4,5))).mul(.55).add(.6)
  // Round crests. A crease with a sharp edge would look like a facet.
  const ridge=(n:Node<'float'>)=>exp(n.mul(n).mul(-11))
  const fold=ridge(broad).mul(loose).mul(.62).add(ridge(small).mul(smoothstep(.003,.05,bend)).mul(.8)).mul(worn).mul(seen(.05)).toVar()
  const stitch=vec2(at.x.add(at.z.mul(.7)),at.y.sub(at.z.mul(.7))).mul(850)
  const weave=sin(stitch.x).mul(sin(stitch.y)).mul(cloth).mul(seen(.0042)).toVar()
  // Wool and jersey are never one colour, and many cloths have a rib or a twill that shows across a tram.
  const fleck=mx_noise_float(select(haired,lock(.0007,20),p.mul(mix(vec3(640),vec3(150,95,150),worn)))).toVar()
  const rib=sin(dot(at,vec3(1,step(.5,fract(kind.y.mul(7.3))),.7)).mul(500)).mul(cloth).mul(seen(.0125)).mul(fract(kind.y.mul(3.1)).mul(.8).add(.2)).toVar()
  const edge=dot(normalViewGeometry,positionViewDirection).clamp(0,1).oneMinus()
  // Locks, strands and single hairs. Where some are missing, the finest show first.
  const far=broad.mul(seen(.02)).toVar(),mid=small.mul(seen(.0055)).toVar(),thin=fleck.mul(seen(.0022)).toVar()
  const strand=far.mul(.5).add(mid.mul(.33)).add(thin.mul(.17)).mul(1.1).mul(hair).toVar()
  const cover=far.mul(.22).add(mid.mul(.45)).add(thin.mul(.33)).add(.53).sub(strands.y).mul(6).clamp(0,1)
  // Pores, the shadow of a shave, and blood that is nowhere spread evenly.
  const pores=small.mul(skin).mul(seen(.0028)).toVar(),shaved=fleck.mul(seen(.0035)).mul(.9).add(.45).clamp(0,1).mul(strands.x).mul(skin)
  const tone=fold.mul(.42).add(worn.mul(seen(.05)).mul(-.17)).add(fleck.mul(worn).mul(seen(.011)).mul(cloth.mul(.09).add(.04))).add(rib.mul(.06)).add(strand.mul(1.25)).add(weave.mul(.07)).add(pores.mul(.05)).sub(shaved.mul(4))
    .add(edge.pow(3).mul(cloth).mul(.3)).add(1)
  const blush=vec3(.05,-.045,-.05).mul(broad).mul(skin).mul(seen(.06))
  const combed=cos(strands.x.mul(840).add(broad.mul(9))).mul(.4).mul(seen(.0075)).add(cos(strands.x.mul(2300).add(small.mul(7))).mul(.2).mul(seen(.0026))).mul(hair)
  return {
    tint:blush.add(tone),
    normalNode:sloped(combed,fold.mul(.0058).add(weave.mul(.00012)).add(rib.mul(.00022)).add(pores.mul(.00007))),
    roughnessNode:cloth.mul(.92).add(worn.sub(cloth).mul(.56)).add(hair).add(skin.mul(.52).add(pores.mul(.12))).add(share('hard').mul(.42)).add(share('wet').mul(.1)).add(weave.mul(.06)),
    /** The share of a pixel that hair fills. Everything else is whole. */
    cover:select(haired,cover,float(1)),
    flesh:{skin,hair,strand:strand.add(.5).clamp(0,1).toVar()} satisfies Flesh,
  }
}
