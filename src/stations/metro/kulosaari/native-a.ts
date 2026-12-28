import {Group,type Scene} from 'three'
import {hydrate,localSurface,SIZE,type Ground,type Tile} from '../../../town/ground/spatial.js'
import type {MetroData} from '../../../travel/metro/data.js'
import {decodeEastAsset,nativeStreetPair} from '../admission/contract.js'
import {releasedEast,releaseHash,type MetroReleaseFiles,type RegionalTerrain} from '../admission/release.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import type {StreetPortal,StreetPortals} from '../../parts/access/street-portal.js'
import type {NativeStreetDoor} from '../admission/native-activation.js'
import {ownsNativeStreetRenderer} from '../admission/native-renderer.js'
import type {NativeStreetFactoryGroup} from '../admission/native-release-factory.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import {stationFrame,type Point,type Station} from '../../parts/platforms/frame.js'
import {nativeUnderpass,gradePrototype,gradedTrack,fitted,doorway,sl,transom,corridorLimits} from './native-underpass.js'
import {nativeALobby,lobbyLocal,lobbyWorld,lobbyAxis,plan} from './native-lobby.js'
import {kulosaariA as A} from './source-plan.js'

export const kuloTiles={
  'tiles/17_-11.rc':'b6b27ceb55ff9d2b7ea9646141d44cf1ce2b11fd4674b897425c46dd44252784',
  'tiles/17_-12.rc':'05082c072f497e33ace2c72f7edefd5a02da23a7a38004d7de5ec4bad86ebfd7',
} as const
const pathsHash='4d35b6e8b6aa869c3782c155f6db3dbb1e8dc3012f0245c6add3669900feb9e1'
const trafficHash='69341ed468368c7f9f218dbb855dbd7b8e763c19931611a18a04bc5b5da9ced0'
function hasExactKulosaariSource(data:MetroData,release:MetroReleaseFiles){
  const pair=nativeStreetPair(data)
  return !!pair&&pair.appSource===release.appSource&&pair.revision===release.revision&&
     pair.companion===release.hashMap['metro-world.rc']&&
     pair.world.metro===releasedEast.metro&&pair.world.manifest===releasedEast.manifest&&
     pair.world.inventory===releasedEast.world&&pair.world.fit===releasedEast.branchFit&&
     release.hashMap['paths.rc']===pathsHash&&release.hashMap['traffic.rc']===trafficHash&&
     Object.entries(kuloTiles).every(([k,v])=>release.hashMap[k]===v)
}
function prism(a:number,b:number,l:number,r:number,y:readonly [number,number]){
  const corners=[[a,l],[a,r],[b,r],[b,l]].map(([s,d])=>{
    const [x,,z]=lobbyWorld([s,0,d]);return [x,z] as const
  })
  return {vertices:corners,y}
}
export function fitKulosaariShell(tile:Tile){
  return cutStreetShell(tile,{
    owner:A.renderedShell,tile:'17_-11',sourceFaces:12,
    sourceSha256:'958a0b643b98725ef732492749f9da607ca4f96c90211d647705a6e1a363a6c9',
    prisms:[
      prism(plan.lightwell,plan.toe,-2.21,2.77,[11.76,11.90]),
      prism(plan.toe,plan.liftFront,1.08,2.77,[11.76,11.90]),
      prism(plan.toe-.08,plan.head+.04,-2.21,1.14,[11.76,11.90]),
      prism(plan.liftFront-.075,plan.liftBack+.075,plan.liftD-.89,plan.liftD+.89,[11.76,11.90]),
      prism(plan.upperDoor-.15,plan.upperDoor+.43,-2.24,2.77,[fitted.deck-.012,fitted.deck+2.88]),
    ],
    faceIds:[4,5,8,9],
  })
}
function fitBallast(tile:Tile,island:ReturnType<typeof stationFrame>){
  if((tile.i!==17&&tile.i!==18)||(tile.k!==-11&&tile.k!==-12))return tile
  const [x0,,z0]=island.world([0,0,0]),[x1,,z1]=island.world([1,0,0]),u=x1-x0,v=z1-z0
  // The metre grid interpolates across the sleeper ends. Leave 5 cm below the 14 cm ballast.
  const bed=Math.floor((fitted.rail-.14-.05)*100)
  let heights:Tile['h']|undefined
  for(let i=0;i<tile.h.length;i++){
    if(tile.h[i]<=bed)continue
    const x=tile.x+i%(SIZE+1),z=tile.z+Math.floor(i/(SIZE+1))
    const s=(x-x0)*u+(z-z0)*v,d=Math.abs((z-z0)*u-(x-x0)*v)
    const edge=Math.min(s+2,island.length+2-s,d-1.85,7.53-d)
    if(edge<=0||localSurface(tile,x,z).id!==0)continue
    heights??=tile.h.slice()
    heights[i]=Math.round(tile.h[i]-(tile.h[i]-bed)*Math.min(1,edge/.64))
  }
  return heights?{...tile,h:heights}:tile
}
const [xS,zS]=A.publicApproaches.south.xz,[xN,zN]=A.publicApproaches.north.xz
const factor=Math.hypot(xN-xS,zN-zS),u=(xN-xS)/factor,v=(zN-zS)/factor
const [mx,mz]=A.door,[qx,qz]=A.bankBottom
const yaw=Math.atan2(mx-qx,-(mz-qz))
const min=7.54
const sourceDoorway:Point=[...doorway.point]
Object.freeze(sourceDoorway)
export const sourceKulosaariADoor=Object.freeze({
  entrance:A.entrance,station:A.station,label:'A',surfaceKey:'12-0',
  threshold:Object.freeze({point:sourceDoorway,outward:yaw,halfWidth:.84}),
  owner:Object.freeze({kind:'packed',packedId:A.entrance}),renderer:'east-station-native',
} satisfies NativeStreetDoor)

