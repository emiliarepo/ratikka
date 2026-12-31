import {Color,DataTexture,LinearFilter,LinearMipmapLinearFilter,Matrix4,SRGBColorSpace,Vector2,Vector3,Vector4,type Material,type Mesh,type Object3D,type Texture} from 'three'
import type {Node,NodeBuilder,UniformNode} from 'three/webgpu'
import {standsForDrawing} from './marks.js'
import {dFdx,dFdy,dot,reference,renderGroup,texture,uniform,varyingProperty} from 'three/tsl'

// A uniform of the whole picture. It is an ordinary `{value}` for the code that
// sets it, and a node for the shaders that read it. Three uploads the group once
// per pass and not once per object, so use it for all that is not of one object.
// A list from `uniformArray` or `buffer` needs the group too. Without it Three sends the
// whole list with every draw, and `drawMoved` cannot shorten the draw.
export const number=(value=0)=>uniform(value,'float').setGroup(renderGroup)
/** Typed as the plain vector it is in a shader, where Three's types part the two. */
export const colour=(value=new Color())=>uniform(value,'color').setGroup(renderGroup) as unknown as UniformNode<'vec3',Color>
export const pair=(x=0,y=0)=>uniform(new Vector2(x,y),'vec2').setGroup(renderGroup)
export const triple=(x=0,y=0,z=0)=>uniform(new Vector3(x,y,z),'vec3').setGroup(renderGroup)
export const four=(x=0,y=0,z=0,w=0)=>uniform(new Vector4(x,y,z,w),'vec4').setGroup(renderGroup)
export const matrix=(value=new Matrix4())=>uniform(value,'mat4').setGroup(renderGroup)
export const flag=(value=false)=>uniform(value,'bool').setGroup(renderGroup)
/** A number that some object of the scene holds, such as the sun's shadow. Without the group each shape has a copy of its own, and one that
 * stands still never looks at it again: what was first drawn by night then stood in full sun behind the houses. */
export const heldBy=<T extends 'float'|'vec2'|'vec3'>(holder:object,name:string,type:T)=>reference(name,type,holder).setGroup(renderGroup) as unknown as Node<T>

type Handed={needsInterpolation:boolean}
interface Building {getVaryingFromNode(node:unknown,name:string,type:string,way:string,where:string):Handed;getPropertyName(own:Handed):string}
/** A `varyingProperty` for what a surface is made of. A pixel has four samples, and where a thin triangle meets only one of them the middle of
 * the pixel lies beside it. Read there, a roughness falls below 0, and the seam of a door has one white point. This one is read inside the
 * triangle. Its slope from pixel to pixel is not even at an edge, so places and coordinates stay with `varyingProperty`. */
export const within=<T extends 'float'|'vec2'|'vec3'|'vec4'>(type:T,name:string):ReturnType<typeof varyingProperty<T>>=>{
  const node=varyingProperty(type,name)
  return Object.assign(node,{generate(builder:NodeBuilder){
    const own=(builder as unknown as Building).getVaryingFromNode(node,name,type,'perspective','centroid')
    own.needsInterpolation=true
    return (builder as unknown as Building).getPropertyName(own)
  }})
}

/** The material whose own values count. A shadow is drawn with a material of its
 * own, which borrows the nodes that cut holes. */
interface Drawn {material?:Material|null;object?:Object3D|null}
const own=<M>({material,object}:Drawn)=>(material&&'isShadowPassMaterial' in material?(object as Mesh).material:material) as M

/** Stands in for a drawing until the first real one is known. The shader is built
 * from it. Three never smooths a texture that asks for the nearest texel, as a
 * `DataTexture` does by itself, and lettering would be jagged for good. */
export function blankDrawing(){
  const map=new DataTexture(new Uint8Array(4),1,1)
  map.colorSpace=SRGBColorSpace
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.needsUpdate=true
  return standsForDrawing(map)
}

// The nodes of a material can serve every material of its kind. Three then builds
// the shader once and shares it, where nodes of their own cost each tile a build.
// What differs from tile to tile comes from the material, looked up as it is drawn.
/** `stand` only shows the format and filter that the real textures have. */
export const ownTexture=<M>(stand:Texture,get:(material:M)=>Texture)=>{
  const node=texture(stand).onObjectUpdate(frame=>get(own(frame)))
  // Three would join two textures that start from the same stand-in.
  node.mergeable=false
  return node
}
export const ownNumber=<M>(get:(material:M)=>number)=>uniform(0,'float').onObjectUpdate(frame=>get(own(frame)))
export const ownTriple=<M>(get:(material:M)=>Vector3)=>uniform(new Vector3(),'vec3').onObjectUpdate(frame=>get(own(frame)))

/** Join one more number to an edition. It stays within 32 bits: a plain sum passes 2^53 with six numbers, and then
 * one step more is lost in rounding. The factor is odd, so a change of any single number always shows. */
export const also=(edition:number,next:number)=>Math.imul(edition,1021)+next|0

/** Three's `equal` for a list: is the value one of these? */
export const among=(value:Node<'float'>,...options:number[])=>options.slice(1)
  .reduce((all,option)=>all.or(value.equal(option)),value.equal(options[0]))

type Watched=Texture|{value:number}
const watched=new WeakMap<Material,readonly Watched[]>(),restless=new WeakSet<Material>()
/** Say that this material never stands still, whatever light it gets later. Three looks at it in every picture. */
export const moving=<M extends Material>(material:M)=>{
  restless.add(material)
  watched.delete(material)
  return material
}
/** Say that what the material holds of its own stays as it is once drawn. Three
 * then skips its objects while they stand still, and otherwise prepares every
 * one in every frame. Values of the whole picture may change as they like. Name
 * the textures that are painted again in place, and values from 0 to 1 that change. */
export const steady=<M extends Material>(material:M,...changing:Watched[])=>{
  if(!restless.has(material))watched.set(material,changing)
  return material
}
/** Changes when a steady material needs a full look. Undefined for all others.
 * When `uploaded` is given, textures that update in place can upload once and return
 * their binding generation instead of forcing every user to rebuild its bindings. */
export function editionOf(material:Material,uploaded?:(map:Texture)=>number|undefined){
  // No eye sees less than a step of 1/255.
  return watched.get(material)?.reduce((sum,one)=>also(sum,'value' in one?Math.round(one.value*255):uploaded?.(one)??one.version),0)
}
/** How far the ways that ground leans spread inside one pixel, as a variance. A highlight that is no wider than this turns into single white points. */
export const unevenness=(lean:Node<'vec2'>):Node<'float'>=>{
  const x=dFdx(lean),y=dFdy(lean)
  return dot(x,x).add(dot(y,y)).mul(.25).min(.09)
}
