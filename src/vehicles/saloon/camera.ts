import {Quaternion,Vector3,type Camera,type Group} from 'three'
import type {Rider,Saloon} from './index.js'

type Room=Pick<Saloon,'pose'|'lengths'|'centres'|'joint'>
const other=new Vector3(),rotation=new Quaternion(),next=new Quaternion()

/** Place the eye of a standing rider, or of the passenger in seat index. */
export function saloonCamera(eye:Camera,car:{sections:readonly {group:Group}[]},room:Room,p:Rider|null,index=-1,
  look:{yaw?:number,pitch?:number}={}){
  const pose=room.pose(p,index)
  if(!pose)return false
  const {lengths,centres,joint}=room,{i,f,x,y,z,yaw,pitch}=pose
  const a=car.sections[i].group
  // Match the exact end planes joined by the bellows.
  a.localToWorld(eye.position.set(x,y,f?lengths[i]/2-joint:z-centres[i]))
  a.getWorldQuaternion(rotation)
  if(f){
    const b=car.sections[i+1].group
    b.localToWorld(other.set(x,y,joint-lengths[i+1]/2))
    eye.position.lerp(other,f)
    rotation.slerp(b.getWorldQuaternion(next),f)
  }
  eye.rotation.set(pitch+(look.pitch??0),yaw+(look.yaw??0),0,'YXZ')
  eye.quaternion.premultiply(rotation)
  return true
}
