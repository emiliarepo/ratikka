import type {Obstacle} from '../stations/frame.js'
import type {MetroData} from '../data.js'
import {ITAKESKUS,itisDeckAt} from '../itakeskus/layout.js'
import {itisPlatformObstacles} from '../itakeskus/platform.js'
import {MetroJourney} from '../journey.js'
import {metroService} from '../service.js'
import {footprint} from '../access/footprint.js'
import type {StreetPortal} from '../access/street-portal.js'
import {layout,type Layout} from './layout.js'
import {walk} from './walk.js'

// The regional portals share the station walk and its scenery overrides.
function scenery({station,world,ends,approach}:Layout):Pick<StreetPortal,'replaces'|'seaCut'>{
  if(station.id==='1000116')return {replaces:['bw34843869','bw907718649','bw907718650',...approach.replaces]}
  if(station.id==='1000117')return {replaces:['bw368141384','bw95716749',...approach.replaces]}
  const corner=(u:number,v:number):[number,number]=>{
    const [x,,z]=world([u,0,v])
    return [x,z]
  }
  const west=ends[0].end,east=ends[1].end
  const rim=[corner(west,-10),corner(east,-10),corner(east,10),corner(west,10)]
  return {replaces:['bw35739018','bw35739016',...approach.replaces],seaCut:footprint([rim],-1,1).water}
}

export function vuosaariWalks(stations:MetroData['stations']){
  const layouts=stations.map(layout)
  const mapped=new Map(layouts.map(l=>[l.station.id,{...walk(l),...scenery(l)}]))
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
