import {Color,Matrix4,Vector2,Vector3} from 'three'
import type {UniformNode} from 'three/webgpu'
import {renderGroup,uniform} from 'three/tsl'

// A uniform of the whole picture. It is an ordinary `{value}` for the code that
// sets it, and a node for the shaders that read it. Three uploads the group once
// per pass and not once per object, so use it for all that is not of one object.
export const number=(value=0)=>uniform(value,'float').setGroup(renderGroup)
/** Typed as the plain vector it is in a shader, where Three's types part the two. */
export const colour=(value=new Color())=>uniform(value,'color').setGroup(renderGroup) as unknown as UniformNode<'vec3',Color>
export const pair=(x=0,y=0)=>uniform(new Vector2(x,y),'vec2').setGroup(renderGroup)
export const triple=(x=0,y=0,z=0)=>uniform(new Vector3(x,y,z),'vec3').setGroup(renderGroup)
export const matrix=(value=new Matrix4())=>uniform(value,'mat4').setGroup(renderGroup)
