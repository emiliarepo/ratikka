import type {Plane} from 'three'
import type {StationHall} from '../../room.js'
import {tapiolaH} from '../../metro/tapiola/h-route.js'
import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import type {Station} from '../platforms/frame.js'
import {stationWalk,type StreetPortals} from './street-portal.js'

export function stationRooms(stations:readonly Station[],portals:StreetPortals|undefined,
    halls:readonly StationHall[],easternRoom?:(id:string)=>MappedStationWalk|undefined){
  const mappedWalks=new Map<string,MappedStationWalk>(),openings=new Map<string,Plane[][]>()
  for(const hall of halls)if(hall.openings)openings.set(hall.station,[...hall.openings])
  for(const station of stations){
    const eastRoom=easternRoom?.(station.id)
    if(eastRoom){
      mappedWalks.set(station.id,eastRoom)
      continue
    }
    const doors=portals?.componentsAt(station.id).filter(d=>{
      if(d.entrance!==tapiolaH)return true
      return portals.atStation(station.id).some(other=>other!==d&&other.group===d.group)
    })??[]
    const walk=stationWalk(doors,halls.find(hall=>hall.station===station.id)?.walk)
    if(walk)mappedWalks.set(station.id,walk)
    for(const door of [...doors].reverse()){
      const extra=door.additionalStationRoomCuts?.()??[]
      if(door.stationRoomCut||extra.length){
        const cuts=openings.get(station.id)??[]
        if(door.stationRoomCut)cuts.push(door.stationRoomCut())
        openings.set(station.id,[...cuts,...extra])
      }
    }
  }
  return {mappedWalks,openings}
}