const hallCuts=[
  [-.95,plan.toe,-3.04,3.04,transom.soffit+.02],
  [-4.84,0,-2.8,2.8,transom.soffit+.02],
  [plan.lightwell,plan.toe,-2.21,2.77,12.58],
  [plan.toe,plan.liftFront,1.08,3.04,12.58],
  [plan.toe,plan.head,-2.21,1.14,12.5],
  [plan.liftFront,plan.liftBack,plan.liftD-.87,plan.liftD+.87,12.5],
] as const
export function kulosaariTerrainWouldCut(x:number,y:number,z:number){
  const [s,l]=sl(x,z)
  const [a,b]=lobbyLocal([x,z])
  const [left,right]=corridorLimits(s)
  const span=s>fitted.southJoin-.016&&s<fitted.northJoin+.016
  const hall=hallCuts.some(([start,end,l,r,h])=>a>=start&&a<end&&b>l&&b<r&&y<h)
  return y>min&&((span&&l>left-.005&&l<right+.005&&y<10.69)||hall)
}
function terrainCut(x?:number,z?:number,r=0){
  if(x!==undefined&&z!==undefined&&(x>3405||x+r<3355||z>-2037||z+r< -2118))return ''
  return '{vec2 ka=worldPos.xz-vec2('+xS+','+zS+');float ks=dot(ka,vec2('+u+','+v+')),kl=dot(ka,vec2('+(-v)+','+u+'));'+
    'float kt=ks<0.?smoothstep(-4.,0.,ks):ks>'+fitted.northMouth+'?1.-smoothstep('+fitted.northMouth+',64.8,ks):1.;'+
    'float kc=-.126*smoothstep(35.,46.,ks);float km=mix(-1.95,-4.82+kc,kt),kn=mix(2.12,3.18+kc,kt);'+
    'vec2 kp=worldPos.xz-vec2('+doorway.point[0]+','+doorway.point[2]+');float kr=dot(kp,vec2('+lobbyAxis[0]+','+lobbyAxis[1]+')),kd=dot(kp,vec2('+(-lobbyAxis[1])+','+lobbyAxis[0]+'));'+
    'if(worldPos.y>7.54&&((worldPos.y<10.69&&ks>-4.016&&ks<64.816&&kl>km-.005&&kl<kn+.005)||'+
    hallCuts.map(([a,b,l,r,h])=>`(worldPos.y<${h}&&kr>=${a}&&kr<${b.toFixed(7)}&&kd>${l}&&kd<${r})`).join('||')+'))discard; }'
}
const sourceIslands=new WeakMap<StreetPortal,Station>()
/** Identity of the exact island used to build the original fitted room,
 * not a public Stage/boarding grant. An ID clone cannot stand in for it. */
