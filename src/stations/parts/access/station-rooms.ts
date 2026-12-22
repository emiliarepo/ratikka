import type {Plane} from 'three'
import {centralBankContains,centralBankCuts,centralLiftCuts,centralBankStation,type createMappedCentralBank} from '../../metro/central/mapped-bank.js'
import {tapiolaH} from '../../metro/tapiola/h-route.js'
import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import type {Station} from '../platforms/frame.js'
import {stationWalk,type StreetPortals} from './street-portal.js'

export function stationRooms(stations:readonly Station[],portals:StreetPortals|undefined,
    bank:ReturnType<typeof createMappedCentralBank>|undefined,easternRoom?:(id:string)=>MappedStationWalk|undefined){
  const mappedWalks=new Map<string,MappedStationWalk>(),openings=new Map<string,Plane[][]>()
  if(bank)openings.set(centralBankStation,[...centralBankCuts(bank.through),...bank.through?centralLiftCuts():[]])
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
    const core=station.id===centralBankStation?bank:undefined
    const walk=stationWalk(doors,core&&{contact:core.contact,contains:centralBankContains})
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
