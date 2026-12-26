import type {StationHall,Trunk} from '../../room.js'
import {compassTiles} from './kompass-finish.js'
import {centralBankHead,centralBankContains,centralBankCuts,centralBankStation,centralLiftCuts,createMappedCentralBank} from './mapped-bank.js'
import {kaivotaloDoorId} from './kaivotalo-access.js'
import {centralPavilionDoors,centralStreetDoor} from './street-runtime.js'

export function bankHall(bank:ReturnType<typeof createMappedCentralBank>):StationHall{
  return {station:centralBankStation,group:bank.group,
    mirror:{centre:centralBankHead,radius:25,tiles:compassTiles},
    walk:{contact:bank.contact,contains:centralBankContains},
    openings:[...centralBankCuts(bank.through),...bank.through?centralLiftCuts():[]],update:bank.update}
}

/** The compass level, with the long escalators that every street door leads to. */
export function hall({portals,quality}:Trunk){
  const doors=new Set(portals.atStation(centralBankStation).map(d=>d.entrance))
  if(!doors.size)return
  const sides=new Set([...doors.has(centralStreetDoor)?['A'] as const:[],...doors.has(kaivotaloDoorId)?['B'] as const:[]])
  return bankHall(createMappedCentralBank(quality,true,sides,doors.has(centralPavilionDoors.K)))
}
