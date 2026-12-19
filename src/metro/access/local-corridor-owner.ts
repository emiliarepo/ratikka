// Private cumulative assembly only. No URL-based selection or public role
// registration; the separately signed boot adapter is the only caller.
import {Scene} from 'three'
import {Ground,hydrate} from '../../core/spatial.js'
import {section} from '../../bridges/index.js'
import {fitsHApproach} from '../tapiola/h-approach.js'
import {gradePrototype} from '../kulosaari/native-underpass.js'
import {createKulosaariNativeA,kuloTiles,kulosaariStation} from '../kulosaari/native-a.js'
import {createCentralStreetPortals} from '../central/street-portals.js'
import {centralCompassNativeOrigin,centralPavilionNativeOrigin} from '../central/railway-native-depth.js'
import {centralPavilionDoors,centralStreetDoor,centralStreetStation} from '../central/street-runtime.js'
import {createKalasatamaStreetA,kalaNorthA,kalaSouthA,kalaStreetStation} from '../kalasatama/street-a.js'
import {kalaOrigin} from '../kalasatama/checkpoint.js'
import {activateReleasedEast,decodeEastAsset} from '../east-access/contract.js'
import {bindKulosaariWestPassengerStudy,prepareKalaSameTrainReboard,
  type LivePassengerFrame,type NativePassengerFootOwner,type NativePassengerRideStudy} from './native-passenger-receiver.js'
import {StreetPortals,type StreetPortal} from './street-portal.js'
import {prepareLocalHertsiArt} from './local-hertsi-art.js'
import {prepareLocalHertsiWalk} from './local-hertsi-walk.js'
import {prepareLocalKeilaF} from './local-keila-f.js'
import {prepareLocalKeilaG} from './local-keila-g.js'
import {prepareLocalAaltoB} from './local-aalto-b.js'
import {prepareLocalItisWest} from './local-itis-west.js'
import {metroService,type MetroFrame,type MetroService} from '../service.js'
import {exactLocalCorridorSeal,type VerifiedLocalCorridor} from './signed-local-corridor.js'

