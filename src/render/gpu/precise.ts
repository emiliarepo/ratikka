import {Matrix4,Vector3,type Camera,type Object3D} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,cameraViewMatrix,mat4,modelWorldMatrix,renderGroup,uniform,vec4} from 'three/tsl'

/** What single precision leaves out of a place on the map: up to 1 mm at 10 km from its origin. */
export const rest=(from:Vector3,to=new Vector3())=>to.set(from.x-Math.fround(from.x),from.y-Math.fround(from.y),from.z-Math.fround(from.z))

const world=new Matrix4(),place=new Vector3()
const eyeAt=({camera}:{camera?:Camera|null})=>place.setFromMatrixPosition(world.copy(camera!.matrixWorldInverse).invert())
const eye=uniform(new Vector3(),'vec3').setGroup(renderGroup).onRenderUpdate((frame,self)=>{self.value.copy(eyeAt(frame as {camera?:Camera|null}))})
const eyeRest=uniform(new Vector3(),'vec3').setGroup(renderGroup).onRenderUpdate((frame,self)=>{rest(eyeAt(frame as {camera?:Camera|null}),self.value)})
const shapeRest=uniform(new Vector3(),'vec3').onObjectUpdate(({object},self)=>{rest(place.setFromMatrixPosition((object as Object3D).matrixWorld),self.value)})

/** From a shape to the eye. Three multiplies two matrices on the graphics chip, and far from
 * the origin every shape is then off by another millimetre in every picture: a screen on a
 * cab's wall sinks into it and comes back. Here the two places are taken from each other
 * first, which loses nothing, and what they left out is added. Three's own `highPrecision` counts
 * this out for every shape in every picture, and nothing could stay recorded. */
export const nearView=Fn(()=>{
  const column=(i:number)=>(modelWorldMatrix as unknown as {element(i:number):Node<'vec4'>}).element(i).xyz
  const turned=(v:Node<'vec3'>,w:number)=>vec4(cameraViewMatrix.mul(vec4(v,0)).xyz,w)
  return mat4(turned(column(0),0),turned(column(1),0),turned(column(2),0),turned(column(3).sub(eye).add(shapeRest.sub(eyeRest)),1))
}).once()()
