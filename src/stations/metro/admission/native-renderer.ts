import type {Scene} from 'three'
import type {MetroData} from '../../../travel/metro/data.js'
import {nativeStreetPair} from './contract.js'
import {bindNativeStreetDoors,nativeStreetAdmission,
  type NativeStreetContract,type NativeStreetDoor,type NativeStreetRendererRole} from './native-activation.js'
import type {StreetPortal,StreetPortals} from '../../parts/access/street-portal.js'

interface Assignment {
  readonly role:NativeStreetRendererRole
  readonly group:StreetPortal['group']
  readonly contact:StreetPortal['contact']
}
interface StreetRendererOwners {
  readonly scene:Scene
  readonly data:MetroData
  readonly assigned:WeakMap<StreetPortal,Assignment>
  readonly reviewed:ReadonlyMap<string,NativeStreetDoor>
}
const staged=new WeakMap<StreetPortals,StreetRendererOwners>()

/** Called by the public Stage branch after its exact factory is checked.
 * QA probes never obtain these capabilities, even when running the same
 * geometry in a loopback test. No use is allowed before the real mount. */
export function registerNativeStreetRenderers(
  portals:StreetPortals,scene:Scene,data:MetroData,
  stamped:Parameters<typeof nativeStreetAdmission>[0],contract:NativeStreetContract|undefined,
  unavailable:ReadonlyMap<string,string>=new Map(),
  branch:readonly StreetPortal[]=[],
){
  if(staged.has(portals))throw Error('A native Metro registry cannot be rebound')
  const admitted=nativeStreetAdmission(stamped,nativeStreetPair(data),contract,data.stations)
  if(!admitted)return 0
  const declared=new Set(admitted.map(d=>d.entrance))
  if([...unavailable].some(([id,why])=>!declared.has(id)||!why))throw Error('Unknown held native Metro owner')
  const native=portals.doors.filter(d=>!branch.includes(d))
  const doors=bindNativeStreetDoors(admitted.filter(d=>!unavailable.has(d.entrance)),native)
  const reviewed=new Map(admitted.map(d=>[d.entrance,d])),assigned=new WeakMap<StreetPortal,Assignment>()
  const count=assign(assigned,reviewed,doors)
  if(count)staged.set(portals,{scene,data,assigned,reviewed})
  return count
}

function assign(assigned:StreetRendererOwners['assigned'],reviewed:StreetRendererOwners['reviewed'],doors:readonly StreetPortal[]){
  let count=0
  for(const door of doors){
    const role=reviewed.get(door.entrance)?.renderer
    if(role){
      assigned.set(door,{role,group:door.group,contact:door.contact})
      count++
    }
  }
  return count
}

/** The same for stations that open later in a registry that was checked at the start. */
export function extendNativeStreetRenderers(portals:StreetPortals,doors:readonly StreetPortal[]){
  const grant=staged.get(portals)
  if(!grant)throw Error('No native Metro registry to extend')
  const reviewed=doors.map(({entrance})=>{
    const door=grant.reviewed.get(entrance)
    if(!door)throw Error('Unknown native Metro owner: '+entrance)
    return door
  })
  return assign(grant.assigned,grant.reviewed,bindNativeStreetDoors(reviewed,doors))
}

/** Identity, not nearest route, a query flag, an object snapshot, a raw
 * label or a stand-in Stage. Station-specific crossing rules still apply. */
export function ownsNativeStreetRenderer(
  portals:StreetPortals|undefined,scene:Scene,data:MetroData,
  door:StreetPortal|undefined,role:NativeStreetRendererRole,
){
  return door?.group.parent===scene&&stagedNativeStreetRenderer(portals,scene,data,door,role)
}

/** Only for assembling a checked Stage fit, before its original room mounts.
 * This alone must never move a player, hand off a session, or render a walk. */
export function stagedNativeStreetRenderer(portals:StreetPortals|undefined,scene:Scene,data:MetroData,
  door:StreetPortal|undefined,role:NativeStreetRendererRole,
){
  if(!portals||!door)return false
  const grant=staged.get(portals)
  if(!grant||grant.scene!==scene||grant.data!==data||door.group.parent!==null&&door.group.parent!==scene)return false
  const exact=grant.assigned.get(door)
  return exact?.role===role&&exact.group===door.group&&exact.contact===door.contact
}