type Reason='seal'|'baseline'|'roles'
export async function prepareLocalCorridor(proof:VerifiedLocalCorridor|undefined,quality:'light'|'high',
  scene:Scene,meta:unknown,paths:unknown,surfaceKeys:Set<string>){
  const manualSeal=proof&&exactLocalCorridorSeal(proof)
  if(!proof?.accepted||!manualSeal)return {ok:false,reason:'seal'} as const
  const require=(yes:unknown,message:string)=>{if(!yes)throw Error(message)}
  if(!surfaceKeys.has('15-0')||!surfaceKeys.has('15-1'))return {ok:false,reason:'baseline'} as const
  const groups:StreetPortal[]=[]
  try{
    // A fresh candidate holds the old rail inventory's own proof objects.
    // Its unmodified twin stays alive for all failure paths.
    const metro=await activateReleasedEast(proof.original)
    const before=metro.stations,beforeDirs=metro.directions
    const itisWest=await prepareLocalItisWest(proof.original,metro,scene)
    const grade=gradePrototype(metro)
    require(fitsHApproach({stations:grade.stations,helmakuja:grade.helmakuja})&&
      grade.stations.length===16&&grade.stations.every((s,i)=>s.id===kulosaariStation||s===before[i])&&
      grade.directions.every((d,i)=>d.stops===beforeDirs[i].stops&&d.trips===beforeDirs[i].trips),
      'Tapiola H, unchanged station identity, or exact timetable was not retained')
    const ground=new Ground(meta,paths,section)
    const tiles=new Map<string,ReturnType<typeof hydrate>>()
    for(const name of [...Object.keys(kuloTiles),'tiles/-2_-1.rc']){
      const tile=hydrate(await decodeEastAsset(await proof.original.checked(name)))
      require(tile.key===name.slice(6,-3),'Unexpected source fit tile')
      ground.tiles.set(tile.key,tile);tiles.set(tile.key,tile)
    }
    const kuloStation=grade.stations.find(s=>s.id===kulosaariStation)
    const kalaStation=grade.stations.find(s=>s.id===kalaStreetStation)
    if(!kuloStation||!kalaStation)throw Error('Original adjacent rooms missing')
    const kulo=createKulosaariNativeA(ground,kuloStation)
    groups.push(kulo)
    groups.push(...createCentralStreetPortals(quality,true,true,false,false,false,true,false,true))
    groups.push(...createKalasatamaStreetA(quality,kalaStation,true,true).doors)
    const pendingG=await prepareLocalKeilaG(proof.original,metro,ground,quality)
    groups.push(pendingG.portal)
    const registry=new StreetPortals(groups,new Set(grade.stations.map(s=>s.id)),surfaceKeys)
    require(registry.doors.length===9&&registry.components.length===7,'Wrong composed native room inventory')
    const kuloTile=tiles.get('17_-11')
    if(!kuloTile)throw Error('Kulosaari source shell absent')
    const fitted=await registry.fitTile(kuloTile)
    require(fitted!==kuloTile,'Kulosaari exact lower cut was not applied in preflight')
    await registry.fitTile(tiles.get('-2_-1')!)
    const keilaG=await pendingG.bind(registry,scene)
    const hertsi=await prepareLocalHertsiArt(proof.original,proof.originalIndex,scene,metro,tile=>registry.fitTile(tile))
    const hertsiWalk=await prepareLocalHertsiWalk(proof.original,metro,scene)
    const keilaF=await prepareLocalKeilaF(proof.original,metro,ground,tile=>registry.fitTile(tile))
    const aaltoB=await prepareLocalAaltoB(proof.original,metro,scene,ground,tile=>registry.fitTile(tile))
    const centralDoors=registry.atStation(centralStreetStation)
    const kalaDoors=registry.atStation(kalaStreetStation)
    const central=(id:string|undefined,street:boolean)=>{
      if(id===centralStreetDoor)return centralCompassNativeOrigin(scene,centralDoors,id,street)
      return centralPavilionNativeOrigin(scene,centralDoors,id,street)
    }
    const kala=(id:string|undefined,street:boolean)=>street?kalaOrigin(scene,kalaDoors,id):undefined
    // Check ownership on the exact real scene while the Stage is still
    // unpublished (no draw or player), then detach pending atomic apply.
    const components=registry.components
    for(const m of components)scene.add(m.group)
    try{
      require(central(centralStreetDoor,true)&&central(centralPavilionDoors.K,true)&&central(centralPavilionDoors.L,true)&&
        kala(kalaNorthA,true)&&kala(kalaSouthA,true)&&keilaG.mounted(registry,scene,metro)===pendingG.portal,
        'Related original scene owners are not present together')
      metro.stations=grade.stations;metro.directions=grade.directions
      require(bindKulosaariWestPassengerStudy({registry,scene,data:metro},metroService(metro),kulo),
        'Original Kulosaari westbound berth and north Kalasatama receiver do not form a physical pair')
    }finally{for(const m of components)scene.remove(m.group)}
    const reboardAtKala=(service:MetroService,ride:NativePassengerRideStudy,frame:MetroFrame,
      foot:readonly [number,number,number],ownsFloor:NativePassengerFootOwner,live:LivePassengerFrame)=>
      prepareKalaSameTrainReboard({registry,scene,data:metro},service,ride,frame,foot,ownsFloor,live,
        ()=>kala(kalaNorthA,true),()=>central(centralStreetDoor,true))
    return {ok:true as const,manualSeal,metro,registry,kulo,central,kala,reboardAtKala,hertsi,hertsiWalk,keilaF,keilaG,itisWest,aaltoB} as const
  }catch(error){
    const disposed=new Set<StreetPortal['group']>()
    for(const m of groups)if(!disposed.has(m.group)){disposed.add(m.group);m.dispose()}
    return {ok:false as const,reason:'roles' as Reason,error}
  }
}
