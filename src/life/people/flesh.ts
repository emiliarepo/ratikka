import type {Node,NodeBuilder} from 'three/webgpu'
import {cameraViewMatrix,cameraWorldMatrix,cos,cross,dFdx,dFdy,diffuseColor,dot,exp,float,max,mix,normalView,normalize,positionView,positionViewDirection,select,sin,smoothstep,sqrt,varyingProperty,vec3,vec4} from 'three/tsl'
import {ShapedSheen,type Shape} from '../../render/gpu/lit.js'

/** Metres across the strands of hair, and the share of the hair that is missing or how thin the skin is. */
export const strands=varyingProperty('vec2','personStrands')
/** Where a point is from the middle of the trunk, in halves of its size, and which way the body turns. */
export const trunk=varyingProperty('vec4','personTrunk')
/** Half the trunk of a person and of a dog, in metres: across, up and along. */
export const halfTrunk=(fur:Node<'float'>)=>mix(vec3(.17,.3,.11),vec3(.09,.13,.3),fur)
/** The parts of a person that take light in their own way, from 0 to 1: skin, hair, how light this strand is, and the coat of an animal. */
export interface Flesh {skin:Node<'float'>;hair:Node<'float'>;strand:Node<'float'>;fur:Node<'float'>}

/** The share of a lamp that gets past the trunk to a limb in front of it. No map of shadows holds the lamps, and without this
 * a shop window behind somebody draws a bright line along every joint. */
function past(to:Node<'vec3'>,fur:Node<'float'>){
  const l=cameraWorldMatrix.mul(vec4(to,0)).xyz.toVar(),c=cos(trunk.w),s=sin(trunk.w)
  const way=normalize(vec3(c.mul(l.x).sub(s.mul(l.z)),l.y,s.mul(l.x).add(c.mul(l.z))).div(halfTrunk(fur))).toVar(),along=dot(trunk.xyz,way).toVar()
  return smoothstep(0,.4,along.negate()).mul(smoothstep(1.2,.5,dot(trunk.xyz,trunk.xyz).sub(along.mul(along)))).oneMinus()
}

type Direct=Parameters<ShapedSheen['direct']>[0]&{lightNode:object;lightDirection:Node<'vec3'>;lightColor:Node<'vec3'>;reflectedLight:Record<'directDiffuse'|'directSpecular',Node<'vec3'>>}

/** Light goes a little way into skin and comes out red beside the edge of the shade, and through thin ears.
 * On hair it runs in a band across the strands. One look at each lamp does it all. */
export class FleshLight extends ShapedSheen {
  constructor(private readonly of:Flesh,shape?:Shape){super(shape)}
  override direct(input:Direct,builder:NodeBuilder){
    const {lightDirection:to,lightNode,reflectedLight}=input,{skin,hair,strand,fur}=this.of
    // The sun has its map of shadows. Lamps are wide, so that from behind most of their light goes by.
    const behind=max(dot(to,positionViewDirection).negate(),0)
    const lightColor=(lightNode as {light?:{isDirectionalLight?:boolean}}).light?.isDirectionalLight?input.lightColor:
      input.lightColor.mul(past(to,fur)).mul(behind.mul(behind).mul(-.6).add(1)).toVar()
    super.direct({...input,lightColor},builder)
    const facing=dot(normalView,to).toVar(),lit=max(facing,0)
    // It stops where the body begins to shade itself, because the map of shadows would cut it off there with a hard edge.
    const soft=vec3(1.15,.36,.16).mul(skin).add(hair.mul(.7)).mul(exp(lit.mul(-4.5))).mul(lit)
    const through=max(facing.negate(),0).mul(strands.y).mul(skin).mul(vec3(.55,.13,.06))
    reflectedLight.directDiffuse.addAssign(soft.add(through).mul(lightColor).mul(diffuseColor.rgb).mul(1/Math.PI))
    // The way of the strands is where their number stays the same.
    const n=normalView,x=dFdx(positionView),y=dFdy(positionView),slope=cross(y,n).mul(dFdx(strands.x)).add(cross(n,x).mul(dFdy(strands.x)))
    // Root first: where the hair of both sides meets, their numbers run against each other.
    const line=normalize(cross(n,slope).add(vec3(0,1e-9,0))).toVar(),up=cameraViewMatrix.mul(vec4(0,1,0,0)).xyz
    const way=select(dot(line,up).greaterThan(0),line.negate(),line).toVar(),half=normalize(to.add(positionViewDirection))
    const band=(shift:Node<'float'>,power:number)=>{
      const along=dot(normalize(way.add(n.mul(shift))),half)
      return sqrt(max(along.mul(along).oneMinus(),0)).pow(power)
    }
    const near=band(strand.mul(.22).sub(.16),110).mul(.075),deep=diffuseColor.rgb.mul(band(strand.mul(.3).add(.06),26)).mul(.32)
    reflectedLight.directSpecular.addAssign(deep.add(near).mul(lightColor).mul(hair).mul(max(facing.add(.25),0)).mul(strand.mul(.9).add(.4)).mul(float(1/Math.PI)))
  }
}
