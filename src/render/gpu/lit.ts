import {AnalyticLightNode,MeshLambertNodeMaterial,MeshPhongNodeMaterial,MeshPhysicalNodeMaterial,MeshStandardNodeMaterial,PhongLightingModel,PhysicalLightingModel,type LightingModel,type Node,type NodeBuilder,type VarNode} from 'three/webgpu'
import {acos,clamp,diffuseColor,dot,float,length,max,mix,normalView,normalWorldGeometry,sin,smoothstep,vec3} from 'three/tsl'
import {number as uniformNumber} from './nodes.js'
import {initialLevel} from '../levels.js'

/** The light that has reached a surface, split as Three splits it. Assign to the parts. */
export type Light=Readonly<Record<'directDiffuse'|'directSpecular'|'indirectDiffuse'|'indirectSpecular',Node<'vec3'>>>
export type Shape=(light:Light)=>void
/** Share of the open sky at the eye. All finishes use the same roof, platform and tunnel transition.
 * A room in a moving vehicle also has its own roof, even in a picture taken from the street. */
export const openSky=uniformNumber(1)
/** How much of the open sky paint, panes and wet ground mirror. Below a bridge that is nothing on Ultra, though half of the daylight
 * still comes in from the sides, and `openSky` lights the rooms of a tram with that.
 * Below Ultra the two are always equal, and one number more in every shader is not free on a phone. */
export const mirroredSky=initialLevel.passes===3?uniformNumber(1):openSky
/** What is left of the sun and moon that fall straight on a vehicle and everybody in it. In a tunnel they still shine on the street that
 * shows in its mouth, and no map of shadows holds the ground above. */
export const straight=uniformNumber(1)
const inTunnels=new WeakSet<Shape>()
/** Mark the finish of something that goes into tunnels. Down there it keeps its lamps and loses the sun. */
export function tunnelled(shape:Shape){
  inTunnels.add(shape)
  return shape
}
/** A finish made from another one goes where that one goes. */
export const tunnelledLike=(like:Shape|undefined,shape:Shape)=>like&&inTunnels.has(like)?tunnelled(shape):shape
type Direct=Parameters<PhysicalLightingModel['direct']>[0]&{lightColor:Node<'vec3'>;lightDirection:Node<'vec3'>}
const below=(input:Direct,shape?:Shape):Direct=>
  shape&&inTunnels.has(shape)&&input.lightNode instanceof AnalyticLightNode?{...input,lightColor:input.lightColor.mul(straight)}:input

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
  override direct(input:Direct,builder:NodeBuilder){super.direct(below(input,this.shape),builder)}
  override start(builder:NodeBuilder){
    super.start(builder)
    this.shape?.(lightOf(builder))
  }
}
export class ShapedSheen extends PhysicalLightingModel {
  constructor(private readonly shape?:Shape){super()}
  override direct(input:Direct,builder:NodeBuilder){super.direct(below(input,this.shape),builder)}
  override start(builder:NodeBuilder){
    super.start(builder)
    this.shape?.(lightOf(builder))
  }
}

/** Whether a surface only scatters light, the same way for every lamp. */
export const plainLambert=(model:LightingModel|undefined)=>
  model instanceof PhongLightingModel&&!model.specular&&(model.direct===PhongLightingModel.prototype.direct||model.direct===ShapedLight.prototype.direct)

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
/** The light on a round line that is drawn flat, facing the eye. Each lamp gives it the mean of what it gives to the half of the cylinder
 * that shows. With the angle f from the eye round to the lamp that is ((pi - f) cos f + sin f) / 4.
 * A near cable that is half in the shade looks darker than that mean, because the screen holds back its bright half alone. So a lamp
 * from the side counts for less. */
const SIDEWAYS=.5
class RoundLight extends ShapedLight {
  constructor(private readonly way:Node<'vec3'>,shape?:Shape){super(false,shape)}
  override direct(input:Direct,builder:NodeBuilder){
    const to=input.lightDirection,round=to.sub(this.way.mul(dot(to,this.way))).toVar(),reach=length(round).toVar()
    const turn=clamp(dot(round,normalView).div(max(reach,.0001)),-1,1).toVar(),angle=acos(turn).toVar()
    const mean=angle.negate().add(Math.PI).mul(turn).add(sin(angle)).mul(reach).div(4).mul(mix(SIDEWAYS,1,max(turn,0)))
    super.direct({...input,lightDirection:normalView,lightColor:input.lightColor.mul(mean)},builder)
  }
}
/** Lambert for a flat ribbon that stands for a cable. `way` is the direction of the cable as the camera sees it. */
export class RoundMaterial extends LitMaterial {
  readonly dry=true
  constructor(private readonly way:Node<'vec3'>,private readonly _round?:Shape){super(_round)}
  override setupLightingModel():PhongLightingModel{return new RoundLight(this.way,this._round)}
  override customProgramCacheKey(){return super.customProgramCacheKey()+'-round'}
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

/** How deep the snow lies on the roofs of models that know nothing of winter. Only an eye above the roofs can see it, and in
 * the street it stays at 0, because floors under a roof look up as well. */
export const snowCaps=uniformNumber(0)
type Capped=Pick<MeshStandardNodeMaterial,'transparent'>
function settle(material:Capped,builder:NodeBuilder){
  if(material.transparent||!builder.geometry?.hasAttribute('normal'))return
  diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.835,.84,.85),snowCaps.mul(smoothstep(.45,.8,normalWorldGeometry.y))))
}
class CappedStandard extends MeshStandardNodeMaterial {
  override setupDiffuseColor(builder:NodeBuilder){super.setupDiffuseColor(builder);settle(this,builder)}
}
class CappedPhysical extends MeshPhysicalNodeMaterial {
  override setupDiffuseColor(builder:NodeBuilder){super.setupDiffuseColor(builder);settle(this,builder)}
}
class CappedLambert extends MeshLambertNodeMaterial {
  override setupDiffuseColor(builder:NodeBuilder){super.setupDiffuseColor(builder);settle(this,builder)}
}
class CappedPhong extends MeshPhongNodeMaterial {
  override setupDiffuseColor(builder:NodeBuilder){super.setupDiffuseColor(builder);settle(this,builder)}
}
/** What draws the plain materials of Three. */
export const capped={MeshStandardMaterial:CappedStandard,MeshPhysicalMaterial:CappedPhysical,MeshLambertMaterial:CappedLambert,MeshPhongMaterial:CappedPhong}
