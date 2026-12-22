import {bindNativeStreetDoors,disposeUnadmittedNativeStreet,
  type NativeStreetActivation,type NativeStreetContract,type NativeStreetDoor} from './native-activation.js'
import type {StreetPortal,StreetPortalFactory} from '../../parts/access/street-portal.js'

export interface NativeStreetFactoryGroup {
  readonly name:string
  /** Each group must construct its entire approved leaf set, not a filter. */
  readonly entrances:readonly string[]
  readonly build:StreetPortalFactory
}

/** Purely source-selected, with no location or archive preview flags. */
export function assembleNativeStreetRelease(contract:NativeStreetContract,
  factories:readonly NativeStreetFactoryGroup[]):NativeStreetActivation{
  const claim=new Map(contract.doors.map(door=>[door.entrance,door]))
  if(!claim.size||claim.size!==contract.doors.length)throw Error('Duplicate or empty native Metro street contract')
  const groups=new Set<string>(),parts:{group:NativeStreetFactoryGroup;doors:readonly NativeStreetDoor[]}[]=[]
  for(const group of factories){
    if(!group.name||!group.entrances.length||groups.has(group.name))throw Error('Duplicate or empty native Metro group')
    groups.add(group.name)
    const doors=group.entrances.map(entrance=>{
      const door=claim.get(entrance)
      if(!door)throw Error('Native Metro group claims an unknown or duplicate entrance: '+entrance)
      claim.delete(entrance)
      return door
    })
    parts.push({group,doors})
  }
  if(claim.size)throw Error('Native Metro factories omit reviewed entrances')
  return {
    contract,
    build(quality,stations,artwork,reviewed){
      // A caller may not substitute a similar selection from another review.
      if(reviewed!==contract.doors)throw Error('Wrong native Metro release selection')
      const assembled:StreetPortal[]=[],owners=new Set<StreetPortal['group']>()
      try{
        for(const {group,doors} of parts){
          const generated=group.build(quality,stations,artwork)
          assembled.push(...generated)
          bindNativeStreetDoors(doors,generated)
          const family=new Set(generated.map(portal=>portal.group))
          if([...family].some(object=>owners.has(object)))throw Error('Two native Metro factories claimed one component')
          family.forEach(object=>owners.add(object))
        }
        return assembled
      }catch(error){
        disposeUnadmittedNativeStreet(assembled)
        throw error
      }
    },
  }
}
