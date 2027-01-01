import {Vector3,type Object3D} from 'three'
import type {Piece} from './optics/lumps.js'

/** Gives the people of a group as they stand now, each as a mesh in the frame of the group, if they are `close`. */
export type Posed=(close:(x:number,y:number,z:number)=>boolean)=>Piece[]
const crowds=new WeakMap<Object3D,Posed>(),feet=new Vector3()

/** Whoever draws people below `group` tells here how to get their shapes, as only the card bends them. */
export const standsIn=(group:Object3D,posed:Posed)=>void crowds.set(group,posed)

/** Everybody who is drawn below `root` within `reach` metres of the eye and stands lower than `lid`, in the world. */
export function everybody(root:Object3D,eye:Vector3,reach:number,lid=Infinity){
  const out:Piece[]=[]
  root.traverseVisible(o=>{
    const own=crowds.get(o)?.((x,y,z)=>{
      feet.set(x,y,z).applyMatrix4(o.matrixWorld)
      return feet.y<lid&&Math.hypot(feet.x-eye.x,feet.z-eye.z)<reach
    })
    for(const piece of own??[])out.push({...piece,places:new Float32Array(o.matrixWorld.elements)})
  })
  return out
}
