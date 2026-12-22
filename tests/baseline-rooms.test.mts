import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Scene} from 'three'
import {record} from '../web/core/rc.js'
import {Ground} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'
import {cityFiles} from '../web/stations/metro/admission/release.js'
import {activateReleasedEast,eastAccess,nativeStreetPair} from '../web/stations/metro/admission/contract.js'
import {eastStation} from '../web/stations/metro/admission/geometry.js'
import {bindNativeStreetDoors,nativeStreetAdmission} from '../web/stations/metro/admission/native-activation.js'
import {wholeMapNativeStreetRelease} from '../web/stations/metro/admission/whole-map-native-roster.js'
import {stationRooms} from '../web/stations/parts/access/station-rooms.js'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {createMappedCentralBank} from '../web/stations/metro/central/mapped-bank.js'
import {archivedFiles,westernTracks} from '../web/scene/west-extension.js'
import {prepareEast} from '../web/scene/east-extension.js'
import {createStations} from '../web/stations/parts/platforms/index.js'
import {createBores} from '../web/stations/tunnel/index.js'
import {createKalasatama} from '../web/stations/metro/kalasatama/index.js'
import {createKulosaari} from '../web/stations/metro/kulosaari/index.js'
import {registeredWestHall} from '../web/stations/metro/urheilupuisto/index.js'
import {matinkylaRoom} from '../web/stations/metro/matinkyla/room.js'
import {westHall} from '../web/stations/metro/niittykumpu/room.js'
import {finnooTerrainRoom} from '../web/stations/metro/finnoo/west.js'
import {kaitaaTerrainRoom} from '../web/stations/metro/kaitaa/access.js'
import {soukkaTerrainRoom} from '../web/stations/metro/soukka/access.js'
import {espoonlahtiTerrainRoom} from '../web/stations/metro/espoonlahti/access.js'
import {kivenlahtiStreet} from '../web/stations/metro/kivenlahti/access.js'
import {createRata} from '../web/stations/rail/index.js'
import {wholeBore} from './fixtures/metro-bore.mjs'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'
import {buffer,compare,digest,read,readTile,release,shape,skip,TilesOnDemand} from './fixtures/baseline.mjs'

// The producer named in the public page, and the archived trunk in every regional city.
const appSource='d808e97ba737eedce3c866031d8498053c676ce30ea029ff6f97a90557609bd7'
const revision='2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb'

/** Build every station room the way scene/stage.ts does, without a renderer. */
async function rooms(quality:'light'|'high'){
  const {regional:terrain}=await cityFiles(release!,appSource,buffer)
  assert.ok(terrain)
  const files=await archivedFiles(terrain.checked),paths=read('paths.rc'),scene=new Scene()
  assert.ok(record(paths)&&record(paths.routes))
  const surfaceKeys=new Set(Object.keys(paths.routes)),results:Record<string,string>={}
  const add=(name:string,group:Group)=>{
    assert.ok(!(quality+' '+name in results),name)
    results[quality+' '+name]=shape(group)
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

  const {stations}=metro,city={ground,reader:{read:async(key:string)=>readTile(key)},suppressed:new Set<string>()}
  const kaitaa=await kaitaaTerrainRoom(stations,quality,city),espoo=await espoonlahtiTerrainRoom(stations,quality,city)
  const kiven=await kivenlahtiStreet(stations,quality,readTile('-90_8'))
  for(const [name,room] of Object.entries({
    Urheilupuisto:registeredWestHall(stations,quality,ground),Matinkylä:matinkylaRoom(stations,quality),
    Niittykumpu:westHall(stations,quality,ground),Finnoo:await finnooTerrainRoom(stations,quality,city),
    Kaitaa:kaitaa.room,Soukka:await soukkaTerrainRoom(stations,quality,city),Espoonlahti:espoo.room,Kivenlahti:kiven.room,
  })){
    assert.ok(room?.group,name)
    add('west '+name,room.group)
  }

  const bank=createMappedCentralBank(quality,true,new Set(['A','B'] as const),true)
  add('Central bank',bank.group)
  const {openings}=stationRooms(stations,portals,bank)
  const halls=createStations(stations.filter(s=>!eastStation(s.id)&&!scenery.walks.has(s.id)),
    quality,!!metro.helmakuja,stations,openings,true,undefined,true)
  for(const hall of halls.group.children)add('platform '+hall.name,hall as Group)
  add('tunnels',wholeBore(createBores(metro.directions,stations,quality,metro.tapiolaPocket)))
  return results
}

for(const quality of ['light','high'] as const)
  test('every station room keeps its shape at '+quality+' quality',{skip},async()=>{
    const was=Object.getOwnPropertyDescriptor(globalThis,'document')
    Object.defineProperty(globalThis,'document',{configurable:true,value:withStationCanvas(()=>document)})
    try{compare('rooms-'+quality,await rooms(quality))}
    finally{
      if(was)Object.defineProperty(globalThis,'document',was)
      else Reflect.deleteProperty(globalThis,'document')
    }
  })

test('every commuter train station and track keeps its shape',{skip},()=>{
  const rata=withStationCanvas(()=>createRata(read('paths.rc')))
  assert.ok(rata)
  const parts=new Map<string,string[]>()
  for(const part of rata.group.children){
    const rows=parts.get(part.name)??[]
    parts.set(part.name,rows)
    rows.push(shape(part))
  }
  compare('rata',Object.fromEntries([...parts].map(([name,rows])=>[name,rows.length+' '+digest(rows.sort())])))
})