export function fitsKulosaariPassengerIsland(portal:StreetPortal,station:Station){
  return sourceIslands.get(portal)===station
}

/** The planner joined the extensions before the street rooms were built. Apply the
 * mounted island and its rail height to both services without changing chainages. */
export function fitKulosaariService(data:MetroData,doors:readonly StreetPortal[]){
  const door=doors.find(d=>d.entrance===A.entrance)
  const station=door&&sourceIslands.get(door)
  if(!station)return
  data.stations=data.stations.map(s=>s.id===station.id?station:s)
  data.directions=data.directions.map(gradedTrack)
  if(data.vuosaariDirections)data.vuosaariDirections=data.vuosaariDirections.map(gradedTrack)
}

export function createKulosaariNativeA(ground:Ground,station:Station):StreetPortal{
  if(station.id!==A.station||station.platform.some(p=>p[1]!==fitted.deck)||station.entrances[0]?.id!==A.entrance)
    throw Error('Kulosaari A requires the exact joined rail/island fit')
  const island=stationFrame(station)
  const underpass=nativeUnderpass(ground),lobby=nativeALobby(island.world([0,0,0])),group=new Group()
  group.name='Kulosaari · real public approaches, hall and vertical lift in original Stage'
  group.add(underpass.group,lobby.root)
  const start=underpass.step(fitted.southJoin-.50,.75)
  const native=[start.x,start.y,start.z] as Point
  const threshold={point:doorway.point,outward:yaw,halfWidth:.84}
  const corridorNear=(p:Point,n=.01)=>{
    const [s,l]=sl(p[0],p[2]),[a,b]=corridorLimits(s)
    return s>=fitted.southJoin-n&&s<=fitted.northJoin+n&&l>=a-n&&l<=b+n
  }
  const cachedDeck=(p:Point)=>{
    if(Math.abs(p[1]-fitted.deck)>.22)return
    const [s,,d]=island.local(p),want=island.world([s,0,d])
    if(s>.012&&s<island.length-.15&&Math.abs(d)<island.half(s)-.23&&
       Math.hypot(want[0]-p[0],want[2]-p[2])<.025)return fitted.deck
  }
  const fromCorridor=(x:number,z:number,y:number)=>{
    const p:Point=[x,y,z]
    if(!corridorNear(p,.001))return
    const [s,l]=sl(x,z)
    if(s<=fitted.southJoin+.001||s>=fitted.northJoin-.001)return
    const floor=underpass.floor(s,l)
    if(Math.abs(floor-y)>.184)return
    return underpass.mesh.renderedFloor(p,x,z)
  }
  const contact:StationContact={
    floor(from,x,z){
      const [s,l]=lobbyLocal([x,z])
      // Authored room wins at the grate. Ordinary upper island support
      // needs the actual native geometry, not the old fake stair plane.
      if(s>-.91&&s<plan.linkEnd+.19&&Math.abs(l)<3.15){
        const moving=lobby.movingFloor(from,x,z)
        if(moving!==undefined)return moving
        const hall=lobby.witness.contact(from,x,z,(p,x,z)=>lobby.movingFloor(p,x,z)??cachedDeck([x,p[1],z])??fromCorridor(x,z,p[1]))
        if(hall!==undefined)return hall
      }
      return cachedDeck([x,from[1],z])??fromCorridor(x,z,from[1])
    },
    obstructed(from,to){
      return lobby.obstructed(from,to)||underpass.mesh.body(from,to)
    },
    carry:lobby.carry,
    advanceSupport:lobby.advanceSupport,
    interaction:lobby.interaction,
    ownsFloor(at){return cachedDeck(at)===undefined&&(lobby.movingFloor(at,at[0],at[2])??lobby.witness.renderedFloor(at,at[0],at[2]))!==undefined},
    canSave:lobby.canSave,
  }
  const contains=(p:Point)=>{
    const [s,d]=lobbyLocal([p[0],p[2]])
    return p[1]>fitted.floor-.23&&p[1]<fitted.deck+.18&&
      (s>=-1.19&&s<=plan.linkEnd+.40&&Math.abs(d)<=3.17||corridorNear(p,.04)&&Math.abs(p[1]-fitted.floor)<.22)
  }
  const portal:StreetPortal={group,contact,contains,threshold,terrainCut,parts:['kulosaari-a'],
    departureScreens:lobby.departureScreens,
    entrance:A.entrance,station:A.station,label:'A',surfaceKey:'12-0',facadeHalfWidth:3.8,pavementApron:.82,
    streetStart:native,streetStartBearing:Math.atan2(u,-v),streetName:'Ukko-Pekan porras',roomName:'Kulosaari',
    aboveGround:true,streetSight:()=>false,
    streetMove:underpass.move,
    streetSurface(x,z,y){
      const floor=fromCorridor(x,z,Number.isNaN(y)&&Math.abs(sl(x,z)[0]-doorway.s)<3.2?fitted.floor:y)
      return floor!==undefined?{x,z,y:floor,id:19,kind:'metro-access',blocked:false}:undefined
    },
    async fitTile(tile){return fitBallast(await fitKulosaariShell(tile),island)},
    update:lobby.update,
    dispose(){sourceIslands.delete(portal);underpass.dispose();lobby.dispose();group.removeFromParent();group.clear()},
  }
  sourceIslands.set(portal,station)
  return portal
}

