import {DoubleSide,MeshLambertMaterial,MeshPhongMaterial,MeshStandardMaterial,type MeshBasicMaterial} from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {abs,attribute,cross,dFdx,dFdy,dot,fwidth,length,materialColor,materialEmissive,max,mix,normalViewGeometry,normalize,positionView,positionWorld,select,sign,sin,smoothstep,varying,vec2,vec4} from 'three/tsl'
import {headGlare} from './gpu/lamplight.js'
import {steady} from './gpu/nodes.js'
import {initialLevel} from './levels.js'
import {mains,mainsAt} from './mains.js'
import {GlossMaterial,LitMaterial,SheenMaterial,type Shape} from './gpu/lit.js'

type Plain=MeshBasicMaterial|MeshLambertMaterial|MeshPhongMaterial|MeshStandardMaterial
export interface Dress {
  /** Takes the place of the whole colour. Start from `painted` to keep what the material and its vertices have. */
  colorNode?:Node<'vec3'>|Node<'vec4'>
  /** Start from `materialEmissive` to keep the glow of the material. */
  emissiveNode?:Node<'vec3'>
  normalNode?:Node<'vec3'>
  positionNode?:Node<'vec3'>
  /** Where it stands for the sun, if that is somewhere else. */
  castShadowPositionNode?:Node<'vec3'>
  roughnessNode?:Node<'float'>
  /** Where the surface is there at all. */
  maskNode?:Node<'bool'>
}

/** The colour of the vertices, and that colour with the tint and picture of the material. */
export const ink=attribute<'vec3'>('color','vec3')
export const painted=(materialColor as unknown as Node<'vec4'>).rgb.mul(ink)

/** The red and green channels locate the corners of a contact patch.
 * Blue sets the width of its dark centre, from a pole to a car body. */
const offset=abs(ink.rg.mul(2).sub(1))
const radius=max(offset.x,offset.y).mul(ink.b).add(length(offset).mul(ink.b.oneMinus()))
const contactOpacity=smoothstep(ink.b.mul(.56),1,radius).oneMinus().mul(ink.b.mul(.22).add(.52))
/** `depth` makes it darker, for a body so wide and low that no sky reaches the road below it. */
export function contactShade(depth=1){
  const m=new MeshBasicNodeMaterial({color:0x101523,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  m.opacityNode=depth===1?contactOpacity:contactOpacity.mul(depth).min(.95)
  return m
}

/** A plain material for the glowing head of a street lamp. A phone shares the shader of all plain paint, so there
 * `glowHead` counts the glare in. */
export function lampHead(emissive:number){
  const head=new MeshLambertMaterial({vertexColors:true,side:DoubleSide,emissive,emissiveIntensity:0})
  if(!initialLevel.compact)dress(head,{emissiveNode:(materialEmissive as unknown as Node<'vec3'>).mul(headGlare).mul(mainsAt(positionWorld.xz))})
  return steady(head)
}
export const glowHead=(head:MeshLambertMaterial,light:number)=>{head.emissiveIntensity=initialLevel.compact?light*headGlare.value:light}

/** Give a plain material nodes of its own and a last word on its light. It stays the
 * object it was, so whoever holds it can set its glow or dress it again. Three
 * takes all of this over when it builds the shader. */
export function dress<M extends Plain>(material:M,nodes:Dress,shape?:Shape){
  const names:(string|number)[]=Object.values(nodes).map((node:Node)=>node.id)
  Object.assign(material,nodes)
  // Three would multiply them in once more.
  if(nodes.colorNode)material.vertexColors=false
  if(shape){
    const Kind=material instanceof MeshStandardMaterial?SheenMaterial:material instanceof MeshPhongMaterial?GlossMaterial:LitMaterial
    const model=new Kind(shape)
    Object.assign(material,{setupLightingModel:()=>model.setupLightingModel()})
    names.push(model.customProgramCacheKey())
  }
  // It would also give one shader to all materials that look alike without their nodes.
  const key=[material.customProgramCacheKey(),...names].join(' ')
  material.customProgramCacheKey=()=>key
  material.needsUpdate=true
  return material
}

/** What a sign shows by itself without its lamps, in a winter night without current and under a storm by day. */
const UNLIT=.012,BY_DAY=.5
/** Gives a sign or a screen that shines by itself its place on the mains, so that it goes dark with its street. */
export function onMains(material:MeshBasicMaterial){
  if(initialLevel.detail<2)return material
  const own=vec4(materialColor as unknown as Node<'vec4'>).toVar(),lit=mix(select(mains.on.greaterThan(0),UNLIT,BY_DAY),1,varying(mainsAt(positionWorld.xz)))
  return dress(material,{colorNode:vec4((material.vertexColors?own.rgb.mul(ink):own.rgb).mul(lit),own.a)})
}

/** Surface gradient of a height in metres. Use the already filtered height, so no extra texture reads are needed. */
export function raised(height:Node<'float'>,n:Node<'vec3'>=normalViewGeometry){
  const x=dFdx(positionView),y=dFdy(positionView)
  const a=cross(y,n).toVar(),b=cross(n,x),area=dot(x,a).toVar()
  const slope=a.mul(dFdx(height)).add(b.mul(dFdy(height))).mul(sign(area)).div(max(abs(area),1e-8))
  return normalize(n.sub(slope)) as Node<'vec3'>
}

/** Cloth stays with the body in its resting pose. Fade the threads before they shrink to two pixels. */
export function cloth(at:Node<'vec3'>){
  const stitch=vec2(at.x.add(at.z.mul(.7)),at.y.sub(at.z.mul(.7))).mul(135)
  const fade=smoothstep(.12,.42,length(fwidth(stitch))).oneMinus()
  const thread=sin(stitch.mul(6.283185)).toVar()
  const rib=thread.x.mul(thread.y).mul(fade).toVar()
  return {normalNode:raised(rib.mul(.00014)),roughnessNode:rib.mul(.075).add(.89)}
}
