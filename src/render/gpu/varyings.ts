import {NodeMaterial,type Node,type NodeBuilder} from 'three/webgpu'
import {cameraPosition,cameraViewMatrix,modelWorldMatrix,normalViewGeometry,normalWorldGeometry,positionLocal,positionView,positionViewDirection,
  positionWorld,vec3,vec4} from 'three/tsl'

// A graphics chip that draws in tiles, as every phone does, first keeps all corners of the whole picture with
// everything they hand to the pixels. Three hands over the place and the direction of a surface twice, seen from
// the eye and in the world, and then the way to the eye. With two million triangles that is 60 MB for nothing:
// a pixel can turn the one into the other, since the eye only stands somewhere and looks some way.

type V3=Node<'vec3'>
type Building=NodeBuilder&{shaderStage:string|null;material:NodeMaterial;camera:{isOrthographicCamera?:boolean}
  isFlatShading():boolean;getSubBuildProperty(name:string):string}
type Made=(builder:Building)=>Node
const {setupPositionView}=NodeMaterial.prototype as unknown as {setupPositionView:unknown}
/** Whether the material stands where its matrices put it, so that both places are one. */
const plain=({material}:Building)=>!material.vertexNode&&(material as unknown as {setupPositionView:unknown}).setupPositionView===setupPositionView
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
