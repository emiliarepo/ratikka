import assert from 'node:assert/strict'
import {Group,Scene} from 'three'
import {record} from '../../web/core/rc.js'
import {Ground} from '../../web/town/ground/spatial.js'
import {section} from '../../web/town/bridges/index.js'
import {cityFiles} from '../../web/stations/metro/admission/release.js'
import {activateReleasedEast,eastAccess,nativeStreetPair} from '../../web/stations/metro/admission/contract.js'
import {eastStation} from '../../web/stations/metro/admission/geometry.js'
import {bindNativeStreetDoors,nativeStreetAdmission} from '../../web/stations/metro/admission/native-activation.js'
import {wholeMapNativeStreetRelease} from '../../web/stations/metro/admission/whole-map-native-roster.js'
import {stationRooms} from '../../web/stations/parts/access/station-rooms.js'
import {StreetPortals} from '../../web/stations/parts/access/street-portal.js'
import {createMappedCentralBank} from '../../web/stations/metro/central/mapped-bank.js'
import {bankHall} from '../../web/stations/metro/central/hall.js'
import {archivedFiles,westernTracks} from '../../web/scene/west-extension.js'
import {prepareEast} from '../../web/scene/east-extension.js'
import {createStations} from '../../web/stations/parts/platforms/index.js'
import {createBores} from '../../web/stations/tunnel/index.js'
import {createKalasatama} from '../../web/stations/metro/kalasatama/index.js'
import {createKulosaari} from '../../web/stations/metro/kulosaari/index.js'
import {stationList} from '../../web/stations/list.js'
import {wholeBore} from './metro-bore.mjs'
import {buffer,read,readTile,release,TilesOnDemand} from './baseline.mjs'

// The producer named in the public page, and the archived trunk in every regional city.
const appSource='d808e97ba737eedce3c866031d8498053c676ce30ea029ff6f97a90557609bd7'
const revision='2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb'

/** Build every station room the way scene/stage.ts does, without a renderer. */
export async function metroRooms(quality:'light'|'high'){
  const {regional:terrain}=await cityFiles(release!,appSource,buffer)
  assert.ok(terrain)
  const files=await archivedFiles(terrain.checked),paths=read('paths.rc'),scene=new Scene()
  assert.ok(record(paths)&&record(paths.routes))
  const surfaceKeys=new Set(Object.keys(paths.routes)),rooms=new Map<string,Group>()
  const add=(name:string,group:Group)=>{
    assert.ok(!rooms.has(name),name)
    rooms.set(name,group)
  }
  const metro=await activateReleasedEast(files),{contract,prepare}=wholeMapNativeStreetRelease
  const admission=nativeStreetAdmission({revision,appSource},nativeStreetPair(metro),contract,metro.stations)
  assert.ok(admission&&prepare)
  const ground=new Ground(terrain.city,paths,section)
  const ready=await prepare({metro,terrain,files,scene,footing:ground,surfaceKeys})
  const native=ready.build(quality,metro.stations,{vuorikatuCover:true},admission)
  assert.deepEqual([...ready.unavailable],[])
  ground.tiles=new TilesOnDemand(ground.keys)
  const west=await westernTracks(metro,await terrain.checked('matinkyla.json'),await terrain.checked('kivenlahti.json'))
  const {scenery,tracks}=await prepareEast({...metro,...west},'both',ground.meta,terrain.checked,false)
  const portals=new StreetPortals([...bindNativeStreetDoors(admission,native),...scenery.doors],
    new Set(tracks.stations.map(s=>s.id)),surfaceKeys)
  for(const door of portals.components)add('door '+door.station+' '+door.entrance,door.group)
  add('eastern branches',scenery.group)
  const atlas=eastAccess(metro)
  assert.ok(atlas)
  add('eastern halls',atlas.scene(quality).group)
  add('eastern lining',atlas.lining().group)
  add('Kalasatama',createKalasatama(quality,true,true).group)
  add('Kulosaari',createKulosaari(metro.stations.find(s=>s.id==='1000108')!,quality,true).group)
  Object.assign(metro,west,tracks)

  const {stations}=metro,suppressed=new Set<string>(),reader={read:async(key:string)=>readTile(key)}
  for(const {id,load} of stationList){
    const room=await (await load()).open?.({stations,quality,ground,reader,suppressed})
    if(room)add('west '+stations.find(s=>s.id===id)!.fi,room.group)
  }

  const bank=createMappedCentralBank(quality,true,new Set(['A','B'] as const),true)
  add('Central bank',bank.group)
  const {openings}=stationRooms(stations,portals,[bankHall(bank)])
  const halls=createStations(stations.filter(s=>!eastStation(s.id)&&!scenery.walks.has(s.id)),
    quality,!!metro.helmakuja,stations,openings,{aaltoA:true,aaltoB:true})
  for(const hall of halls.group.children)add('platform '+hall.name,hall as Group)
  add('tunnels',wholeBore(createBores(metro,quality)))
  return {rooms,metro,doors:portals.components}
}
