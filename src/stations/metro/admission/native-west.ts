import type {Scene} from 'three'
import type {MetroData} from '../../../travel/metro/data.js'
import {aaltoDoors,aaltoFactory} from './native-aalto.js'
import {keilaniemiDoors,keilaniemiGroup} from './native-keilaniemi.js'
import {lauttasaariStreetFactory} from './native-lauttasaari.js'
import {TAPIOLA_GROUP} from './native-tapiola.js'
import {kamppiWestPublic} from './native-kamppi-d.js'
import {koivusaariPublic} from './native-koivusaari.js'
import {ownsNativeStreetRenderer,stagedNativeStreetRenderer} from './native-renderer.js'
import {disposeUnadmittedNativeStreet,type NativeStreetDoor} from './native-activation.js'
import {KEILA_G,KEILANIEMI} from '../keilaniemi/geometry.js'
import type {StreetPortals} from '../../parts/access/street-portal.js'

export const westRooms=[
  TAPIOLA_GROUP,
  {...aaltoFactory,doors:aaltoDoors},
  {...keilaniemiGroup,doors:keilaniemiDoors},
  koivusaariPublic,lauttasaariStreetFactory,kamppiWestPublic,
]

export function westRoomFit(registry:StreetPortals|undefined,scene:Scene,metro:MetroData,station:string,mounted=true){
  const family=westRooms.find(g=>g.doors[0].station===station)
  if(!registry||!family)return
  const leaves=registry.atStation(station).filter(p=>family.doors.some(d=>d.entrance===p.entrance))
  const check=mounted?ownsNativeStreetRenderer:stagedNativeStreetRenderer
  const exact=(d:NativeStreetDoor)=>d.renderer&&check(registry,scene,metro,leaves.find(p=>p.entrance===d.entrance),d.renderer)
  if(leaves.length===family.doors.length&&family.doors.every(exact))return leaves
}

/** Keilaniemi G leads through the passage of Line 15, so it cannot open without the other doors. `opened` go if it does. */
export function checkPassageOwner(reviewed:readonly NativeStreetDoor[],registry:StreetPortals|undefined,scene:Scene,metro:MetroData,opened=registry?.doors??[]){
  if(!reviewed.some(d=>d.entrance===KEILA_G)||westRoomFit(registry,scene,metro,KEILANIEMI,false))return
  disposeUnadmittedNativeStreet(opened)
  throw Error('Keilaniemi G requires the reviewed original Line 15 passage owner')
}
