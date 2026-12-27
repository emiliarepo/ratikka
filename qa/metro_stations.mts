import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Group,Scene} from 'three'
import {record} from '../web/core/rc.js'
import {Ground,hydrate,type Tile} from '../web/town/ground/spatial.js'
import {fitBridges,section} from '../web/town/bridges/index.js'
import {cityFiles} from '../web/stations/metro/admission/release.js'
import {activateReleasedEast,eastAccess,nativeStreetPair} from '../web/stations/metro/admission/contract.js'
import {eastStation} from '../web/stations/metro/admission/geometry.js'
import {bindNativeStreetDoors,nativeStreetAdmission} from '../web/stations/metro/admission/native-activation.js'
import {registerNativeStreetRenderers} from '../web/stations/metro/admission/native-renderer.js'
import {platformFittings} from '../web/stations/metro/admission/platform-fittings.js'
import {prepareSourceEastAccess} from '../web/stations/metro/admission/source-east-atlas.js'
import {wholeMapNativeStreetRelease} from '../web/stations/metro/admission/whole-map-native-roster.js'
import {stationList} from '../web/stations/list.js'
import {createRata} from '../web/stations/rail/index.js'
import type {StationHall,StationRoom} from '../web/stations/room.js'
import {createStations} from '../web/stations/parts/platforms/index.js'
import {fitEastTile} from '../web/stations/metro/admission/masks.js'
import {complete} from '../web/core/works.js'
import {buildScenery,joinStreets} from '../web/stations/room.js'
import {stationRooms} from '../web/stations/parts/access/station-rooms.js'
import {doorWalls,stationModels,streetDoors} from '../web/stations/parts/access/door-walls.js'
import {crossedStreetPortal,StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {archivedFiles,westernTracks} from '../web/scene/west-extension.js'
import {prepareEast} from '../web/scene/east-extension.js'
import {MetroJourney,type DirectionId} from '../web/travel/metro/journey.js'
import {metroService} from '../web/travel/metro/service.js'
import {getOff,type Door,type Point} from './page/metro-walks.mjs'
import {withStationCanvas} from '../tests/fixtures/metro-geometry.mjs'

const appSource='d808e97ba737eedce3c866031d8498053c676ce30ea029ff6f97a90557609bd7'
const revision='2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb'

/** Every station of a staged regional city with its floors and walls, put together in the order of scene/stage.ts.
 * `stage` holds release.json beside city/. The pages stay blank, since nothing is drawn. */
export async function wholeMetro(stage:string,quality:'light'|'high'='light'){
  const bytes=(name:string)=>readFileSync(join(stage,name==='release.json'?'':'city',name))
  const buffer=async(name:string)=>Uint8Array.from(bytes(name)).buffer
  const read=(name:string):unknown=>JSON.parse((name.endsWith('.rc')?gunzipSync(bytes(name)):bytes(name)).toString())
  const release=createHash('sha256').update(bytes('release.json')).digest('hex')
  // Rooms ask for a page long after they are built, so the blank one stays.
  Object.defineProperty(globalThis,'document',{configurable:true,value:withStationCanvas(()=>document)})
  const {regional:terrain}=await cityFiles(release,appSource,buffer)
  if(!terrain)throw Error('Not a regional city: '+stage)
  const files=await archivedFiles(terrain.checked),paths=read('paths.rc'),scene=new Scene()
  if(!record(paths)||!record(paths.routes))throw Error('Invalid paths')
  const bridged=paths as unknown as {bridges:Parameters<typeof fitBridges>[0];routes:Parameters<typeof fitBridges>[1]}
  bridged.bridges=fitBridges(bridged.bridges,bridged.routes)
  const surfaceKeys=new Set(Object.keys(paths.routes)),stamp={revision,appSource}
  const metro=await activateReleasedEast(files),{contract,prepare}=wholeMapNativeStreetRelease
  const admission=nativeStreetAdmission(stamp,nativeStreetPair(metro),contract,metro.stations)
  if(!admission||!prepare)throw Error('Station doors were not admitted')
  const footing=new Ground(terrain.city,paths,section)
  const ready=await prepare({metro,terrain,files,scene,footing,surfaceKeys})
  const native=ready.build(quality,metro.stations,{vuorikatuCover:true},admission)
  if(ready.unavailable.size)throw Error('Closed doors: '+JSON.stringify([...ready.unavailable]))
  const west=await westernTracks(metro,await terrain.checked('matinkyla.json'),await terrain.checked('kivenlahti.json'))
  const {scenery:branch,tracks}=await prepareEast({...metro,...west},'both',footing.meta,terrain.checked,false)
  const portals=new StreetPortals([...bindNativeStreetDoors(admission,native),...branch.doors],
    new Set([...metro.stations.map(s=>s.id),...branch.walks.keys()]),surfaceKeys,
    new Set(admission.filter(d=>d.entry==='exit-only').map(d=>d.entrance)),
    new Set(admission.filter(d=>d.entry==='geometry-only').map(d=>d.entrance)))
  registerNativeStreetRenderers(portals,scene,metro,stamp,contract,new Map(),branch.doors)
  const modules=await Promise.all(stationList.map(({load})=>load())),halls:StationHall[]=[]
  for(const {hall} of modules){
    const made=await hall?.({portals,metro,scene,quality,files,terrain})
    if(made)halls.push(made)
  }
  const eastPrep=await prepareSourceEastAccess(files,metro,scene,terrain),atlas=eastAccess(metro)?.scene(quality)
  if(!eastPrep||!atlas)throw Error('The eastern halls are missing')

  const tiles=new Map<string,Tile>(),ground=new Ground(terrain.city,paths,section)
  const load=(key:string)=>{
    const tile=tiles.get(key)??hydrate(read('tiles/'+key+'.rc'))
    tiles.set(key,tile)
    return tile
  }
  // The stairs of exit J start on the floor of the railway hall.
  ground.rata=createRata(paths,true)??undefined
  const landmarks=new Group(),bridges=new Group()
  scene.add(landmarks,bridges,...portals.components.map(d=>d.group),...halls.flatMap(h=>h.group??[]))
  landmarks.add(atlas.group)
  const parts=new Set([...portals.doors.flatMap(d=>d.parts??[]),...eastPrep.parts])
  const scenery=complete(buildScenery(modules.flatMap(m=>m.scenery??[]),{metro,ground,quality,parts}))
  const sourceEast=eastPrep.mount(atlas,ground,landmarks)
  ground.eastAccess=sourceEast.surface
  for(const {group,room,bridge} of scenery){
    for(const model of [group,room])if(model)landmarks.add(model)
    if(bridge)bridges.add(bridge)
  }
  Object.assign(metro,west,tracks)

  ground.passageContact=(from,x,z)=>portals.pavement(from,x,z)
  ground.passageSurface=portals
  // Some doors, such as Tapiola H, open only once they stand in the city.
  for(const door of portals.doors)door.join?.(portals,scene,metro,{ground,layers:{bridges,landmarks}} as Parameters<NonNullable<typeof door.join>>[3])
  const westRooms:StationRoom[]=[],reader={read:async(key:string)=>load(key)}
  for(const {open} of modules)if(open)
    westRooms.push(await open({stations:metro.stations,quality,ground,reader,suppressed:new Set()}))
  for(const room of westRooms)scene.add(room.group)
  const thresholds=streetDoors(portals,westRooms,sourceEast.gates)
  const models=stationModels({portals,halls,westRooms,scenery,groups:[atlas.group,branch.group]})
  const pavement=ground.passageContact
  doorWalls(ground,thresholds,models)
  const {mappedWalks,openings}=stationRooms(metro.stations,portals,halls,sourceEast.room)
  for(const [id,walk] of branch.walks)mappedWalks.set(id,walk)
  for(const room of westRooms){
    mappedWalks.set(room.station,room.walk)
    openings.set(room.station,room.openings)
  }
  const platforms=createStations(metro.stations.filter(s=>!eastStation(s.id)&&!branch.walks.has(s.id)),
    quality,!!metro.helmakuja,metro.stations,openings,platformFittings(portals,scene,metro,ground))
  const obstacles=[...platforms.obstacles,...[branch,atlas,...scenery].flatMap(place=>place.obstacles??[])]
  const service=metroService(metro),fit=joinStreets(()=>[{fitTile:tile=>portals.fitTile(tile)},eastPrep.street??{},
    ...halls.map(hall=>hall.street??{}),...westRooms.map(room=>room.street)])
  /** Load the streets around these places, as the city does when somebody comes near. */
  async function streets(places:readonly (readonly number[])[],reach=1){
    const keys=new Set(places.flatMap(([x,,z])=>Array.from({length:(2*reach+1)**2},(_,n)=>
      Math.floor(x/192)+n%(2*reach+1)-reach+'_'+(Math.floor(z/192)+Math.floor(n/(2*reach+1))-reach))))
    for(const key of keys)if(ground.keys.has(key)&&!ground.tiles.has(key))
      ground.tiles.set(key,await fit.fitTile(fitEastTile(hydrate(read('tiles/'+key+'.rc')),metro)))
  }
  const journey=()=>new MetroJourney(service,obstacles,(id,direction,foot,to)=>atlas.platform(id,direction,foot,to),mappedWalks)
  const packed=(station:string,entrance:string)=>metro.stations.find(s=>s.id===station)!.entrances
    .filter(e=>e.id===entrance).map(e=>[e.x,e.y,e.z] as Point)
  function doorsAt(station:string):Door[]{
    const doors:Door[]=portals.atStation(station).filter(d=>portals.canExit(d.entrance)).map(d=>({
      entrance:d.entrance,label:d.label,at:[d.threshold.point],outward:d.threshold.outward,
      leaves:(from,to)=>crossedStreetPortal(d.threshold,from,[to.x,to.y,to.z],false)}))
    for(const g of sourceEast.gates)if(g.station===station)doors.push({
      entrance:g.entrance,label:g.label,at:[g.threshold.point],outward:g.threshold.outward,
      leaves:(from,to)=>sourceEast.crossing(from,[to.x,to.y,to.z],false,station)?.id===g.entrance})
    for(const room of westRooms)if(room.station===station)for(const p of room.points)doors.push({
      entrance:p.entrance,label:p.label,at:[[p.x,p.y,p.z] as Point,...packed(station,p.entrance)],outward:p.bearing,
      leaves:(from,to)=>room.crossing(from,to,false)?.id===p.entrance})
    return doors
  }

  const arrive=(station:string,direction:DirectionId,line?:string)=>{
    const j=journey()
    return {j,start:getOff(j,service,station,direction,line)}
  }
  return {release,metro,service,portals,sourceEast,westRooms,thresholds,models,pavement,mappedWalks,ground,streets,read,journey,doorsAt,arrive}
}
