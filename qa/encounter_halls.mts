// The floors of the Metro halls, built the way scene/stage.ts builds them but without a renderer.
import {createHash} from 'node:crypto'
import {readFileSync,realpathSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Group,Scene} from 'three'
import {record} from '../web/core/rc.js'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'
import {places} from '../web/life/metro-crowd/places.js'
import {archivedFiles} from '../web/scene/west-extension.js'
import type {StationHall} from '../web/stations/room.js'
import {stationList} from '../web/stations/list.js'
import {bindNativeStreetDoors,nativeStreetAdmission} from '../web/stations/metro/admission/native-activation.js'
import {activateReleasedEast,eastAccess,nativeStreetPair} from '../web/stations/metro/admission/contract.js'
import {cityFiles} from '../web/stations/metro/admission/release.js'
import {prepareSourceEastAccess} from '../web/stations/metro/admission/source-east-atlas.js'
import {wholeMapNativeStreetRelease} from '../web/stations/metro/admission/whole-map-native-roster.js'
import {stationRooms} from '../web/stations/parts/access/station-rooms.js'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {stationStep} from '../web/stations/parts/access/walk-surface.js'
import {withStationCanvas} from '../tests/fixtures/metro-geometry.mjs'

const appSource='d808e97ba737eedce3c866031d8498053c676ce30ea029ff6f97a90557609bd7'
const revision='2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb'
type Point=readonly [number,number,number]

/** The stations, and how many metres somebody can walk away from a point in a hall, up to 3. */
export async function openHalls(folder:string){
  const was=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:withStationCanvas(()=>document)})
  try{
    const root=realpathSync(folder),bytes=(name:string)=>readFileSync(name==='release.json'?join(dirname(root),name):join(root,name))
    const release=createHash('sha256').update(bytes('release.json')).digest('hex')
    const {regional:terrain}=await cityFiles(release,appSource,async name=>Uint8Array.from(bytes(name)).buffer)
    if(!terrain)throw Error('The halls need the regional city')
    const files=await archivedFiles(terrain.checked),paths:unknown=JSON.parse(gunzipSync(bytes('paths.rc')).toString()),scene=new Scene()
    if(!record(paths)||!record(paths.routes))throw Error('Invalid paths.rc')
    const surfaceKeys=new Set(Object.keys(paths.routes)),metro=await activateReleasedEast(files),{contract,prepare}=wholeMapNativeStreetRelease
    const admission=nativeStreetAdmission({revision,appSource},nativeStreetPair(metro),contract,metro.stations)
    if(!admission||!prepare)throw Error('The station doors do not fit this city')
    const ground=new Ground(terrain.city as ConstructorParameters<typeof Ground>[0],paths as unknown as ConstructorParameters<typeof Ground>[1],section)
    const ready=await prepare({metro,terrain,files,scene,footing:ground,surfaceKeys}),native=ready.build('light',metro.stations,{vuorikatuCover:true},admission)
    const portals=new StreetPortals(bindNativeStreetDoors(admission,native),new Set(metro.stations.map(s=>s.id)),surfaceKeys)
    const halls:StationHall[]=[]
    for(const {id,load} of stationList)if(places.some(p=>p.station===id)){
      const made=await (await load()).hall?.({portals,metro,scene,quality:'light',files,terrain})
      if(made)halls.push(made)
    }
    const east=await prepareSourceEastAccess(files,metro,scene,terrain),atlas=eastAccess(metro)?.scene('light'),landmarks=new Group()
    if(!east||!atlas)throw Error('The eastern halls do not fit this city')
    scene.add(landmarks.add(atlas.group))
    const mounted=east.mount(atlas,ground,landmarks)
    ground.eastAccess=mounted.surface
    const {mappedWalks}=stationRooms(metro.stations,portals,halls,mounted.room)
    const market=portals.streetConcourse
    function free(station:string,[x,y,z]:Point){
      const contact=mappedWalks.get(station)?.contact,floor=contact?.floor([x,y,z],x,z)
      const inMarket=station==='1000105'?market?.streetSurface(x,z,y):undefined
      if(market&&inMarket&&!inMarket.blocked&&Math.abs(inMarket.y-y)<.1){
        let far=0
        for(let i=0;i<16&&far<2;i++){
          let d=0
          for(;d<3;d+=.1){const s=market.streetSurface(x+(d+.1)*Math.sin(i*Math.PI/8),z+(d+.1)*Math.cos(i*Math.PI/8),y);if(!s||s.blocked)break}
          far=Math.max(far,d)
        }
        return far
      }
      if(!contact||floor===undefined||Math.abs(floor-y)>.1)return
      let far=0
      for(let i=0;i<16&&far<2;i++){
        const p={x,y:floor,z,bearing:0,pitch:0},dx=.05*Math.sin(i*Math.PI/8),dz=.05*Math.cos(i*Math.PI/8)
        let d=0
        for(;d<3;d+=.05){const to=stationStep(contact,p,p.x+dx,p.z+dz);if(!to)break;[p.x,p.y,p.z]=to}
        far=Math.max(far,d)
      }
      return far
    }
    return {stations:metro.stations,free}
  }finally{
    if(was)Object.defineProperty(globalThis,'document',was)
    else Reflect.deleteProperty(globalThis,'document')
  }
}
