import {Vector3,type Camera,type Object3D} from 'three'

/** Metres to a driver's screen within which its numbers can be read, and the least time in ms between two paintings. */
const READ=8,NEAR=200,FAR=2000
const eye=new Vector3(),at=new Vector3()

/** Paints a driver's screen when a camera draws it and not each time that a number on it changes.
 * Every painting goes to the graphics chip again, and its smaller copies are made again. */
export function painted(now=()=>performance.now()){
  let paint:(()=>void)|undefined,last=-Infinity
  function look(object:Object3D,camera:Camera){
    if(!paint)return
    const near=eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(at.setFromMatrixPosition(object.matrixWorld))<READ
    if(now()-last<(near?NEAR:FAR))return
    last=now()
    paint()
    paint=undefined
  }
  return {
    /** Something on the screen has changed. Only the latest change is painted. */
    change(how:()=>void){paint=how},
    /** Each copy of the screen needs this. */
    watch<O extends Object3D>(object:O){
      object.onBeforeRender=(_renderer,_scene,camera)=>look(object,camera)
      return object
    }
  }
}
