import type {Obstacle} from '../stations/frame.js'
import type {MetroData} from '../data.js'
import {ITAKESKUS,itisDeckAt} from '../itakeskus/layout.js'
import {itisPlatformObstacles} from '../itakeskus/platform.js'
import {MetroJourney} from '../journey.js'
import {metroService} from '../service.js'
import {layout} from './layout.js'
import {walk} from './walk.js'

export function vuosaariWalks(stations:MetroData['stations']){
  const layouts=stations.map(layout)
  const mapped=new Map(layouts.map(l=>[l.station.id,walk(l)]))
  const obstacles:Obstacle[]=[]
  for(const l of layouts)for(const item of l.furniture){
    for(const u of item.seat?[-.82,0,.82]:[0]){
      const [x,,z]=l.world([item.x+u,0,0])
      obstacles.push({x,z,radius:item.seat?.52:.36,stationId:l.station.id})
    }
  }
  return {layouts,mapped,obstacles}
}

export function branchGame(data:MetroData){
  const service=metroService(data)
  const {layouts,mapped,obstacles}=vuosaariWalks(service.stations.slice(1))
  const journey=new MetroJourney(service,[...itisPlatformObstacles(),...obstacles],{
    pack:'vuosaari-local',
    supports:()=>false,
    platform:(id,deck,at,to)=>id===ITAKESKUS&&itisDeckAt(at)===deck&&(!to||itisDeckAt(to)===deck),
  },mapped)
  return {journey,layouts}
}
