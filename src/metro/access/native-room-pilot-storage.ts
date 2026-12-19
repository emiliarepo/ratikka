import {itisAReviewed} from '../itakeskus/a-approach-study.js'
import {lauttaBInclineArchive,localLauttisJointNative} from '../west/lauttasaari-b-admission.js'

/** Two opt-in local save experiments may share a GPU, not a storage slot.
 * An unavailable private slot is not permission to fall back to production.
 * This guard has no role in native geometry, physical motion, or the normal
 * public Continue button. It is selected before evaluating either pilot. */
export function localNativeRoomSaveQuarantine(revision:string|undefined,host:string,search:string){
  if(!['localhost','127.0.0.1','[::1]'].includes(host))return false
  const flags=new URLSearchParams(search)
  if(!flags.has('qa'))return false
  // Joined Lauttis has a qualified physical walk, not a joined save
  // format. Both this test profile alone and an explicit Continue mix
  // remain in-memory without changing either individual or ordinary profile.
  if(localLauttisJointNative(revision,host,search))return true
  const kala=flags.has('kalasatama-continue-qa'),lauttis=flags.has('lauttis-continue-qa')
  if(revision===lauttaBInclineArchive&&kala&&lauttis)return true
  return revision===itisAReviewed.release&&flags.has('itakeskus-d-same-world')&&
    (kala||lauttis||['itakeskus-a-same-world','itakeskus-b-same-world','itakeskus-c-same-world',
      'siilitie-a-same-world','siilitie-b-same-world','siilitie-joint-same-world'].some(key=>flags.has(key)))
}

/** Only isolated pilots, not an ordinary Stage with an admitted native
 * station, may suspend the public session checkpoint. */
export function nativeRoomCheckpointQuarantine(
  revision:string|undefined,host:string,search:string,
  rooms:{localItisWest:boolean;kulosaari:'local'|'public'|undefined},
){
  return rooms.localItisWest||rooms.kulosaari==='local'||localNativeRoomSaveQuarantine(revision,host,search)
}

export function isolateNativeRoomCheckpointStorage(quarantined:boolean,
  read:(key:string)=>unknown,write:(key:string,value:unknown)=>boolean,only?:string){
  const permits=(key:string)=>!quarantined&&(only===undefined||key===only)
  return {
    read:(key:string)=>permits(key)?read(key):null,
    write:(key:string,value:unknown)=>permits(key)&&write(key,value),
  }
}
