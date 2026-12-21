import type {Scene} from 'three'
import type {MetroData} from '../data.js'
import {nativeStreetPair} from '../east-access/contract.js'
import {bindNativeStreetDoors,nativeStreetAdmission,
  type NativeStreetContract,type NativeStreetRendererRole} from './native-activation.js'
import type {StreetPortal,StreetPortals} from './street-portal.js'

interface Assignment {
  readonly role:NativeStreetRendererRole
  readonly group:StreetPortal['group']
  readonly contact:StreetPortal['contact']
}
interface StreetRendererOwners {
  readonly scene:Scene
  readonly data:MetroData
  readonly assigned:WeakMap<StreetPortal,Assignment>
}
const staged=new WeakMap<StreetPortals,StreetRendererOwners>()

/** Called by the public Stage branch after its exact factory is checked.
 * QA probes never obtain these capabilities, even when running the same
 * geometry in a loopback test. No use is allowed before the real mount. */
export function registerNativeStreetRenderers(
  portals:StreetPortals,scene:Scene,data:MetroData,
  location:Pick<Location,'hostname'|'search'>,
  stamped:Parameters<typeof nativeStreetAdmission>[1],contract:NativeStreetContract|undefined,
  unavailable:ReadonlyMap<string,string>=new Map(),
  branch:readonly StreetPortal[]=[],
){
  if(staged.has(portals))throw Error('A native Metro registry cannot be rebound')
  const admission=nativeStreetAdmission(location,stamped,nativeStreetPair(data),contract,data.stations)
  if(admission.mode!=='public')return 0
  const declared=new Set(admission.doors.map(d=>d.entrance))
  if([...unavailable].some(([id,why])=>!declared.has(id)||!why))throw Error('Unknown held native Metro owner')
  const native=portals.doors.filter(d=>!branch.includes(d))
  const doors=bindNativeStreetDoors(admission.doors.filter(d=>!unavailable.has(d.entrance)),native)
  const reviewed=new Map(admission.doors.map(d=>[d.entrance,d.renderer]))
  const assigned=new WeakMap<StreetPortal,Assignment>()
  let count=0
  for(const door of doors){
    const role=reviewed.get(door.entrance)
    if(role){
      assigned.set(door,{role,group:door.group,contact:door.contact})
      count++
    }
  }
  if(count)staged.set(portals,{scene,data,assigned})
  return count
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
