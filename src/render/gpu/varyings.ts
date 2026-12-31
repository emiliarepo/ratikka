import {NodeBuilder,NodeMaterial,WGSLNodeBuilder,type Node} from 'three/webgpu'
import {cameraPosition,cameraViewMatrix,instanceColor,modelWorldMatrix,normalViewGeometry,normalWorldGeometry,positionLocal,positionView,positionViewDirection,
  positionWorld,vec3,vec4} from 'three/tsl'

// A graphics chip that draws in tiles, as every phone does, first keeps all corners of the whole picture with
// everything they hand to the pixels. Three hands over the place and the direction of a surface twice, seen from
// the eye and in the world, and then the way to the eye. With two million triangles that is 60 MB for nothing:
// a pixel can turn the one into the other, since the eye only stands somewhere and looks some way.

type V3=Node<'vec3'>
type Building=NodeBuilder&{shaderStage:string|null;material:NodeMaterial;camera:{isOrthographicCamera?:boolean}
  isFlatShading():boolean;getSubBuildProperty(name:string):string;getType(type:string):string;varyings:Varying[];renderer:{hasFeature(name:string):boolean}
  getVaryingFromNode(node:Asking,name?:string|null):Varying}
type Made=(builder:Building)=>Node
const {setupPositionView}=NodeMaterial.prototype as unknown as {setupPositionView:unknown}
/** Whether the material stands where its matrices put it, so that both places are one. One of Three's older materials
 * reaches this as it is, without nodes of its own, and always does. */
const plain=({material}:Building)=>!material.isNodeMaterial||!material.vertexNode&&(material as unknown as {setupPositionView:unknown}).setupPositionView===setupPositionView
const outOfView=(way:Node<'vec4'>)=>way.mul(cameraViewMatrix).xyz as unknown as V3
const name=(node:Node,as:string)=>(node as unknown as {toVarying(name:string):V3}).toVarying(as)
const replace=(node:unknown,make:Made)=>{
  const {shaderNode}=node as {shaderNode?:{jsFunc?:Made}}
  if(!shaderNode?.jsFunc)throw Error('Three builds its places in another way now')
  shaderNode.jsFunc=make
}

replace(positionWorld,builder=>builder.shaderStage==='fragment'&&plain(builder)
  ?cameraPosition.add(outOfView(vec4(positionView,0))).toVar(builder.getSubBuildProperty('positionWorld'))
  :name(modelWorldMatrix.mul(positionLocal).xyz,builder.getSubBuildProperty('v_positionWorld')))
replace(positionViewDirection,builder=>(builder.camera.isOrthographicCamera?vec3(0,0,1):positionView.negate().normalize()).toVar('positionViewDirection'))
replace(normalWorldGeometry,()=>outOfView(vec4(normalViewGeometry,0)).normalize().toVar('normalWorldGeometry'))

// Every node that asks for the same corner value from a pixel gets a varying of its own. Tram paint handed its place over
// three times.
interface Varying {needsInterpolation:boolean;name:string;type:string;half?:boolean}
interface Asked {node?:Asked;isSubBuildNode?:boolean;getAttributeName?(builder:Building):string}
interface Asking {name?:string|null;interpolationType?:string|null;node?:Asked}
type Hand=(this:Building,node:Asking,name?:string|null,type?:string,...rest:unknown[])=>Varying
const builders=NodeBuilder.prototype as unknown as {getVaryingFromNode:Hand},{getVaryingFromNode}=builders
const passed=new WeakMap<Building,Map<string,Asking>>()
builders.getVaryingFromNode=function(node,name=null,type,...rest){
  const attribute=!name&&!node.interpolationType&&(node.node?.isSubBuildNode?node.node.node:node.node)?.getAttributeName?.(this)
  if(!attribute)return getVaryingFromNode.call(this,node,name,type,...rest)
  let known=passed.get(this)
  if(!known)passed.set(this,known=new Map())
  const key=attribute+' '+type,first=known.get(key)??node
  known.set(key,first)
  const handed=getVaryingFromNode.call(this,first,name,type,...rest)
  if(attribute==='color')handed.half=true
  return handed
}

// Three multiplies the colour of a copy into every pixel. Where a material takes that colour for something else, it is
// white for all of them, and no corner needs to say so.
// A function of a material gets the builder in a wrapping, so the list it fills stands for it.
const taken=new WeakSet<object>(),tint=instanceColor as unknown as {name:string;generate(builder:Building):string},{generate}=tint
tint.generate=function(builder){
  if(!taken.has(builder.varyings))return generate.call(this,builder)
  return builder.shaderStage==='fragment'?builder.getType('vec3')+'( 1.0 )':builder.getVaryingFromNode(this as Asking,this.name).name
}
/** Keeps the colour of a copy for the corners alone, so that Three does not tint the pixels with it. Call it in `positionNode`. */
export const keepTint=(builder:NodeBuilder)=>{taken.add((builder as Building).varyings)}

// A colour and the direction of a surface need no more than half precision, eleven bits, which takes half the room.
// The shaders around it go on in full: the last line of the corners packs these values and the first of a pixel unpacks them.
interface Text {directives:string;varyings:string;vars:string;codes:string;flow:string}
type Write=(this:Building,text:Text)=>string
const writer=WGSLNodeBuilder.prototype as unknown as {_getWGSLVertexCode:Write;_getWGSLFragmentCode:Write},{_getWGSLVertexCode,_getWGSLFragmentCode}=writer
const small=new Set(['v_normalViewGeometry','vInstanceColor'])
const halves=(builder:Building)=>builder.renderer.hasFeature('shader-f16')
  ?builder.varyings.filter(v=>v.needsInterpolation&&v.type==='vec3'&&(v.half||small.has(v.name))).map(v=>v.name):[]
const allow=(text:string)=>/enable f16;/.test(text)?text:text+'\nenable f16;'
writer._getWGSLVertexCode=function(text){
  const names=halves(this)
  if(names.length)text={...text,directives:allow(text.directives)}
  for(const [i,name] of names.entries()){
    const full='_f'+i,own=new RegExp(`\\bvaryings\\.${name}\\b`,'g')
    text.varyings=text.varyings.replace(new RegExp(`\\b${name} : vec3<f32>`),`${name} : vec3<f16>`)
    text.vars+=`\nvar<private> ${full} : vec3<f32>;`
    text.codes=text.codes.replace(own,full)
    text.flow=`${text.flow.replace(own,full)}\n\tvaryings.${name} = vec3<f16>( ${full} );`
  }
  return _getWGSLVertexCode.call(this,text)
}
writer._getWGSLFragmentCode=function(text){
  const names=halves(this)
  if(names.length)text={...text,directives:allow(text.directives)}
  for(const [i,name] of names.entries()){
    text.varyings=text.varyings.replace(new RegExp(`\\b${name} : vec3<f32>`),`_h${i} : vec3<f16>`)
    text.flow=`let ${name} = vec3<f32>( _h${i} );\n\t${text.flow}`
  }
  return _getWGSLFragmentCode.call(this,text)
}
