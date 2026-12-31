import {DoubleSide,MeshBasicMaterial,MeshLambertMaterial,MeshPhongMaterial,MeshStandardMaterial,MultiplyBlending,type Material,type Mesh,type Object3D} from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {abs,attribute,cross,dFdx,dFdy,dot,float,floor,fwidth,length,materialColor,materialEmissive,max,mix,normalViewGeometry,normalize,positionView,positionWorld,select,sign,sin,smoothstep,varying,vec2,vec4} from 'three/tsl'
import {headGlare} from './gpu/lamplight.js'
import {steady} from './gpu/nodes.js'
import {initialLevel} from './levels.js'
import {tracedHere} from './optics/rooms.js'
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
  /** The finished colour. */
  outputNode?:Node<'vec4'>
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
/** The shade below somebody who stands in traced light. Lamps from all sides leave no black disc. */
const LAMPLIT=.5
const contactOpacity=smoothstep(ink.b.mul(.56),1,radius).oneMinus().mul(ink.b.mul(.22).add(.52))
/** `depth` makes it darker, for a body so wide and low that no sky reaches the road below it. */
export function contactShade(depth=1){
  const m=new MeshBasicNodeMaterial({color:0x101523,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  const own=depth===1?contactOpacity:contactOpacity.mul(depth).min(.95)
  m.opacityNode=initialLevel.passes===3?own.mul(mix(1,LAMPLIT,tracedHere())):own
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
/** Metres between the lamps with batteries in a station, and what is left of its light below one of them and far from all. */
const APART=17,BELOW=.4,BETWEEN=.026
/** What is left of the light of a thing that hangs on the mains. One node for all of them, so that they share their shaders. */
const share=(left:Node<'float'>)=>mix(select(mains.on.greaterThan(0),left,BY_DAY),1,varying(mainsAt(positionWorld.xz))) as unknown as Node<'float'>
/** Each lamp stands somewhere in its own square of the hall and makes a pool of light on whatever is near. */
const pools=()=>{
  const square=positionWorld.xz.div(APART).toVar(),dice=sin(floor(square).x.mul(12.9898).add(floor(square).y.mul(78.233))).mul(vec2(43758.5453,22578.1459)).fract()
  // It has faded out where its square ends.
  const off=square.fract().sub(dice.mul(.2).add(.4)).div(.4).toVar()
  return mix(BETWEEN,BELOW,max(0,dot(off,off).oneMinus()).pow(2.4)) as unknown as Node<'float'>
}
let board:Node<'float'>|undefined,hall:Node<'float'>|undefined
const power=(station:boolean)=>station?hall??=share(pools()):board??=share(float(UNLIT))
const shining=new Map<string,Node<'vec4'>>()
const nodesOf=(material:Plain)=>material as unknown as Dress
/** Gives a sign or a screen that shines by itself its place on the mains, so that it goes dark with its street. */
export function onMains(material:MeshBasicMaterial,station=false){
  if(initialLevel.detail<2)return material
  const given=nodesOf(material).colorNode as Node<'vec4'>|undefined,key=`${station} ${given?.id} ${material.vertexColors}`
  let colorNode=shining.get(key)
  if(!colorNode){
    const own=vec4(given??materialColor as unknown as Node<'vec4'>).toVar()
    shining.set(key,colorNode=vec4((material.vertexColors?own.rgb.mul(ink):own.rgb).mul(power(station)),own.a) as unknown as Node<'vec4'>)
  }
  material.userData.powered=true
  return dress(material,{colorNode})
}
/** The walls of a station are painted with the light of its lamps. This puts all of them on the mains, but for a few lamps with batteries. */
export function stationOnMains(root:Object3D){
  if(initialLevel.detail<2)return
  const done=new Set<Material>()
  root.traverse(o=>{
    const {material,geometry}=o as Mesh
    if(material)for(const m of [material].flat()){
      if(done.has(m)||m.userData.powered)continue
      done.add(m)
      // A shade darkens what lies below it by its own dark, so it stays as it is.
      if(m.blending===MultiplyBlending)continue
      if(m instanceof MeshBasicMaterial){
        if(!nodesOf(m).colorNode&&m.vertexColors&&geometry.attributes.color?.itemSize===4)continue
        onMains(m,true)
      }else if(m instanceof MeshLambertMaterial||m instanceof MeshPhongMaterial||m instanceof MeshStandardMaterial){
        const given=nodesOf(m).emissiveNode
        if(!given&&!m.emissive.getHex())continue
        dress(m,{emissiveNode:(given??materialEmissive as unknown as Node<'vec3'>).mul(power(true))})
      }else continue
      m.userData.powered=true
    }
  })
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
