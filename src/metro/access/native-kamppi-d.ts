import type {CentralAreaFactory} from './native-central-area.js'
import type {NativeStreetDoor} from './native-activation.js'
import {ownsNativeStreetRenderer,stagedNativeStreetRenderer} from './native-renderer.js'
import {createKamppiEastStreet,kamppiD,kamppiStation} from '../kamppi/east-street.js'
import {nightDoor} from '../kamppi/pavilion.js'
import {atNarinkka,nightId} from '../kamppi/east-fit.js'
import {kamppiWestDoors,kamppiThreshold} from '../kamppi/west-fit.js'
import {createKamppiWestStreet} from '../kamppi/west-street.js'
import type {NativeStreetFactoryGroup} from './native-release-factory.js'

export function makeKamppiPublicD():CentralAreaFactory{
  const role='kamppi-east-depth'
  const door:NativeStreetDoor={station:kamppiStation,surfaceKey:'7-0',entrance:kamppiD,label:'D',
    threshold:{point:[-659.3271557681882,10.335,31.880993210246487],outward:.9769319620532637,halfWidth:1.96},
    owner:{kind:'packed',packedId:kamppiD},renderer:role}
  const night:NativeStreetDoor={station:kamppiStation,surfaceKey:'7-0',entrance:nightId,label:'Narinkka 1',
    threshold:nightDoor,replaces:['b831733'],renderer:role,owner:{kind:'world'}}
  const fitted=(portal:Parameters<typeof ownsNativeStreetRenderer>[3])=>
    !!portal&&atNarinkka(portal.entrance)&&portal.station===kamppiStation&&!!portal.contact.advanceSupport&&!!portal.additionalStationRoomCuts
  return {name:'kamppi-narinkka-d',doors:[door,night],entrances:[kamppiD,nightId],
    build(quality,stations){
      const station=stations.find(s=>s.id===kamppiStation)
      if(!station)throw Error('Kamppi D needs the exact retained eastern bank')
      return createKamppiEastStreet(quality,station,true)
    },
    staged(registry,scene,data){
      const portal=registry?.atStation(kamppiStation).find(p=>p.entrance===kamppiD)
      if(fitted(portal)&&stagedNativeStreetRenderer(registry,scene,data,portal,role))return portal
    },
    mounted(registry,scene,data,portal){
      return fitted(portal)&&registry.canEnter(portal.entrance)&&registry.atStation(kamppiStation).includes(portal)&&
        ownsNativeStreetRenderer(registry,scene,data,portal,role)
    }}
}

export const kamppiWestPublic:NativeStreetFactoryGroup & {doors:readonly NativeStreetDoor[]}={
  name:'kamppi-health-centre',entrances:kamppiWestDoors.map(d=>d.id),
  doors:kamppiWestDoors.map(d=>({
    station:kamppiStation,surfaceKey:'7-0',entrance:d.id,label:d.label,
    threshold:kamppiThreshold(d),renderer:'kamppi-west-depth',
    owner:d.label==='A'?{kind:'packed',packedId:d.id}:{kind:'world'},
  })),
  build(quality,stations){
    const station=stations.find(s=>s.id===kamppiStation)
    if(!station)throw Error('Missing Kamppi west island')
    return createKamppiWestStreet(quality,station,true)
  },
}
