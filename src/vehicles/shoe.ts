import {Vector3,type Object3D} from 'three'

const shoes=new WeakMap<Object3D,Object3D|null>()
/** Where a pantograph presses on the wire. Of a vehicle without one that is up, the place above its middle. */
export function shoeOf({group}:{group:Object3D},at:Vector3){
  let shoe=shoes.get(group)
  if(shoe===undefined){
    shoe=null
    group.traverse(o=>{if(!shoe&&typeof o.userData.shoe==='number')shoe=o})
    shoes.set(group,shoe)
  }
  if(!shoe){
    group.getWorldPosition(at)
    return at.setY(at.y+5.5)
  }
  return shoe.localToWorld(at.set(0,shoe.userData.height as number,shoe.userData.shoe as number))
}
