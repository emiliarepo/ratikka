import {Mesh,MeshBasicMaterial,PlaneGeometry,type Group,type Texture} from 'three'
import type {Point} from '../platforms/frame.js'

/** Hang a lit sign. It faces +z before it turns. */
export function hangSign(host:Group,map:Texture,at:Point,yaw:number,width:number,height=width/8){
  const plate=new Mesh(new PlaneGeometry(width,height),new MeshBasicMaterial({map,fog:false}))
  plate.position.set(...at)
  plate.rotation.y=yaw
  host.add(plate)
  return ()=>{plate.removeFromParent();plate.geometry.dispose();plate.material.dispose();map.dispose()}
}
