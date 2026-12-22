import {InstancedMesh,Matrix4,Mesh,Ray,Vector3,type Object3D,type Plane} from 'three'
import type {Point} from '../web/metro/stations/frame.js'

/** Lets station finishes paint without a browser. The pictures stay blank. */
export function blankCanvas(){
  const kept=Object.getOwnPropertyDescriptor(globalThis,'document')
  const context:object=new Proxy({},{
    get:(_,key)=>key==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
      key==='measureText'?()=>({width:1}):()=>context,
    set:()=>true,
  })
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  return ()=>{
    if(kept)Object.defineProperty(globalThis,'document',kept)
    else Reflect.deleteProperty(globalThis,'document')
  }
}

export interface Look {eye:Point;low?:number;high?:number}

const turns=72,step=Math.PI*2/turns

/** Directions in which somebody at eye height looks straight out of the drawn rooms. `cuts` belong to the first room. */
export function openings(rooms:readonly Object3D[],looks:readonly Look[],cuts:readonly Plane[][]=[]){
  const solid:number[]=[],firm:boolean[]=[],p=new Vector3()
  rooms.forEach((room,i)=>{
    room.updateMatrixWorld(true)
    room.traverse(mesh=>{
      if(!(mesh instanceof Mesh))return
      const at=mesh.geometry.attributes.position,order=mesh.geometry.index
      const n=order?.count??at.count
      const copies=mesh instanceof InstancedMesh?mesh.count:1,place=new Matrix4()
      for(let copy=0;copy<copies;copy++){
        if(mesh instanceof InstancedMesh)mesh.getMatrixAt(copy,place)
        for(let j=0;j<n;j++){
          p.fromBufferAttribute(at,order?order.getX(j):j).applyMatrix4(place).applyMatrix4(mesh.matrixWorld)
          solid.push(p.x,p.y,p.z)
        }
        for(let j=0;j<n/3;j++)firm.push(i>0||!cuts.length)
      }
    })
  })
  const removed=(q:Vector3)=>cuts.some(cut=>cut.every(plane=>plane.distanceToPoint(q)<0))
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),dir=new Vector3(),hit=new Vector3(),origin=new Vector3(),ray=new Ray()
  return looks.flatMap(({eye,low=8,high=84})=>{
    const rows=Math.floor((high-low)/4)+1,closed=new Uint8Array(turns*rows)
    origin.set(...eye)
    // Test each triangle only against the directions it can cover.
    for(let i=0;i<firm.length;i++){
      const corners=[a,b,c].map((v,k)=>v.fromArray(solid,i*9+k*3).sub(origin))
      if(corners.every(v=>v.y<0))continue
      const yaw=corners.map(v=>Math.atan2(v.z,v.x)),from=Math.min(...yaw),to=Math.max(...yaw)
      const wide=to-from>Math.PI,first=wide?0:Math.ceil(from/step),last=wide?turns-1:Math.floor(to/step)
      for(let k=first;k<=last;k++)for(let r=0;r<rows;r++){
        const slot=(k+turns)%turns*rows+r
        if(closed[slot])continue
        const lift=(low+r*4)*Math.PI/180
        ray.direction.copy(dir.set(Math.cos(k*step)*Math.cos(lift),Math.sin(lift),Math.sin(k*step)*Math.cos(lift)))
        if(ray.intersectTriangle(a,b,c,false,hit)&&(firm[i]||!removed(hit.add(origin))))closed[slot]=1
      }
    }
    return [...closed].flatMap((shut,slot)=>shut?[]:[{eye,turn:Math.floor(slot/rows)*360/turns,lift:low+slot%rows*4}])
  })
}
