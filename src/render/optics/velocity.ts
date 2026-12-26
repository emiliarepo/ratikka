import {Matrix3,Vector3,Vector4,type Object3D,type PerspectiveCamera} from 'three'
import type {Node} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,dot,int,renderGroup,uniformArray,vec3} from 'three/tsl'
import {isTrain} from '../../vehicles/train-type.js'
import {number} from '../gpu/nodes.js'

type List={element(i:Node<'int'>):Node<'vec4'>}
type Section={group:Object3D,length:number}
export type MovingCar={train:{sections:readonly Section[]},dist:number,entry:{uid:string},stock:string}

// One articulated tram and another passing it. No extra colour attachment on
// the city render, and no velocity pass over the buildings or the street.
const LIMIT=12
export function carMotion(){
  const rows=Array.from({length:LIMIT*4},()=>new Vector4())
  const boxes=uniformArray(rows,'vec4').setGroup(renderGroup) as unknown as List
  const count=number(),rotation=new Matrix3(),axis=new Vector3(),centre=new Vector3(),delta=new Vector3()
  const previous=new WeakMap<Object3D,{at:Vector3,frame:number,uid:string}>()
  let frame=0
  function update(camera:PerspectiveCamera,cars:readonly MovingCar[]|undefined,dt:number){
    frame++
    count.value=0
    if(!cars?.length)return
    rotation.setFromMatrix4(camera.matrixWorldInverse)
    for(const {train,dist,entry,stock} of cars){
      if(dist>100**2)continue
      for(const {group,length} of train.sections){
        const {position,quaternion}=group
        const last=previous.get(group)
        if(!last){previous.set(group,{at:position.clone(),frame,uid:entry.uid});continue}
        delta.subVectors(last.at,position)
        const valid=last.frame===frame-1&&last.uid===entry.uid
        last.at.copy(position)
        last.frame=frame
        last.uid=entry.uid
        if(!valid||dt<=0||delta.lengthSq()<1e-7||delta.lengthSq()>(60*dt)**2||count.value>=LIMIT)continue
        centre.copy(position).applyMatrix4(camera.matrixWorldInverse)
        if(centre.z>length/2)continue
        const i=count.value++*4
        rows[i].set(centre.x,centre.y,centre.z,length/2)
        axis.set(0,0,1).applyQuaternion(quaternion).applyMatrix3(rotation)
        rows[i+1].set(axis.x,axis.y,axis.z,isTrain(stock)?1.6:1.22)
        axis.set(1,0,0).applyQuaternion(quaternion).applyMatrix3(rotation)
        // Leave the destination displays above the side windows out of the shutter.
        rows[i+2].set(axis.x,axis.y,axis.z,2.4)
        delta.applyMatrix3(rotation)
        rows[i+3].set(delta.x,delta.y,delta.z,0)
      }
    }
  }
  // The current depth supplies the surface. Keep foreground posts and the
  // pavement out of the moving box, including when a tram climbs a hill.
  const before=Fn(([p]:[Node<'vec3'>])=>{
    const point=vec3(0).toVar()
    point.assign(p)
    Loop({start:int(0),end:int(count),type:'int'},({i}:{i:Node<'int'>})=>{
      const j=i.mul(4),at=boxes.element(j),along=boxes.element(j.add(1)),side=boxes.element(j.add(2))
      const q=p.sub(at.xyz).toVar(),y=dot(q,along.xyz.cross(side.xyz))
      If(abs(dot(q,along.xyz)).lessThan(at.w).and(abs(dot(q,side.xyz)).lessThan(along.w))
        .and(y.greaterThan(.16)).and(y.lessThan(side.w)),()=>{
        point.addAssign(boxes.element(j.add(3)).xyz)
        Break()
      })
    })
    return point
  })
  return {update,before,count,rows}
}
