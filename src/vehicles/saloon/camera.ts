import {Quaternion,Vector3,type Camera,type Object3D} from 'three'
import {mix} from '../../core/route.js'
import type {EyePose,Rider,Saloon} from './index.js'

type Room=Pick<Saloon,'lengths'|'centres'|'joint'|'level'>
/** Car bodies from cab A. */
export interface Cars {sections:readonly {group:Object3D}[]}
const up=new Vector3(0,1,0),ahead=new Vector3(),other=new Vector3(),rotation=new Quaternion(),next=new Quaternion(),placed=new Quaternion()

/** The way a car body points on the map. */
function heading(body:Object3D){
  const {x,z}=ahead.set(0,0,-1).applyQuaternion(body.getWorldQuaternion(rotation))
  return Math.atan2(-x,-z)
}
/** How a car body turns the eye inside it. */
function bodyTurn(body:Object3D,level:boolean,turn:Quaternion){
  return level?turn.setFromAxisAngle(up,heading(body)):body.getWorldQuaternion(turn)
}

/** Put the eye at a fixed place in a car body, such as a seat. */
export function bodyEye(eye:Camera,body:Object3D,at:Vector3,yaw:number,pitch:number,level=false){
  body.localToWorld(eye.position.copy(at))
  eye.rotation.set(pitch,yaw,0,'YXZ')
  eye.quaternion.premultiply(bodyTurn(body,level,placed))
}

/** Where a place in the saloon is in the world, and how the floor is turned there. */
export function saloonPlace({sections}:Cars,{lengths,centres,joint,level}:Room,{i,f,x,y,z}:Pick<EyePose,'i'|'f'|'x'|'y'|'z'>,
  place:Vector3,turn:Quaternion){
  const a=sections[i].group
  // Match the exact end planes joined by the bellows.
  a.localToWorld(place.set(x,y,f&&!level?lengths[i]/2-joint:z-centres[i]))
  bodyTurn(a,level,turn)
  if(!f)return
  const b=sections[i+1].group
  b.localToWorld(other.set(x,y,level?z-centres[i+1]:joint-lengths[i+1]/2))
  place.lerp(other,f)
  if(level){
    const from=heading(a),to=heading(b)
    turn.setFromAxisAngle(up,Math.atan2(mix(Math.sin(from),Math.sin(to),f),mix(Math.cos(from),Math.cos(to),f)))
  }else turn.slerp(bodyTurn(b,level,next),f)
}

/** Put the eye at a place in the saloon. `lift` raises it above its usual height. */
export function saloonEye(eye:Camera,car:Cars,room:Room,pose:EyePose,lift=0){
  saloonPlace(car,room,{...pose,y:pose.y+lift},eye.position,placed)
  eye.rotation.set(pose.pitch,pose.yaw,0,'YXZ')
  eye.quaternion.premultiply(placed)
}

/** Place the eye of a standing rider, or of the passenger in seat index. */
export function saloonCamera(eye:Camera,car:Cars,room:Room&Pick<Saloon,'pose'>,p:Rider|null,index=-1,
  look:{yaw?:number,pitch?:number}={}){
  const pose=room.pose(p,index)
  if(!pose)return false
  saloonEye(eye,car,room,{...pose,yaw:pose.yaw+(look.yaw??0),pitch:pose.pitch+(look.pitch??0)})
  return true
}
