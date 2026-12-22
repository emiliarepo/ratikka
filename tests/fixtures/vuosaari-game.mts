import type {MetroData} from '../../web/travel/metro/data.js'
import {ITAKESKUS,itisDeckAt} from '../../web/stations/metro/itakeskus/layout.js'
import {itisPlatformObstacles} from '../../web/stations/metro/itakeskus/platform.js'
import {MetroJourney} from '../../web/travel/metro/journey.js'
import {metroService} from '../../web/travel/metro/service.js'
import {vuosaariWalks} from '../../web/stations/metro/vuosaari/game.js'

export function branchGame(data:MetroData){
  const service=metroService(data)
  const {layouts,mapped,obstacles}=vuosaariWalks(service.stations.slice(1))
  const journey=new MetroJourney(service,[...itisPlatformObstacles(),...obstacles],
    (id,deck,at,to)=>id===ITAKESKUS&&itisDeckAt(at)===deck&&(!to||itisDeckAt(to)===deck),mapped)
  return {journey,layouts}
}
