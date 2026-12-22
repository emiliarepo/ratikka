import type {BufferAttribute} from 'three'

/** Three's books on what the graphics card holds of each list of numbers. */
export interface Uploads {_attributes:{get(of:object):{version?:number};update(of:BufferAttribute,kind:unknown):void}}

/** Three sends a list marked `DynamicDrawUsage` whole in every picture, changed or
 * not. For the people in a street that is 4 MB a frame. Send it when its version
 * has gone up, as WebGL always has. The mark itself may stay. */
export function uploadChanges({_attributes}:Uploads){
  const {update}=_attributes
  _attributes.update=(list,kind)=>{
    const {version}=_attributes.get(list)
    if(version===undefined||version<list.version)update.call(_attributes,list,kind)
  }
}