/** Reuse one native underpass/hall and its witnessed both-direction grade.
 * Does not install a second world or mutate the source timetable. Stage owns
 * the atomic grade assignment, reviewed factory registry and later mount. */
export async function prepareSourceKulosaariA(files:MetroReleaseFiles,data:MetroData,
  scene:Scene,footing:Ground,surfaceKeys:ReadonlySet<string>,terrain?:RegionalTerrain){
  if(!hasExactKulosaariSource(data,files)||!surfaceKeys.has(sourceKulosaariADoor.surfaceKey))
    throw Error('Kulosaari A needs the exact approved city, harbour approaches and service')
  const grade=gradePrototype(data),station=grade.stations.find(s=>s.id===A.station)
  if(!station||grade.directions.some((d,i)=>d.stops!==data.directions[i].stops||d.trips!==data.directions[i].trips))
    throw Error('Kulosaari A grade may not replace the archived timetable')
  const checked=new Map<string,{bytes:ArrayBuffer;tile:Tile}>()
  for(const role of Object.keys(kuloTiles)){
    const key=role.slice(6,-3),bytes=await (terrain??files).checked(role)
    if(footing.tiles.has(key)||await releaseHash(bytes)!==(terrain??files).hashMap[role])throw Error('Kulosaari source footing changed')
    const tile=hydrate(await decodeEastAsset(bytes))
    if(tile.key!==key)throw Error('Kulosaari source footing is mismatched')
    checked.set(key,{bytes,tile})
  }
  const shell=checked.get('17_-11')!.tile
  if(await fitKulosaariShell(shell)===shell)throw Error('Kulosaari approved hall shell was not opened')
  for(const [key,{tile}] of checked)footing.tiles.set(key,tile)
  const forgetTiles=()=>{
    for(const [key,{tile}] of checked)if(footing.tiles.get(key)===tile)footing.tiles.delete(key)
  }
  let door:StreetPortal
  try{door=createKulosaariNativeA(footing,station)}catch(error){forgetTiles();throw error}
  let built=false,closed=false
  const remove=door.dispose
  door.dispose=()=>{
    if(closed)return
    closed=true
    remove();forgetTiles()
  }
  const build:NativeStreetFactoryGroup['build']=(_quality,stations)=>{
    if(built||closed||door.group.parent||stations.find(s=>s.id===A.station)!==station||
       data.stations!==grade.stations||data.directions!==grade.directions)
      throw Error('Kulosaari A factory lost its single mounted rail/platform fit')
    built=true
    return [door]
  }
  const factory:NativeStreetFactoryGroup=Object.freeze({
    name:'kulosaari-original-both-underpass-approaches',entrances:Object.freeze([A.entrance]),build,
  })
  return Object.freeze({factory,door,stations:grade.stations,directions:grade.directions,
    tileKeys:Object.freeze([...checked.keys()]),tileBytes:(key:string)=>checked.get(key)?.bytes.slice(0),
    mounted(registry:StreetPortals|undefined){
      return built&&!closed&&data.stations===grade.stations&&data.directions===grade.directions&&
        ownsNativeStreetRenderer(registry,scene,data,door,sourceKulosaariADoor.renderer)&&door.group.visible?door:undefined
    },
    dispose:door.dispose,
  })
}
