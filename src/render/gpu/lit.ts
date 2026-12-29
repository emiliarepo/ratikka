import {MeshLambertNodeMaterial,MeshPhongNodeMaterial,MeshStandardNodeMaterial,PhongLightingModel,PhysicalLightingModel,type Node,type NodeBuilder,type VarNode} from 'three/webgpu'
import {float,vec3} from 'three/tsl'
import {number as uniformNumber} from './nodes.js'

/** The light that has reached a surface, split as Three splits it. Assign to the parts. */
export type Light=Readonly<Record<'directDiffuse'|'directSpecular'|'indirectDiffuse'|'indirectSpecular',Node<'vec3'>>>
export type Shape=(light:Light)=>void
/** Share of the open sky at the eye. All finishes use the same roof, platform and tunnel transition.
 * A room in a moving vehicle also has its own roof, even in a picture taken from the street. */
export const openSky=uniformNumber(1)
export function shelter(light:Light,roof:Node<'float'>=float(1)){
  light.indirectSpecular.mulAssign(roof.oneMinus())
  light.directSpecular.mulAssign(roof.mul(-.94).add(1))
}

export const lightOf=(builder:NodeBuilder)=>(builder.context as {reflectedLight:Light}).reflectedLight

/** Change the sum of all light, as code before `<opaque_fragment>` changed `outgoingLight`. */
export const seen=(change:(sum:VarNode<'vec3',Node<'vec3'>>,light:Light)=>void):Shape=>light=>{
  const {directDiffuse,directSpecular,indirectDiffuse,indirectSpecular}=light
  const sum=directDiffuse.add(directSpecular).add(indirectDiffuse).add(indirectSpecular).toVar()
  change(sum,light)
  directDiffuse.assign(sum)
  for(const part of [directSpecular,indirectDiffuse,indirectSpecular])part.assign(vec3(0))
}

/** Three's light with a last word once all lamps and shadows are in. It takes the
 * place of a hook after `<lights_fragment_end>`. Add a gleam to `directSpecular`,
 * where the old shaders used `totalEmissiveRadiance`. */
class ShapedLight extends PhongLightingModel {
  constructor(specular:boolean,private readonly shape?:Shape){super(specular)}
  override start(builder:NodeBuilder){
    super.start(builder)
    this.shape?.(lightOf(builder))
  }
}
export class ShapedSheen extends PhysicalLightingModel {
  constructor(private readonly shape?:Shape){super()}
  override start(builder:NodeBuilder){
    super.start(builder)
    this.shape?.(lightOf(builder))
  }
}

// Three knows two materials apart by their nodes. It cannot see a shape.
const numbers=new WeakMap<Shape,number>()
let last=0
function number(shape?:Shape){
  if(!shape)return ''
  const known=numbers.get(shape)??++last
  numbers.set(shape,known)
  return '-'+known
}

/** Lambert. Its nodes and its shape are shared by all materials of a kind. */
export class LitMaterial extends MeshLambertNodeMaterial {
  constructor(private readonly _shape?:Shape){super()}
  override setupLightingModel():PhongLightingModel{return new ShapedLight(false,this._shape)}
  override customProgramCacheKey(){return super.customProgramCacheKey()+number(this._shape)}
}
/** How much light of the sky comes in through the ends of a covered stretch. */
const COVERED=.12
class CoveredLight extends ShapedLight {
  constructor(){super(false,({indirectDiffuse})=>{indirectDiffuse.mulAssign(COVERED)})}
  /** Only the sun arrives here. The lamps have their own way in. */
  override direct(){}
}
/** Lambert for the inside of a covered stretch of track. It lies too shallow to count as underground, and no map of
 * shadows or of the sky holds its roof. So it keeps the day out itself. */
export class CoveredMaterial extends MeshLambertNodeMaterial {
  override setupLightingModel(){return new CoveredLight()}
  override customProgramCacheKey(){return super.customProgramCacheKey()+'-covered'}
}
/** Phong, for what gleams in lamp light. */
export class GlossMaterial extends MeshPhongNodeMaterial {
  constructor(private readonly _shape?:Shape){super()}
  override setupLightingModel(){return new ShapedLight(true,this._shape)}
  override customProgramCacheKey(){return super.customProgramCacheKey()+number(this._shape)}
}
/** Three's standard material, for metal and roughness. */
export class SheenMaterial extends MeshStandardNodeMaterial {
  constructor(private readonly _shape?:Shape){super()}
  override setupLightingModel(){return new ShapedSheen(this._shape)}
  override customProgramCacheKey(){return super.customProgramCacheKey()+number(this._shape)}
}
