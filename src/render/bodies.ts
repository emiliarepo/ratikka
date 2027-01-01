import {Matrix4,type Object3D} from 'three'

/** Somebody who stands, walks or sits. The card alone knows the true shape. */
export interface Body {x:number;y:number;z:number;yaw:number;pose?:string}
const crowds=new WeakMap<Object3D,()=>Iterable<Body>>(),turn=new Matrix4()

/** Whoever draws people below `group` tells here where they are, in the frame of the group. */
export const standsIn=(group:Object3D,bodies:()=>Iterable<Body>)=>void crowds.set(group,bodies)

/** Everybody who is drawn below `root`, each with the place of their feet in the world. */
export function everybody(root:Object3D){
  const out:{body:Body;place:Matrix4}[]=[]
  root.traverseVisible(o=>{
    for(const body of crowds.get(o)?.()??[])
      out.push({body,place:turn.makeRotationY(body.yaw).setPosition(body.x,body.y,body.z).clone().premultiply(o.matrixWorld)})
  })
  return out
}
