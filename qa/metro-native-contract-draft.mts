import {bindNativeStreetDoors,disposeUnadmittedNativeStreet,
  type NativeStreetContract,type NativeStreetDoor,type NativeStreetOwner,type NativeStreetRendererRole,type NativeStreetWorld} from '../web/stations/metro/admission/native-activation.js'
import type {NativeStreetFactoryGroup} from '../web/stations/metro/admission/native-release-factory.js'
import type {StreetPortal,StreetPortalFactory} from '../web/stations/parts/access/street-portal.js'

export interface PhysicalReviewInput {
  readonly entrance:string
  readonly station:string
  readonly label:string
  readonly owner:NativeStreetOwner
  readonly renderer?:NativeStreetRendererRole
}

/**
 * Record exact coordinates/owner lists from real generated portal geometry in
 * both graphics tiers. No physical proof or publication authority is minted.
 * Keep the output private until the selected groups have independent evidence.
 */
export function draftNativeStreetContract(world:NativeStreetWorld,knownLeaves:readonly PhysicalReviewInput[],
  factories:readonly NativeStreetFactoryGroup[],stations:Parameters<StreetPortalFactory>[1],
  artwork:Parameters<StreetPortalFactory>[2]){
  if(!knownLeaves.length||!factories.length||!Object.values(world).every(h=>/^[0-9a-f]{64}$/.test(h)))
    throw Error('The narrowed geometry draft needs an exact world and physical leaves')
  const known=new Map(knownLeaves.map(leaf=>[leaf.entrance,leaf]))
  if(known.size!==knownLeaves.length)throw Error('Duplicate physical review input')
  const high:StreetPortal[]=[],light:StreetPortal[]=[],doors:NativeStreetDoor[]=[]
  try{
    for(const group of factories){
      const a=group.build('high',stations,artwork)
      high.push(...a)
      const b=group.build('light',stations,artwork)
      light.push(...b)
      const part=a.map(door=>{
        const expected=known.get(door.entrance)
        if(!expected||expected.station!==door.station||expected.label!==door.label||!group.entrances.includes(door.entrance))
          throw Error('Factory returned an unreviewed physical leaf: '+door.entrance)
        const owners=stations.flatMap(s=>s.entrances.filter(e=>e.id===door.entrance).map(()=>s.id))
        if(expected.owner.kind==='packed'?(owners.length!==1||owners[0]!==door.station||expected.owner.packedId!==door.entrance):owners.length>0)
          throw Error('Wrong packed ownership for physical leaf: '+door.entrance)
        known.delete(door.entrance)
        const leaf:NativeStreetDoor={...expected,surfaceKey:door.surfaceKey,threshold:{
          point:[...door.threshold.point],outward:door.threshold.outward,halfWidth:door.threshold.halfWidth,
        },
          ...(door.replaces?.length?{replaces:[...door.replaces].sort()}:{}),
          ...(door.supersedes?.length?{supersedes:[...door.supersedes].sort()}:{}),
        }
        return leaf
      })
      if(part.length!==new Set(group.entrances).size||part.length!==group.entrances.length)
        throw Error('Factory omitted registered physical leaves')
      bindNativeStreetDoors(part,b)
      doors.push(...part)
    }
    if(known.size)throw Error('A reviewed leaf was omitted from all factory groups')
    doors.sort((a,b)=>a.entrance.localeCompare(b.entrance,'en'))
    const contract:NativeStreetContract={schema:'ratikka:native-street-contract:v1',world:{...world},doors}
    return {reviewState:'draft-only' as const,contract}
  }finally{
    disposeUnadmittedNativeStreet([...high,...light])
  }
}
