import {packStationLighting} from './packed.js'
import {nearbyStations,updateVisibleOnly} from './nearby.js'
import {queueMobileStartup} from './mobile-startup.js'
import {prepareSourceEastAccess} from '../metro/access/source-east-atlas.js'
import {attachTapiolaHStageOwner,sourceTapiolaHStageFit,tapiolaHDepthRole} from '../metro/tapiola/h-native-factory.js'
import {harbourNativeSeaCut} from '../metro/west/ruoholahti-street.js'
import {ruoholahtiWestPublic} from '../metro/access/native-ruoholahti-area.js'
import {prepareSourceHertsiArt} from '../metro/access/local-hertsi-art.js'
import {sourceKulosaariADoor} from '../metro/kulosaari/native-a.js'
import {hakaniemiNorthPublic,kamppiDPublic,universitySharedPublic} from '../metro/access/native-central-area.js'
import type {prepareLocalCorridor} from '../metro/access/local-corridor-owner.js'
import {createKulosaariNativeA,fitKulosaariPrivate,kuloTiles} from "../metro/kulosaari/native-a.js"
import {Ground,hydrate,type Tile} from "../core/spatial.js"
import {section} from "../bridges/index.js"
import {fitsHApproach} from '../metro/tapiola/h-approach.js'
import {hShaftSeaCut,hShaftTerrainFragment} from '../metro/tapiola/h-shaft-optics.js'
import {localUniversityNativeDepth,universityNativeOwner} from '../metro/central/university-native-frame.js'
import {universityStation} from '../metro/central/university-public-fit.js'
import {aaltoBTerrainCut,aaltoBWaterCut} from '../metro/aalto/b-native-clearance.js'
import {kamppiEastNativeSeaCut,localKamppiEastNativeDepth} from '../metro/kamppi/east-native-frame.js'
import {kamppiD,kamppiStation} from '../metro/kamppi/east-fit.js'
import {HAKANIEMI_D,hakaniemiAccess} from '../metro/east/hakaniemi-access.js'
import {createEscalatorView} from '../metro/escalator/index.js'
import {createHakaniemiMarket} from '../metro/east/hakaniemi-front.js'
import {hakaniemiNativeSeaCut, hakaniemiNativeStation, localHakaniemiNativeDepth} from '../metro/east/hakaniemi-native-frame.js'
import {allowAaltoSouth,fitAaltoSouthPassage} from '../metro/aalto/south-approach.js'
import {aaltoSouthTerrainCut,fitAaltoSouthFacade} from '../metro/aalto/south-render.js'
import {aaltoAFits,aaltoATestedCity,localAaltoAApproach} from '../metro/aalto/a-approach.js'
import {aaltoATerrainCut,aaltoAWaterCut,fitAaltoAPortal,fitAaltoAShell} from '../metro/aalto/a-native-clearance.js'
import {AALTO,AALTO_CAMPUS,AALTO_TIETOTIE} from '../metro/aalto/layout.js'
import {accessPoints} from '../metro/entrances/index.js'
import {passage} from '../metro/passage/layout.js'
import {fitKeilaGWallTile,keilaGFits,keilaGTerrainCut,localKeilaGApproach} from '../metro/keilaniemi/g-approach.js'
import {sourceKeilaGStageFit} from '../metro/keilaniemi/g-native-source.js'
import {fitKeilaFWallTile,keilaFTerrainCut,reviewedKeilaFStation} from '../metro/keilaniemi/f-approach.js'
import {keilaGWaterCut as keilaPassageWaterCut} from '../metro/keilaniemi/g-render.js'
import {KEILA_F,KEILA_G,KEILANIEMI} from '../metro/keilaniemi/geometry.js'
import {fitKeilaAWallTile,keilaAFits,keilaATestedCity,keilaAVestibuleCut,localKeilaAApproach} from '../metro/keilaniemi/a-approach.js'
import { centralStreetDoor,centralStreetStation } from '../metro/central/street-runtime.js'
import {vuorikatuLegacyCover} from '../landmarks/kaisa/index.js'
import {crossedStreetPortal,StreetPortals,type StreetPortal,type StreetPortalFactory } from '../metro/access/street-portal.js'
import {bindNativeStreetDoors,disposeUnadmittedNativeStreet,nativeStreetAdmission,type NativeStreetActivation,type PreparedNativeStreetStage} from '../metro/access/native-activation.js'
import {stagedNativeStreetRenderer,registerNativeStreetRenderers} from '../metro/access/native-renderer.js'
import {westRoomFit} from '../metro/access/native-west.js'
import {sourceKalaStageFit} from '../metro/access/native-room-owners.js'
import {releaseHash,cityFiles,regionalManifest} from '../metro/east-access/release.js'
import {expandedKalaFit,localKalaContinue} from '../metro/kalasatama/checkpoint.js'
import {cityRevision,cityProducer} from '../core/city-url.js'
import {localLauttisMallContinue} from '../metro/west/lauttasaari-b-checkpoint.js'
import {localLauttisJointNative} from '../metro/west/lauttasaari-b-admission.js'
import {nativeRoomCheckpointQuarantine as quarantineNativeRoomSaves} from '../metro/access/native-room-pilot-storage.js'
import {localItisAPreview,localItisBPreview,localItisCPreview,localItisDPreview,localItisWestSharedPreview} from '../metro/itakeskus/a-preview.js'
import {localItisBallastPreview,localItisPlatformPlantPreview} from '../metro/itakeskus/ballast-view.js'
import {localSiiliAPreview} from '../metro/siilitie/a-preview.js'
import {localSiiliBPreview} from '../metro/siilitie/b-dispatch.js'
import {localSiiliJointPreview} from '../metro/siilitie/joint-admission.js'
import {privateSiiliBCabinTerrain,siiliBCabinTerrainFragment} from '../metro/siilitie/b-floor-cut.js'
import {activateReleasedEast,decodeEastAsset,eastAccess,eastAsset,nativeStreetPair} from '../metro/east-access/contract.js'
import {canSharpen,createCadence} from './cadence.js'
import {createSignals} from '../opastin/index.js'
import {createSharing} from '../sharing/index.js'
import {createMarine} from '../marine/index.js'
import {createHetki} from '../hetki/index.js'
import {createOptics} from '../optics/index.js'
import type {Lamp} from '../optics/lamps.js'
import type {Cabin} from '../optics/cinema.js'
import {createRainlight} from '../rainlight/index.js'
import {createWarmup} from './warm.js'
import * as T from 'three'
import {asset,file} from '../core/files.js'
import {Session,stopPoint,type StartOptions,type JourneyInput,type Pedestrian,type MetroSurfaceLease} from '../core/session.js'
import {Cab,railAdhesion} from '../core/drive.js'
import {shortPlatforms} from '../core/stock.js'
import {routesFrom,mod} from '../core/route.js'
import {DutyTable,surfaceRoutes} from '../core/duties.js'
import {fitBridges} from '../bridges/index.js'
import {createSoundscape} from '../audio/index.js'
import {stopCalls} from '../audio/speech.js'
import {createSky,type Sky,type SkyTime} from './weather.js'
import {createLighting} from './lighting.js'
import {CityView} from './city.js'
import {Fleet,loadOperatorMark,loadValmet} from './fleet.js'
import {Lens,titleRear} from './lens.js'
import {showers} from './showers.js'
import {loadHorizon} from './horizon-stream.js'
import {Neighbours} from './street.js'
import {decorate} from './decoration.js'
import {createTrack} from './track.js'
import {readWorld,walkerNetwork,decodeWalkers,roads} from './scene-data.js'
import {readMetro} from '../metro/data.js'

export interface StageSettings {
  quality:0|1|2
  ultra:boolean
  optics:boolean
  shadows:boolean
  reflections:boolean
  resolution:number
  fov:number
  muted:boolean
  volume:number
  effects?:number
  calls:boolean
  voices:boolean
  captions:boolean
  speech:number
  reduced:boolean
  touch:boolean
  season:SkyTime['season']
  weather:SkyTime['weather']
}
type SceneFrame=SkyTime & {
  clock:number; walker:Pedestrian|null; night:number; watery?:number
  dynamicLamps?:readonly Lamp[]; cabin?:Cabin|null; tracking?:boolean
  contactHeight(p:{x:number; z:number}):number
}
type StageStart=StartOptions|{mode:'menu'}
export const nextPaint=()=>new Promise<number>(requestAnimationFrame)
export const titleStart=4306
const WEATHER_WIND:Record<SkyTime['weather'],number>={clear:.30,clouds:.48,overcast:.56,mist:.24,rain:.86,snow:.78}
const SEASON_WIND:Record<SkyTime['season'],number>={spring:1,summer:.88,autumn:1.22,winter:1.12}
function seasonalWind(season:SkyTime['season'],weather:SkyTime['weather'],t:number){
  const base=WEATHER_WIND[weather]*SEASON_WIND[season]
  return Math.max(.15,Math.min(1.35,base+.12*Math.sin(t*.19)*Math.sin(t*.07)))
}

// Rail pose beside the eye. A long tram bends, so its centre is no guide here.
function nearCar(route:Pick<Session['route'],'pose'>,s:number,eye:T.Vector3){
  const middle=route.pose(s)
  const along=T.MathUtils.clamp((eye.x-middle.x)*middle.tx+(eye.z-middle.z)*middle.tz,-26,26)
  return {...route.pose(s+along),along}
}

type RideSurface='full'|'warm'|'hidden'

export function drawEnclosedMetro(scene:T.Scene,root:T.Group,sky:Pick<Sky,'sun'|'fill'>,
  layers:Pick<CityView['layers'],'objects'|'landmarks'>,shadow:Pick<T.WebGLShadowMap,'autoUpdate'|'needsUpdate'>,draw:()=>void){
  const children=scene.children,{autoUpdate,needsUpdate}=shadow
  const {objects,landmarks}=layers,props=objects.visible,places=landmarks.visible
  // Limit both matrix traversal and submission without reparenting the
  // shared actors. Optics also reads the street lamp layers directly.
  scene.children=[sky.sun,sky.sun.target,sky.fill,root]
  objects.visible=landmarks.visible=false
  shadow.autoUpdate=shadow.needsUpdate=false
  try{draw()}
  finally{
    scene.children=children
    objects.visible=props
    landmarks.visible=places
    shadow.autoUpdate=autoUpdate
    shadow.needsUpdate=needsUpdate
  }
}

export async function makeStage(canvas:HTMLCanvasElement,settings:StageSettings,progress:(value:number)=>void,makeStreetPortals?:StreetPortalFactory,publicStreet?:NativeStreetActivation){
  const scene=new T.Scene()
  // The world origin never moves. Re-composing this identity every pass
  // forces Three to multiply even the frozen city meshes again.
  scene.matrixAutoUpdate=false
  updateVisibleOnly(scene)
  const camera=new T.PerspectiveCamera(54,innerWidth/innerHeight,.065,8000)
  const pointer=matchMedia('(pointer:coarse)')
  const mobileBoot=pointer.matches
  const makeDisplay=()=>{
    const display=new T.WebGLRenderer({canvas,antialias:true,logarithmicDepthBuffer:true,powerPreference:'high-performance',alpha:false})
    display.info.autoReset=false
    display.toneMapping=T.NeutralToneMapping
    display.shadowMap.enabled=true
    display.shadowMap.type=T.PCFShadowMap
    return display
  }
  // Do not keep a GPU context resident while large mobile startup bundles
  // are being decoded and native entrance geometry is being assembled.
  const earlyDisplay=mobileBoot?undefined:makeDisplay()
  const caption=document.getElementById('speech-caption')
  const calls=stopCalls()
  const sound=createSoundscape(line=>{
    if(!caption)return
    caption.textContent=line??''
    caption.hidden=line===null||!settings.captions
  })
  progress(.08)
  // Only count the bundles in the initial download phase.
  const totalWeight=mobileBoot?19.5:24.5
  let loadedWeight=0
  const trackLoad=<T>(load:Promise<T>|((report:(share:number)=>void)=>Promise<T>),weight:number)=>{
    let counted=0
    const report=(share:number)=>{
      loadedWeight+=weight*share-counted
      counted=weight*share
      progress(.08+.16*Math.min(1,loadedWeight/totalWeight))
    }
    return (typeof load==='function'?load(report):load).then(v=>{report(1);return v})
  }
  let metroUnavailable=false
  const getBytes=async(name:string)=>{
    const response=await fetch(asset(name),{redirect:'error'})
    if(!response.ok)throw Error('Missing released city role '+name)
    return response.arrayBuffer()
  }
  const inventoryP=cityRevision&&cityProducer?cityFiles(cityRevision,cityProducer,getBytes).catch(error=>{
    metroUnavailable=true
    console.warn('Metro release unavailable',error)
    return undefined
  }):Promise.resolve(undefined)
  const releaseP=inventoryP.then(r=>r?.legacy)
  const activeP=inventoryP.then(r=>r?.legacy??r?.regional)
  const read=(name:string)=>activeP.then(r=>r?r.checked(name).then(decodeEastAsset):file(name))
  const bulkLoad=queueMobileStartup(mobileBoot,nextPaint)
  const cityP=trackLoad(activeP.then(r=>r?.city??file('city.json')),.5)
  const extrasP=cityP.then(async cityRaw=>{
    const extras=cityRaw&&typeof cityRaw==='object'&&'extras' in cityRaw&&Array.isArray(cityRaw.extras)?cityRaw.extras:[]
    const has=(name:string)=>extras.includes(name)
    async function metroData(){
      const release=await releaseP
      if(release)return activateReleasedEast(release)
      // No cross-revision fallback. Keep trams usable when the new Metro
      // receipt isn't available; an older ordinary pack is only accepted
      // on its own ordinary city.
      if(has('metro-world.rc')||metroUnavailable)throw Error('The released Metro pair could not be verified')
      return readMetro(await file('metro.rc'))
    }
    return Promise.all([
      has('piers.rc')?trackLoad(read('piers.rc'),.5):undefined,
      has('signals.rc')?trackLoad(read('signals.rc'),.5):null,
      has('marine.rc')?trackLoad(read('marine.rc'),.5):undefined,
      has('metro.rc')?trackLoad(metroData().catch(error=>{
        metroUnavailable=true
        console.warn('Metro unavailable',error)
        return undefined
      }),.5):undefined
    ])
  })
  async function loadWalkers(){
    const region=(await inventoryP)?.regional
    if(region)return decodeWalkers(await region.checked('walkers.rc'))
    const walkers=await read('walkers.rc')
    if(!walkerNetwork(walkers))throw Error('Invalid walkers.rc pedestrian network')
    return walkers
  }
  let showSkyline=()=>{}
  const titled=new Promise<void>(resolve=>{showSkyline=resolve})
  // The title needs street life, but station construction and WebGL setup do not.
  const [cityRaw,pathsRaw,horizonRaw,timetable,network,earlyTraffic,earlyWalkers,fronts,,[piersRaw,signalsRaw,boats,originalMetro]]=await Promise.all([
    cityP,
    trackLoad(bulkLoad(()=>read('paths.rc')),4),
    // Inflating off-thread keeps this out of the main heap, so it need not
    // wait its turn on a phone.
    trackLoad(report=>inventoryP.then(r=>{
      const region=r?.regional
      return region?loadHorizon({url:asset('horizon.rc').href,sha256:region.hashMap['horizon.rc']},
        ()=>region.checked('horizon.rc'),report,titled):bulkLoad(()=>read('horizon.rc'))
    }),11),
    trackLoad(read('timetable.rc'),1),
    trackLoad(read('network.rc'),.5),
    mobileBoot?undefined:trackLoad(read('traffic.rc'),2),
    mobileBoot?undefined:trackLoad(loadWalkers(),3),
    trackLoad(read('fronts.json').catch(error=>activeP.then(r=>{if(r)throw error;return {tiles:{}}})),.5),
    inventoryP.then(r=>r?.regional?false:loadOperatorMark().catch(()=>false)),
    extrasP
  ])
  let metro=originalMetro
  const installed=(await inventoryP)?.regional
  const trunkFiles=installed?await (await import('../metro/west-extension.js')).archivedFiles(installed.checked):await releaseP
  if(installed&&trunkFiles)metro=await activateReleasedEast(trunkFiles)
  const exactManifest=eastAsset(metro,'city.json')
  const {meta,paths,horizon}=readWorld(!installed&&exactManifest?await decodeEastAsset(exactManifest):cityRaw,
    pathsRaw,horizonRaw)
  if(piersRaw)paths.piers=piersRaw
  const signals=createSignals(signalsRaw)
  scene.add(signals.group)
  paths.bridges=fitBridges(paths.bridges,paths.routes)
  const rails=routesFrom(paths),routes=surfaceRoutes(rails,paths.turns),table=new DutyTable(routes,timetable,paths.turns)
  table.sharing=createSharing(paths.sharing)
  progress(.26)
  await nextPaint()
  const quality=settings.quality?'high':'light'
  // Keep loopback pilots separate from the final source-owned public
  // factory. No public factory is passed until the corridor is qualified.
  const continuous=new Set(exactManifest&&metro?.stations.length===16?metro.stations.map(s=>s.id):[])
  const qaFlags=new URLSearchParams(location.search)
  const stamp=installed&&trunkFiles?trunkFiles:{revision:cityRevision,appSource:cityProducer}
  const admission=nativeStreetAdmission(location,stamp,
    nativeStreetPair(metro),publicStreet?.contract,metro?.stations??[])
  const west=installed?'kivenlahti':qaFlags.get('west')
  const westernRide=!!installed||admission.mode==='qa'&&(west==='matinkyla'||west==='kivenlahti')
  const regional=meta.cells.length===18298
  const westManifest=regional?'4fdd13868edcbc90baa9e0528b56fef17e0e81a1e570c75b10155990160e2cf2':
    meta.cells.length===6508?'b49cd5cd28204459b20e004ebd28c03cfd4c6223546081b98a51a27b1cc2095e':
    meta.cells.length===4732?'ec99cdce941eac2fc3e56ea8db886646a88bff750aa0dd641c71c0875ed319c3':
    meta.cells.length===4685?'82b72051d026096e5eb62a5d35c76da6db99555e39cc9fa9bccfb62324e4a1f6':undefined
  const expandedWest=!!installed||westernRide&&qaFlags.has('localTerrain')&&westManifest&&
    cityRevision===undefined&&cityProducer===undefined&&!metro&&!metroUnavailable
  const terrainHash=installed?regionalManifest:expandedWest?await releaseHash(await getBytes('city.json')):undefined
  const compactRegion=regional&&terrainHash===regionalManifest
  const urheilu=terrainHash&&(terrainHash===westManifest||compactRegion)
    ?await import('../metro/west/urheilupuisto.js'):undefined
  const finnooAccess=westernRide&&west==='kivenlahti'?await import('../metro/finnoo/west.js'):undefined
  const outerTerrain=finnooAccess&&urheilu&&(regional||meta.cells.length===6508)
  const localWestHall=urheilu&&{...urheilu,seaCut:urheilu.seaCut+(outerTerrain?finnooAccess.finnooSeaCut:'')}
  const matinkyla=localWestHall?await import('../metro/matinkyla/room.js'):undefined
  const niitty=localWestHall?await import('../metro/niittykumpu/room.js'):undefined
  const westFits:{terrainCut:(x?:number,z?:number,size?:number)=>string;fitTile?:(tile:Tile)=>Promise<Tile>}[]=[]
  const westCut=localWestHall?(x?:number,z?:number,size?:number)=>
    localWestHall.urheiluCut(x,z,size)+westFits.map(f=>f.terrainCut(x,z,size)).join(''):undefined
  const east=qaFlags.get('east')
  const regionalEast=!!installed||admission.mode==='qa'&&east==='both'&&!cityRevision&&!cityProducer&&!metro&&!metroUnavailable&&
    await releaseHash(await getBytes('city.json'))===regionalManifest
  if(regionalEast){
    if(!installed)metro=await (await import('../metro/west-extension.js')).archivedTrunk()
    // The railway supplement owns both tracks and the deck. The generic
    // arched crossing otherwise puts pavement through the train floor.
    paths.crossings=paths.crossings.filter(d=>d.way!=='w466088453')
  }
  const branch=regionalEast?'both':admission.mode==='qa'&&!west&&exactManifest&&(east==='vuosaari'||east==='mellunmaki')?east:undefined
  const restrictedNativeMetro=!!publicStreet&&!branch
  const local=!restrictedNativeMetro&&admission.mode==='qa'
  const artwork={vuorikatuCover:!!vuorikatuLegacyCover(paths.kaisa)}
  const surfaceKeys=new Set(Object.keys(routes))
  // The deployable entry has no private companion retriever or role issuer.
  // The common City/client code can still represent older local Stage shapes
  // in TypeScript, but this app can never construct one.
  const noLocalCorridor=():Extract<Awaited<ReturnType<typeof prepareLocalCorridor>>,{ok:true}>|undefined=>undefined
  const localCorridor=noLocalCorridor()
  let portals:StreetPortals|undefined=localCorridor?.registry
  let preparedStreet:PreparedNativeStreetStage|undefined
  let sourceHertsi:Awaited<ReturnType<typeof prepareSourceHertsiArt>>|undefined
  const nativeRoomFailures=new Map<string,string>()
  if(localCorridor)metro=localCorridor.metro
  const kuloLayout=!localCorridor&&local&&exactManifest?fitKulosaariPrivate(metro,trunkFiles,location):undefined
  let kulosaariNative:ReturnType<typeof createKulosaariNativeA>|undefined=localCorridor?.kulo
  if(kuloLayout&&metro&&trunkFiles){
    const footing=new Ground(meta,paths,section)
    for(const file of Object.keys(kuloTiles)){
      const tile=hydrate(await decodeEastAsset(await trunkFiles.checked(file)))
      footing.tiles.set(tile.key,tile)
    }
    const room=kuloLayout.stations.find(s=>s.id==="1000108")
    if(!room)throw Error("Missing Kulosaari in exact private corridor")
    kulosaariNative=createKulosaariNativeA(footing,room)
    // Both draw and trip models use the exact same corrected geometry in
    // this local derivative. Retain proof object identity (WeakMap).
    metro.stations=kuloLayout.stations
    metro.directions=kuloLayout.directions
  }
  progress(.29)
  // Prepare the Kulosaari grade before either extension copies the trunk stations.
  let candidates:readonly StreetPortal[]=[]
  if(!localCorridor&&admission.mode==='public'&&metro&&continuous.size&&publicStreet){
    try{
      if(publicStreet.prepare){
        if(!trunkFiles)throw Error('Verified original Stage files are required for native rooms')
        preparedStreet=await publicStreet.prepare({files:trunkFiles,terrain:installed,metro,scene,footing:new Ground(meta,paths,section),surfaceKeys})
      }
      candidates=pointer.matches&&preparedStreet?.buildCooperatively?
        await preparedStreet.buildCooperatively(nextPaint,quality,metro.stations,artwork,admission.doors):
        (preparedStreet?.build??publicStreet.build)(quality,metro.stations,artwork,admission.doors)
    }catch(error){
      preparedStreet?.dispose()
      preparedStreet=undefined
      console.warn('Native Metro preparation unavailable',error)
    }
  }
  const western=westernRide?await (async()=>{
    let base=metro
    const {westernTracks,archivedTrunk,localSupplement}=await import('../metro/west-extension.js')
    const load=installed?.checked??localSupplement
    const [inner,outer]=await Promise.all([load('matinkyla.json'),west==='kivenlahti'?load('kivenlahti.json'):undefined])
    if(qaFlags.has('localTerrain')&&cityRevision===undefined&&cityProducer===undefined&&!metro&&!metroUnavailable){
      base=await archivedTrunk()
    }else if(!base||(!exactManifest&&!regionalEast))throw Error('Western service needs the verified trunk')
    return {base,extension:await westernTracks(base,inner,outer)}
  })():undefined
  const easternBase=regionalEast&&western?{...western.base,...western.extension}:metro
  const eastern=branch&&easternBase
    ?await (await import('../metro/east-extension.js')).prepareEast(easternBase,branch,meta,installed?.checked):undefined
  const eastScenery=eastern?.scenery
  if(eastern?.ground)Object.assign(meta,eastern.ground.meta)
  for(const id of eastScenery?.walks.keys()??[])continuous.add(id)
  if(!localCorridor&&local&&metro&&continuous.size&&(makeStreetPortals||kulosaariNative||eastScenery)){
    const candidates=[...(eastScenery?.doors??[]),...(makeStreetPortals?.(quality,metro.stations,artwork)??[]),...(kulosaariNative?[kulosaariNative]:[])]
    if(candidates.length)portals=new StreetPortals(candidates,continuous,surfaceKeys)
  }else if(admission.mode==='public'&&metro&&publicStreet&&candidates.length){
    try{
      for(const [id,why] of preparedStreet?.unavailable??[])nativeRoomFailures.set(id,why)
      if(nativeRoomFailures.size)console.warn('Held native Metro entrances',JSON.stringify(Object.fromEntries(nativeRoomFailures)))
      const available=admission.doors.filter(d=>!nativeRoomFailures.has(d.entrance))
      portals=new StreetPortals([...bindNativeStreetDoors(available,candidates),...(eastScenery?.doors??[])],continuous,surfaceKeys,
        new Set(available.filter(d=>d.entry==='exit-only').map(d=>d.entrance)),
        new Set(available.filter(d=>d.entry==='geometry-only').map(d=>d.entrance)))
      registerNativeStreetRenderers(portals,scene,metro,location,stamp,publicStreet.contract,nativeRoomFailures,eastScenery?.doors)
      if(preparedStreet&&trunkFiles){
        const exactPortals=portals
        try{
          sourceHertsi=await prepareSourceHertsiArt(trunkFiles,metro,scene,t=>exactPortals.fitTile(t),installed)
          if(sourceHertsi.tileKeys.some(k=>preparedStreet?.tileBytes(k)))throw Error('Native train art overlaps a street source tile')
        }catch(error){
          sourceHertsi=undefined
          nativeRoomFailures.set('herttoniemi-train-art',String(error))
          console.warn('Held Herttoniemi train art',error)
        }
        kulosaariNative=portals.doors.find(d=>d.entrance===sourceKulosaariADoor.entrance)
      }
    }catch(error){
      disposeUnadmittedNativeStreet(candidates)
      preparedStreet?.dispose()
      preparedStreet=undefined;sourceHertsi=undefined;kulosaariNative=undefined
      portals=undefined
      // A bad fit fails the native roster as one unit; the original city,
      // timetable, and tram modes remain available instead of half a room.
      console.warn('Native Metro rooms unavailable',error)
    }
  }
  const aaltoA=local&&metro?.releaseWorld?.manifestSha256===aaltoATestedCity&&
    localAaltoAApproach(location)&&aaltoAFits(metro.stations)
  const keilaCut=local&&metro?.releaseWorld?.manifestSha256===keilaATestedCity&&
    localKeilaAApproach(location)&&keilaAFits(metro.stations)?keilaAVestibuleCut:undefined
  const gStation=exactManifest&&local&&metro&&localKeilaGApproach(location)&&
    keilaGFits(metro.stations,metro.releaseWorld?.manifestSha256)?metro.stations.find(s=>s.id===KEILANIEMI):undefined
  const gPoint=gStation&&accessPoints([gStation],false,false,true).find(p=>p.entrance===KEILA_G)
  const publicAalto=admission.mode==='public'&&metro&&westRoomFit(portals,scene,metro,AALTO,false)
  const publicKeila=admission.mode==='public'&&metro&&westRoomFit(portals,scene,metro,KEILANIEMI,false)
  const sourceG=admission.mode==='public'&&metro?sourceKeilaGStageFit(portals,scene,metro):undefined
  if(admission.mode==='public'&&admission.doors.some(d=>d.entrance===KEILA_G)&&!sourceG&&!publicKeila){
    disposeUnadmittedNativeStreet(portals?.doors??[])
    throw Error('Keilaniemi G requires the reviewed original Line 15 passage owner')
  }
  const gFit=localCorridor?.keilaG.fit??sourceG?.fit??(gStation&&gPoint?passage(gStation,gPoint,0,false,true).keila:undefined)
  const gSea=gFit?keilaPassageWaterCut(gFit):''
  const fStation=exactManifest&&metro?reviewedKeilaFStation(location,metro.stations,metro.releaseWorld?.manifestSha256,localCorridor?.keilaF.station):undefined
  const fPoint=fStation&&accessPoints([fStation],!!keilaCut,false,false,true).find(p=>p.entrance===KEILA_F)
  const fFit=fStation&&fPoint?passage(fStation,fPoint,0,!!keilaCut,false,true).keila:undefined
  const fSea=fFit?keilaPassageWaterCut(fFit):''
  const doors=portals?.doors??[],components=portals?.components??[],centralDoors=portals?.atStation(centralStreetStation)??[]
  const aaltoSouth=aaltoA&&metro&&allowAaltoSouth(metro.stations,metro.releaseWorld?.manifestSha256,location)
  const aStation=aaltoA&&metro?.stations.find(s=>s.id===AALTO)
  progress(.36)
  const aPoint=aStation&&accessPoints([aStation],false,true).find(p=>p.entrance===AALTO_CAMPUS)
  const aLayout=aStation&&aPoint?passage(aStation,aPoint,0):undefined
  const aSea=aLayout?aaltoAWaterCut(aLayout):''
  const bStation=exactManifest&&metro?localCorridor?.aaltoB.mounted(scene,metro):undefined
  const bPoint=bStation&&accessPoints([bStation],false,false,false,false,true).find(p=>p.entrance===AALTO_TIETOTIE)
  const bLayout=bStation&&bPoint?passage(bStation,bPoint,0):undefined
  const bSea=bLayout?aaltoBWaterCut(bLayout):''
  const bTerrain=bLayout?aaltoBTerrainCut(bLayout):undefined
  const southCut=aaltoSouth&&aLayout?aaltoSouthTerrainCut(fitAaltoSouthPassage(aLayout)):undefined
  const nativeCenter=admission.mode==='public'?metro:undefined
  const stagedHaka=nativeCenter&&hakaniemiNorthPublic.staged(portals,scene,nativeCenter)
  const market=stagedHaka&&preparedStreet&&nativeCenter&&hakaniemiAccess(nativeCenter.week,hakaniemiNativeStation,HAKANIEMI_D)==='market-hall-only'
    ?createHakaniemiMarket(quality):undefined
  if(portals&&market){
    portals.streetConcourse=market
    scene.add(market.group)
  }
  const stagedKamppi=nativeCenter&&kamppiDPublic.staged(portals,scene,nativeCenter)
  const stagedUniversity=nativeCenter&&universitySharedPublic.staged(portals,scene,nativeCenter)
  const stagedHarbour=nativeCenter&&ruoholahtiWestPublic.staged(portals,scene,nativeCenter)
  const hakaniemiNativeDepth=!!stagedHaka||!!exactManifest&&localHakaniemiNativeDepth(cityRevision,location)&&
    !!portals?.componentsAt(hakaniemiNativeStation).some(d=>d.additionalStationRoomCuts&&d.contact.advanceSupport)
  const kamppiEastNativeDepth=!!stagedKamppi||!!exactManifest&&localKamppiEastNativeDepth(cityRevision,location)&&
    !!portals?.atStation(kamppiStation).some(d=>d.entrance===kamppiD&&d.contact.advanceSupport&&d.additionalStationRoomCuts)
  const universityNative=!!exactManifest&&local&&localUniversityNativeDepth(cityRevision,location)
  const universityDepthOwner=stagedUniversity??(universityNative?universityNativeOwner(portals?.atStation(universityStation)??[]):undefined)
  if(universityNative&&!universityDepthOwner)throw Error('University native depth requires every shared public door')
  const stagedH=nativeCenter&&sourceTapiolaHStageFit(portals,scene,nativeCenter,
    door=>stagedNativeStreetRenderer(portals,scene,nativeCenter,door,tapiolaHDepthRole))
  const hShaft=!!stagedH||!!exactManifest&&!!metro&&['127.0.0.1','localhost','[::1]'].includes(location.hostname)&&
    fitsHApproach({stations:metro.stations,helmakuja:metro.helmakuja})
  const display=earlyDisplay??makeDisplay()
  const kiven=western&&localWestHall&&west==='kivenlahti'&&meta.cells.includes('-90_8')
    ?await (await import('../metro/kivenlahti/access.js')).kivenlahtiStreet(western.extension.stations,quality,
      await file('tiles/-90_8.rc').then(hydrate).catch(error=>{console.warn(error);return undefined}),mobileBoot):undefined
  const sky=createSky(scene,display,components.map(d=>d.station!==universityStation||d===universityDepthOwner?d.seaCut?.()??'':'').join('')+aSea+bSea+gSea+fSea+(localWestHall?.seaCut??'')+(matinkyla?.seaCut??'')+(niitty?.niittykumpuWaterCut()??'')+(kiven?.door?.seaCut()??'')+
    (hakaniemiNativeDepth?hakaniemiNativeSeaCut():'')+(market?.seaCut()??'')+(kamppiEastNativeDepth?kamppiEastNativeSeaCut():'')+(hShaft?hShaftSeaCut():'')+(stagedHarbour?harbourNativeSeaCut():''))
  const centralStreet=portals&&centralDoors.length?{portals,doors:centralDoors,
    bank:(await import('../metro/central/mapped-bank.js')).createMappedCentralBank(quality,true,
      new Set(centralDoors.flatMap(d=>d.entrance===centralStreetDoor?['A' as const]:d.entrance==='n2261292458'?['B' as const]:[])),
      centralDoors.some(d=>d.entrance==='n315285956'))}:undefined
  const streetAccess=portals?{portals,doors}:undefined
  const metroNetwork=nativeCenter&&preparedStreet&&streetAccess?{
    data:nativeCenter,root:new T.Group(),
    surface:undefined as ((clock:number,eye:T.Vector3,concourseAudio?:AudioContext)=>void)|undefined,
  }:undefined
  if(metroNetwork){
    metroNetwork.root.name='Metro'
    metroNetwork.root.matrixAutoUpdate=false
    scene.add(metroNetwork.root)
  }
  const kalaDoors=portals?.atStation('1000107')??[]
  const nativeKalaFit=!!localCorridor||admission.mode==='public'&&!!metro&&sourceKalaStageFit(portals,scene,metro)
  const eastPrep=preparedStreet&&trunkFiles&&metro?await prepareSourceEastAccess(trunkFiles,metro,scene,
    {hertsi:true,siili:true,itis:['AB','C','D']},installed).catch(error=>{console.warn('Original East Metro owners unavailable',error);return undefined}):undefined
  const itisBallast=eastPrep?.selected.itisA?'station':
    exactManifest&&localItisBallastPreview(cityRevision,eastAccess(metro)?.pack,location.hostname,location.search)?'preview':undefined
  const siiliTerrain=eastPrep?.selected.siili?siiliBCabinTerrainFragment:
    exactManifest&&privateSiiliBCabinTerrain(cityRevision,eastAccess(metro)?.pack,location.hostname,location.search)
  const streetTerrain=components.filter(d=>d.nearTerrainFragment&&(d.station!==universityStation||d===universityDepthOwner))
  const nearTerrain=hShaft||streetTerrain.length?(x:number,z:number,size:number)=>
    (siiliTerrain?.(x,z,size)??'')+streetTerrain.map(d=>d.nearTerrainFragment?.(x,z,size)??'').join('')+
    (hShaft?hShaftTerrainFragment(x,z,size):''):siiliTerrain
  const tileBytes=installed?undefined:localCorridor
    ?(key:string)=>localCorridor.keilaF.tileBytes(key)??localCorridor.keilaG.tileBytes(key)??localCorridor.hertsi.tileBytes(key)??localCorridor.aaltoB.tileBytes(key)
    :preparedStreet||sourceHertsi?(key:string)=>preparedStreet?.tileBytes(key)??sourceHertsi?.tileBytes(key):undefined
  progress(.40)
  await nextPaint()
  const city=new CityView(scene,meta,paths,eastern?.horizon??horizon,sky,settings.quality,pointer.matches&&settings.quality===0,
    metro,westCut||portals||keilaCut||aaltoA||bLayout||gFit||fFit?(x,z,size)=>(westCut?.(x,z,size)??'')+(matinkyla?.matinkylaTerrainCut(x,z,size)??'')+(niitty?.niittykumpuTerrainCut(x,z,size)??'')+components.map(d=>d.terrainCut(x,z,size)).join('')+
      (market?.terrainCut(x,z,size)??'')+(keilaCut?.(x,z,size)??'')+(gFit?keilaGTerrainCut(x,z,size):'')+(fFit?keilaFTerrainCut(x,z,size):'')+(aaltoA?aaltoATerrainCut(x,z,size):'')+(bTerrain?.(x,z,size)??'')+(southCut?.(x,z,size)??''):undefined,
    localWestHall&&niitty
      ?[localWestHall.shell,...niitty.underpassShells,...doors.flatMap(d=>d.replaces??[])]
      :portals?[...new Set(doors.flatMap(d=>d.replaces??[]))]:undefined,
    matinkyla||localCorridor||sourceHertsi||keilaCut||gFit||fFit||bLayout||market||portals&&components.some(d=>d.fitTile)?async tile=>{
      const fitted=portals?await portals.fitTile(tile):tile
      const a=keilaCut?fitKeilaAWallTile(fitted):fitted
      const g=localCorridor?localCorridor.keilaG.fitTile(a):gFit?fitKeilaGWallTile(a):a
      const f=fFit?fitKeilaFWallTile(g):g
      const b=localCorridor?.aaltoB.fitTile(f)??f
      const h=localCorridor?localCorridor.hertsi.fitTile(b):sourceHertsi?sourceHertsi.fitTile(b):b
      const m=matinkyla?matinkyla.fitMatinkylaTile(await h):h
      const n=niitty?niitty.fitNiittykumpuTile(await m):m
      let result=await n
      for(const fit of westFits)if(fit.fitTile)result=await fit.fitTile(result)
      return result
    }:undefined,
    portals?.ownsArtwork('1000104','n4435014124')??false,portals?.ownsArtwork('1000104','n3083184147')??false,
    centralDoors.some(d=>d.entrance==='n315279614'),kalaDoors.some(d=>d.aboveGround),
    nativeKalaFit||(qaFlags.has('kalasatama-north-lift')&&kalaDoors.some(d=>d.contact.advanceSupport)),
    portals?.ownsArtwork('1000102','n256267084')??false,
    nearTerrain,
    nativeKalaFit||(qaFlags.has('kalasatama-south-lift')&&kalaDoors.some(d=>d.contact.advanceSupport)),
    itisBallast,
    !!exactManifest&&localItisPlatformPlantPreview(cityRevision,eastAccess(metro)?.pack,location.hostname,location.search),
    !!kulosaariNative,eastern?.ground?(key=>eastern.ground.scopedTileBytes(key)??tileBytes?.(key)):tileBytes,!!stagedH,
    nativeKalaFit&&expandedKalaFit(kalaDoors),regionalEast?metro:compactRegion?western?.base:undefined)
  for(const id of kiven?.door?.replaces??[])city.suppressed.add(id)
  localCorridor?.hertsi.mount(city.layers.landmarks)
  sourceHertsi?.mount(city.layers.landmarks,city.replacements)
  // Detached eastern approaches are not street collision providers in this
  // incident scope. Closed lips keep the same ordinary sidewalk, not a portal.
  const closedEast=restrictedNativeMetro?eastAccess(metro)?.routes.filter(r=>!portals?.canEnter(r.id)):undefined
  let sourceEast:ReturnType<NonNullable<typeof eastPrep>['mount']>|undefined
  if(restrictedNativeMetro||eastPrep){
    city.ground.eastAccess=undefined
    if(city.east&&eastPrep)try{
      sourceEast=eastPrep.mount(city.east,city.ground,city.layers.landmarks)
      city.ground.eastAccess=sourceEast.surface
    }catch(error){console.warn('Original East Metro hall not mounted',error)}
  }
  city.fitCampus(group=>{
    if(publicAalto||aaltoA)fitAaltoAShell(group)
    if(publicAalto||aaltoSouth)fitAaltoSouthFacade(group)
  },publicAalto||aaltoA?fitAaltoAPortal:undefined)
  if(centralStreet)scene.add(centralStreet.bank.group)
  if(portals)scene.add(...components.map(d=>d.group))
  const sourceTapiolaHDoor=stagedH&&nativeCenter&&attachTapiolaHStageOwner(stagedH,scene,nativeCenter,city)?stagedH:undefined
  if(portals||kiven?.streets||closedEast?.length)city.ground.passageContact=(from,x,z)=>{
    if(closedEast?.some(r=>!sourceEast?.canEnter(r.id)&&crossedStreetPortal({point:r.street,outward:r.outward,halfWidth:1.32},from,[x,from[1],z],true)))return false
    return kiven?.streets?.pavement(from,x,z)??portals?.pavement(from,x,z)
  }
  const plaza=kiven?.streets
  city.ground.passageSurface=plaza&&portals?{
    surface:(x,z,y)=>plaza.surface(x,z,y)??portals.surface(x,z,y),
    canSave:portals.canSave.bind(portals),
    advanceStreetLifts:portals.advanceStreetLifts.bind(portals),
  }:plaza??portals
  city.flora.canopyLight.value=sky.u.canopyLight.value
  progress(.45)
  await nextPaint()
  const details=decorate(city,fronts)
  // Static eastern scenery uses the original surveyed chainages. Rebase only the train and bore data.
  if(western)metro=Object.assign(western.base,western.extension)
  // The archived scenery above still uses the original Itäkeskus chainages.
  if(eastern&&metro){
    Object.assign(metro,eastern.tracks)
    scene.add(eastern.scenery.group)
  }
  const terrainRooms=localWestHall&&matinkyla&&niitty&&metro?
    [localWestHall.registeredWestHall(metro.stations,quality,city.ground),matinkyla.matinkylaRoom(metro.stations,quality),
      niitty.westHall(metro.stations,quality,city.ground)]:[]
  const finnoo=metro&&await finnooAccess?.finnooTerrainRoom(metro.stations,quality,outerTerrain?city:undefined,mobileBoot)
  const westRooms=await (async()=>{
    if(!finnoo||!metro)return terrainRooms
    const {stations}=metro
    const kaitaa=await import('../metro/kaitaa/access.js')
    const espoo=await import('../metro/espoonlahti/access.js')
    const kaitaaFit=outerTerrain?await kaitaa.kaitaaTerrainRoom(stations,quality,city,mobileBoot):undefined
    const soukka=await (await import('../metro/soukka/access.js')).soukkaTerrainRoom(stations,quality,outerTerrain?city:undefined,mobileBoot)
    const espooFit=outerTerrain?await espoo.espoonlahtiTerrainRoom(stations,quality,city,mobileBoot):undefined
    if(finnoo.terrainCut)westFits.push({terrainCut:finnoo.terrainCut})
    if(kaitaaFit?.door)westFits.push(kaitaaFit.door)
    if('fit' in soukka)westFits.push(soukka.fit)
    if(espooFit?.fit)westFits.push(espooFit.fit)
    if(kiven?.door)westFits.push(kiven.door)
    return [...terrainRooms,finnoo,kaitaaFit?.room??kaitaa.kaitaaRoom(stations,quality),soukka,
      espooFit?.room??espoo.espoonlahtiRoom(stations,quality),
      kiven?.room??(await import('../metro/kivenlahti/access.js')).kivenlahtiRoom(stations,quality)]
  })()
  for(const room of westRooms)scene.add(room.group)
  if(mobileBoot){
    for(const root of [metroNetwork?.root,city.east?.group,city.tapiolaRoom?.group,
      eastern?.scenery.group,...components.map(d=>d.group),...westRooms.map(room=>room.group)]){
      if(root)packStationLighting(root)
    }
  }
  const lens=new Lens(camera,city.ground)
  const game=new Session(routes,table,city.ground)
  const weatherFX=showers(scene,sky)
  const track=createTrack(rails,paths,table,{mobile:pointer.matches,stream:true,streamPlatforms:true})
  const fleet=new Fleet(routes)
  fleet.setRoute('12-0')
  const optics=createOptics(display,scene,camera,sky,city)
  const lighting=createLighting(city.ground,settings,optics.supported)
  const rainlight=createRainlight(display,scene,camera,city,sky,fleet)
  // Keep the bridge live. The first surface journey needs the regional
  // simulation before Session.start, including a walk out of the Metro.
  const deferredStreet=mobileBoot?installed:undefined
  const life=await (async()=>{
    if(deferredStreet)return new Neighbours(city,routes,paths)
    const traffic=mobileBoot?await bulkLoad(()=>read('traffic.rc')):earlyTraffic
    if(!roads(traffic))throw Error('Invalid traffic.rc road network')
    const walkers=earlyWalkers??await bulkLoad(loadWalkers)
    return new Neighbours(city,routes,paths,traffic,walkers)
  })()
  game.roads=life.traffic??undefined
  let pendingStreet:Promise<void>|undefined
  async function prepareStreet(){
    if(!deferredStreet||life.traffic)return
    pendingStreet??=(async()=>{
      const traffic=await bulkLoad(()=>read('traffic.rc'))
      if(!roads(traffic))throw Error('Invalid traffic.rc road network')
      const walkers=await bulkLoad(loadWalkers)
      game.roads=life.installStreet(city.ground,paths,traffic,walkers)
    })().finally(()=>{pendingStreet=undefined})
    await pendingStreet
  }
  const marine=createMarine(boats)
  const hetki=createHetki({paths,routes,ground:city.ground})
  scene.add(marine.group)
  life.group.add(hetki.group)
  scene.add(track.railLayer,track.wireLayer,track.stops,fleet.group,life.group)
  const layers={...city.layers,rails:track.railLayer,wires:track.wireLayer,stops:track.stops,
    fleet:fleet.group,people:life.group,water:sky.water}
  // Sub-pixel street detail and distant 600-3160 m horizon canopies do not read
  // in the 544x312 planar sea reflection; active near/mid trees remain reflected.
  const mirrorHide=[city.layers.objects,city.horizon.trees,life.group,signals.group,track.wireLayer,track.railLayer]
  const forward=new T.Vector3(),gl=display.getContext()
  const lastMirrorPos=new T.Vector3(),lastMirrorQuat=new T.Quaternion()
  const lastShadowPos=new T.Vector3(),lastShadowTarget=new T.Vector3()
  const tramLamps:[number,number,number,number,number,number,number,number][]=[]
  function pushTramLamps(x:number,y:number,z:number,tx:number,tz:number,beam:number,braking:boolean){
    // Warm-white headlight pool ~19 m ahead of tram centre (~5 m past nose)
    tramLamps.push([x+tx*19,y+1.45,z+tz*19,17,beam*6.5,1,.96,.84])
    // Ruby tail / brake-light pool ~16 m behind tram centre
    tramLamps.push([x-tx*16,y+1.15,z-tz*16,braking?11:7,beam*(braking?4.8:1.8),1,.14,.08])
  }
  let lastShadowTrainS=NaN
  let lastMirrorHour=NaN,lastShadowChanged=-1,lastShadowPaused=false,shadowSkipped=0
  let tick=0,lastMirror=false,titleTime=0,time=0
  let ctx:SceneFrame
  const cadence=createCadence()
  let adaptive=false
  function resize(){
    const detail=settings.quality
    const px=innerWidth*innerHeight
    const coarse=pointer.matches
    city.setMobile(coarse&&detail<=1)
    adaptive=canSharpen(settings,coarse,devicePixelRatio,px)
    cadence.reset()
    const ceiling=settings.ultra?8.3e6:[1.17e6,2.1e6,4.4e6][detail]
    const dprCap=settings.ultra?2:coarse?[1,1.15,1.35][detail]:[1,1.15,1.7][detail]
    const effective=Math.min(Math.sqrt(ceiling/px),Math.min(devicePixelRatio,dprCap)*settings.resolution)
    display.setPixelRatio(effective)
    display.setSize(innerWidth,innerHeight,false)
    optics.resize()
    display.shadowMap.enabled=settings.shadows
    const shadowRes=settings.ultra?4096:coarse&&detail===0?768:detail===0||(coarse&&detail===1)?1024:2048
    if(sky.sun.shadow.mapSize.x!==shadowRes){
      sky.sun.shadow.mapSize.set(shadowRes,shadowRes)
      sky.sun.shadow.map?.dispose()
      sky.sun.shadow.map=null
    }
    life.detail=city.quality=detail
    city.ultra=settings.ultra
    sky.sharpen(settings.ultra)
    life.mobile=coarse
    const actorShadows=detail>0&&!(coarse&&detail===1)
    life.life.setShadows(actorShadows)
    life.wildlife.setShadows(actorShadows)
    city.force=true
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
    lens.lastFov=0
  }
  function title(){
    game.cancelMetroSurface()
    game.mode='menu'
    game.walker=null
    game.controlled=game.displaced=game.parked=game.ride=null
    game.view='exterior'
    game.key='12-0'
    game.stock='x54'
    game.number=638
    game.clock=21.51*3600
    game.train={s:titleStart,speed:9.1,doors:0,doorSide:1,traction:.21,brake:0}
    game.traffic=[]
    game.rate=1
    game.paused=false
    titleTime=0
    lens.free=null
    lens.reset()
    fleet.setRoute(game.key,game.number,game.stock)
    return game.pose
  }
  const warm=createWarmup(display,scene,camera,city,settings,rainlight,()=>pointer.matches)
  // A walk started from the Metro must prepare the same surface fleet
  // as a walk started from the title, even without a prior tram trip.
  const prepareSurfaceFleet=()=>Object.values(routes).some(r=>shortPlatforms(r.line))?loadValmet():Promise.resolve()
  async function prepareEmergence(point:Parameters<typeof city.prepare>[0]){
    await prepareStreet()
    await Promise.all([city.prepare(point),prepareSurfaceFleet()])
  }
  async function prepare(options:StageStart,report:(value:number)=>void=()=>{},all=false){
    signals.reset()
    calls.reset()
    sound.resetSpeech()
    const gameMode=options.mode
    let pos
    if(gameMode==='menu')pos=title()
    else if(gameMode==='walk')pos=options.point??stopPoint(routes[options.key],options.index??0)
    else{
      const r=routes[options.key]
      pos=r.pose(options.s??r.stops[options.index??0].s)
    }
    if(gameMode!=='menu')await prepareStreet()
    // The menu opens without waiting for the far skyline to download.
    await city.prepare(pos,report,all,gameMode==='menu'?0:undefined)
    if(gameMode!=='menu')city.halli.update({clock:options.time??game.clock})
    if(gameMode==='walk'&&!city.ground.spawn(pos.x,pos.z,options.point?51:7)){
      throw Error('Pick a pavement or a park closer to the tram line.')
    }
    if(gameMode!=='menu')game.start(options)
    if(game.stock==='valmet')await loadValmet()
    else if(gameMode!=='menu')await prepareSurfaceFleet()
    lens.free=null
    lens.reset()
    fleet.setRoute(game.key,game.number,game.stock)
    if(gameMode!=='menu')fleet.warm(routes[game.key],game.stock,3)
    lastMirror=false
    await warm(gameMode==='menu')
    frame(0,{})
    await nextPaint()
  }
  // The door's neighbourhood has already streamed in during the walk.
  function emerge(options:StartOptions){
    signals.reset()
    calls.reset()
    sound.resetSpeech()
    game.start(options)
    lens.free=null
    lens.reset()
    fleet.setRoute(game.key,game.number,game.stock)
    lastMirror=false
  }
  // Stream the existing street scene while approaching the portal. The
  // metro owns the clock and eye. Leave the suspended street trip alone.
  function surface(eye:T.PerspectiveCamera,clock:number,dt:number,draw:boolean){
    eastScenery?.updateTracks(eye.position)
    const outdoor:SceneFrame={time:clock,clock,hour:mod(clock/3600,24),walker:null,season:settings.season,
      contactHeight:track.clearances.height,weather:settings.weather,wind:settings.weather==='rain'?.86:.47,night:0}
    eye.getWorldDirection(forward)
    outdoor.night=sky.update(outdoor,eye,forward,lighting(eye.position,dt,false),dt)
    city.update(eye,forward,outdoor)
    ;(localCorridor?.hertsi??sourceHertsi)?.updateResident(city.ground.tiles)
    details.update(outdoor)
    track.update(eye,outdoor)
    if(draw){
      marine.update(outdoor,eye.position)
      weatherFX(outdoor,{view:'exterior'})
      sky.reflect(eye,false,false)
      lastMirror=false
      // Old street actors have no place at the new eye or service time.
      const traffic=[fleet.group,life.group,signals.group]
      const flags=traffic.map(o=>o.visible)
      for(const o of traffic)o.visible=false
      try{stationsNear(eye.position,()=>display.render(scene,eye))}
      finally{traffic.forEach((o,i)=>o.visible=flags[i])}
    }
    return outdoor.night
  }
  // A connected station carries the same on-foot camera and scene across
  // its street crossing. The Metro tick already integrated the character.
  function frameSharedWalk(dt:number,clock:number,point:NonNullable<Session['walker']>,velocity:Session['velocity'],doorEye?:T.PerspectiveCamera){
    if(!game.shareWalk(clock,point,velocity))return false
    if(doorEye){
      if(camera!==doorEye)camera.copy(doorEye,false)
      lens.adoptSharedWalkFloor(point)
    }
    frame(dt,{},true,!!doorEye)
    return true
  }
  function frameSharedMetroRide(dt:number,clock:number,eye:T.PerspectiveCamera,surface:RideSurface='full'){
    if(!game.shareWalk(clock,undefined,undefined,eye.position))return false
    if(camera!==eye)camera.copy(eye,false)
    frame(dt,{},true,true,surface)
    return true
  }
  /** Source-only manual renderer interface. No default or app launcher
   * selects it yet; a separate route owner must supply the original
   * stage-only geometry scope before the manual cab can be drawn here. */
  function beginSharedMetroCab(clock:number,eye:T.PerspectiveCamera){
    return game.beginMetroSurface(clock,eye.position)
  }
  function frameSharedMetroCab(owner:MetroSurfaceLease,dt:number,clock:number,eye:T.PerspectiveCamera,
    present?:(camera:T.PerspectiveCamera)=>boolean){
    if(!Number.isFinite(dt)||dt<0||dt>.5||!game.stepMetroSurface(owner,clock,eye.position))return false
    camera.copy(eye,false)
    if(present&&!present(camera))return false
    frame(dt,{},true,true)
    return true
  }
  function endSharedMetroCab(owner:MetroSurfaceLease){return game.releaseMetroSurface(owner)}
  const withEscalatorView=createEscalatorView(camera)
  const thresholds=(from:readonly StreetPortal[])=>from.map(p=>p.threshold.point)
  const stationsNear=nearbyStations([
    ...components.map(d=>({root:d.group,doors:thresholds(doors.filter(p=>p.group===d.group))})),
    ...centralStreet?[{root:centralStreet.bank.group,doors:thresholds(centralDoors)}]:[],
    ...market&&portals?[{root:market.group,doors:thresholds(portals.atStation(hakaniemiNativeStation))}]:[],
    ...westRooms.flatMap(room=>{
      const entrances=metro?.stations.find(s=>s.id===room.station)?.entrances??[]
      return entrances.length?[{root:room.group,doors:entrances.map(e=>[e.x,e.y,e.z] as const)}]:[]
    }),
  ])
  function updatePortals(){
    centralStreet?.bank.update(game.clock)
    market?.update(game.clock)
    portals?.animateNearby(camera.position,game.clock)
  }
  function frame(dt:number,inputs:Partial<JourneyInput>,shared=false,metroEye=false,onBoard?:RideSurface){
    if(game.metroSurfaceActive&&!metroEye)return // An ordinary frame cannot steal this cab's eye or tick.
    if(adaptive){
      const ratio=cadence.sample(dt)
      if(ratio!==undefined)display.setDrawingBufferSize(innerWidth,innerHeight,ratio)
    }
    display.info.reset()
    const metroCab=game.metroSurfaceActive
    const menu=game.mode==='menu'&&!metroCab
    const step=game.paused&&!shared?0:dt
    let heavyAdvance=false
    if(menu){
      if(!settings.reduced){
        titleTime=mod(titleTime+step,84)
        game.train.s=titleStart+(titleTime%28)*8.15
      }
      game.clock=21.51*3600+titleTime%28
    }else{
      if(!shared&&!game.paused&&!lens.free){
        if(game.train instanceof Cab)game.train.adhesion=railAdhesion(settings.season,settings.weather)
        const tAdv=performance.now()
        game.advance(dt,inputs)
        heavyAdvance=performance.now()-tAdv>2.5
      }
      if(!metroCab&&((!game.walking&&fleet.player.route.key!==game.key)||fleet.player.fleetNumber!==game.number||fleet.player.stock!==game.stock))fleet.setRoute(game.key,game.number,game.stock)
    }
    const elapsed=step*game.rate
    time+=elapsed
    const activeSeason=menu?'summer':settings.season,activeWeather=menu?'clouds':settings.weather
    ctx={time,contactHeight:track.clearances.height,hour:mod(game.clock/3600,24),clock:game.clock,walker:onBoard?null:game.walker,season:activeSeason,
      weather:activeWeather,wind:seasonalWind(activeSeason,activeWeather,time),night:sky.u.night.value}
    if(lens.bird?.sunset)Object.assign(ctx,{hour:21.51,season:'summer',weather:'clouds'})
    const tramView=!shared&&!metroEye&&(game.mode==='drive'||game.mode==='ride')
    // Place the eye before the environment, then submit actors with current light.
    if(!game.walking&&!metroCab)fleet.player.pose(game.train.s,game.train,ctx)
    if(!metroEye)lens.update(game,fleet,dt,settings,inputs,titleTime)
    if(!tramView)updatePortals()
    const silent=menu||game.paused||settings.muted||lens.free||lens.bird
    if(!shared&&metroNetwork?.surface){
      const foot=game.walking&&!silent&&step>0&&settings.voices&&settings.volume&&settings.effects?game.walker:undefined
      const hall=foot&&market?.streetSurface(foot.x,foot.z,foot.y)
      metroNetwork.surface(game.clock,camera.position,hall?sound.context():undefined)
    }
    camera.getWorldDirection(forward)
    // The camera can fly across a covered area while the timetable is paused.
    ctx.night=sky.update(ctx,camera,forward,lighting(camera.position,dt,menu,lens.bird?.sunset),elapsed)
    const coarse=pointer.matches
    const quality=settings.optics===false||(coarse&&settings.quality<2)?0:settings.ultra?3:settings.quality
    const p=camera.position
    eastScenery?.updateTracks(p)
    const wet=p.x>725&&p.x<4020||p.z< -671&&p.z> -897||p.y>31
    if(metroNetwork&&onBoard&&onBoard!=='full'){
      // Submit streamed geometry throughout the bore so the first street
      // frame doesn't upload the entire view. The enclosed pass clears it.
      const upload=tick%12===0
      if(upload||onBoard==='warm')city.update(camera,forward,ctx,heavyAdvance)
      if(upload){
        rainlight.prepare()
        stationsNear(p,()=>optics.warmStreet(quality),true)
      }
      lastMirror=false
      lastShadowChanged=-1
      sound.speaking(0)
      updateSound(step,wet,false)
      drawEnclosedMetro(scene,metroNetwork.root,sky,city.layers,display.shadowMap,()=>stationsNear(p,()=>optics.render(ctx,quality),true))
      tick++
      return
    }
    const mirror=settings.reflections&&wet
    city.update(camera,forward,ctx,heavyAdvance)
    ;(localCorridor?.hertsi??sourceHertsi)?.updateResident(city.ground.tiles)
    const tileBuilt=city.busy
    details.update(ctx)
    track.update(camera,ctx)
    fleet.update(game,ctx,camera,true,forward,settings.quality,mirror,heavyAdvance||tileBuilt)
    life.update(game,ctx,camera,forward)
    signals.update(ctx,camera.position,game,life.roadUsers)
    const speaker=hetki.update({...ctx,people:life.people},camera.position,game)
    const speech=sound.speaking(silent?0:settings.volume*settings.speech)
    if(speech){
      if(game.walking||metroCab)calls.reset()
      else if(settings.calls&&game.train.doors<.01){
        const code=calls.next(game.key,game.route.stops,game.route.serviceCount,game.next,
          game.train.s,game.train.speed,game.train.direction??1)
        if(code)speech.sayStop(code)
      }
      if(speaker&&settings.voices){
        const dx=speaker.x-camera.position.x,dz=speaker.z-camera.position.z
        const distance=Math.hypot(dx,speaker.y+1.5-camera.position.y,dz)
        const inside=game.view==='cab'||game.view==='saloon'||game.view==='aisle'
        const side=camera.matrixWorld.elements
        const pan=(dx*side[0]+dz*side[2])/Math.max(distance,.1)
        speech.visit(speaker.role,distance,inside,pan,speaker.visible)
      }else speech.cancelVisit()
    }
    marine.update(ctx,camera.position)
    weatherFX(ctx,game)
    rainlight.update(ctx,settings.ultra?3:settings.quality,settings.reflections,heavyAdvance||tileBuilt)
    const mirrorMoved=!lastMirror||lastMirrorPos.distanceToSquared(p)>.0025||
      Math.abs(camera.quaternion.dot(lastMirrorQuat))<.99998||Math.abs(ctx.hour-lastMirrorHour)>1e-4
    const mirrorStride=settings.ultra?mirrorMoved?1:6:mirrorMoved?(coarse?(settings.quality===2?7:9):(settings.quality===2?6:7)):(coarse?20:18)
    const drawMirror=mirror&&(!lastMirror||(game.paused&&!lens.bird&&mirrorMoved)||(!heavyAdvance&&!tileBuilt&&tick%mirrorStride===0))
    if(tramView){
      if(drawMirror)updatePortals()
      else withEscalatorView(updatePortals)
    }
    stationsNear(p,()=>sky.reflect(camera,mirror,drawMirror,mirrorHide),metroEye)
    if(drawMirror){
      lastMirrorPos.copy(p)
      lastMirrorQuat.copy(camera.quaternion)
      lastMirrorHour=ctx.hour
    }
    lastMirror=mirror
    const shadowSamePos=lastShadowPos.distanceToSquared(sky.sun.position)<.0225&&
      lastShadowTarget.distanceToSquared(sky.sun.target.position)<.0225
    const shadowStatic=settings.shadows&&game.paused&&lastShadowPaused&&lastShadowChanged===city.changed&&
      lastShadowPos.distanceToSquared(sky.sun.position)<1e-4&&
      lastShadowTarget.distanceToSquared(sky.sun.target.position)<1e-4
    // Defer routine shadow redraws during heavy traffic ticks and tile builds.
    const shadowStride=settings.ultra?2:shadowSamePos?(coarse?8:6):(coarse?(settings.quality===0?6:5):(settings.quality===0?5:4))
    const shadowDefer=(heavyAdvance||tileBuilt)&&shadowSkipped<4&&lastShadowChanged>=0
    // A close exterior view shows the car receiving its previous pose's shadow.
    const trackingCar=tramView&&!lens.free&&!lens.bird&&(game.view==='exterior'||game.view==='chase')
    const liveShadow=settings.shadows&&(trackingCar&&game.train.s!==lastShadowTrainS||
      menu&&step>0&&!settings.reduced&&titleRear(titleTime))
    const shadowSkip=!liveShadow&&(shadowStatic||shadowDefer||(settings.shadows&&!game.paused&&lastShadowChanged===city.changed&&
      lastShadowPos.distanceToSquared(sky.sun.position)<25&&tick%shadowStride!==0))
    display.shadowMap.autoUpdate=!shadowSkip
    if(!shadowSkip){
      lastShadowTrainS=game.train.s
      lastShadowPos.copy(sky.sun.position)
      lastShadowTarget.copy(sky.sun.target.position)
      lastShadowChanged=city.changed
      lastShadowPaused=game.paused
      shadowSkipped=0
    }else shadowSkipped++
    tramLamps.length=0
    const beam=ctx.night>.04?Math.max(ctx.night,ctx.weather==='rain'?.55:0):0
    if(beam>.04&&settings.quality>=1){
      if(!game.walking&&!metroCab){
        const gp=game.pose
        const braking=(game.train.brake??0)>.08||game.train.speed<.15
        pushTramLamps(gp.x,gp.y,gp.z,gp.tx,gp.tz,beam,braking)
      }
      for(let i=0;i<fleet.visible.length&&tramLamps.length<14;i++){
        const v=fleet.visible[i]
        if(v.dist>6400)continue
        pushTramLamps(v.pos.x,v.pos.y,v.pos.z,v.pos.tx,v.pos.tz,beam,v.entry.speed<.2)
      }
      if(tramLamps.length)ctx.dynamicLamps=tramLamps
    }
    const aboard=tramView&&!lens.free&&!lens.bird
    ctx.tracking=trackingCar||menu
    ctx.cabin=aboard&&(game.view==='cab'||game.view==='saloon'||game.view==='aisle'||game.view==='front')?
      {...nearCar(game.route,game.train.s,camera.position),car:fleet.player.group,front:game.view==='cab'||game.view==='front'}:null
    stationsNear(p,()=>optics.render(ctx,quality,!settings.reduced&&!lens.bird&&!game.walking),metroEye)
    tick++
    if(!menu&&!lens.bird)updateSound(step,wet,true,silent?undefined:hetki.rave)
  }
  function updateSound(step:number,wet:boolean,streetFleet:boolean,stage?:typeof hetki.rave){
    const p=camera.position,metroCab=game.metroSurfaceActive
    let close=null,distance=1e3
    if(game.walking||metroCab){
      if(streetFleet)for(const v of fleet.visible)if(v.dist<distance*distance){close=v;distance=Math.sqrt(v.dist)}
    }else distance=Math.hypot(game.pose.x-p.x,game.pose.z-p.z)
    const t=game.walking||metroCab?close?.entry:game.train
    const route=close?.train.route??game.route
    ctx.watery=wet?.83:.04
    const side=camera.matrixWorld.elements
    const range=stage?Math.hypot(stage.x-p.x,stage.y-p.y,stage.z-p.z):0
    const rave=stage?{set:stage.set,distance:range,
      pan:((stage.x-p.x)*side[0]+(stage.z-p.z)*side[2])/Math.max(range,.1)}:undefined
    sound.update({...ctx,rave,stock:game.walking||metroCab?close?.entry.stock:game.stock,dt:step,view:game.walking||metroCab?'walk':game.view==='cab'?'cab':
      game.view==='saloon'||game.view==='aisle'?'saloon':'exterior',speed:t?.speed||0,traction:t&&'traction' in t&&typeof t.traction==='number'?t.traction||0:0,
      brake:t&&'brake' in t&&typeof t.brake==='number'?t.brake||0:0,doors:t?.doors||0,curvature:t?route.pose(t.s).curvature:0,
      bridge:!!(t&&route.bridgeAt(t.s)),walking:game.pace,distance,
      volume:settings.volume*(settings.effects??1),muted:settings.muted,watery:wet?.83:.04,city:p.x<670?.93:p.x>4100?.48:.23})
  }
  resize()
  progress(.65)
  await nextPaint()
  await prepare({mode:'menu'},v=>progress(.65+v*.27))
  showSkyline()
  progress(.97)
  await nextPaint()
  const siiliJointPilot=!!exactManifest&&!!city.east&&localSiiliJointPreview(cityRevision,location.hostname,location.search)
  const signedItisWest=!!(metro&&city.east&&localCorridor?.itisWest.mounted(metro,city.east,city.ground,scene,city.layers.landmarks))
  const itisAPilot=signedItisWest||!!exactManifest&&!!city.east&&localItisAPreview(cityRevision,location.hostname,location.search)
  const siiliAPilot=siiliJointPilot||!!exactManifest&&!!city.east&&localSiiliAPreview(cityRevision,location.hostname,location.search)
  const siiliBPilot=siiliJointPilot||!!exactManifest&&!!city.east&&localSiiliBPreview(cityRevision,location.hostname,location.search)
  const itisBPilot=signedItisWest||!!exactManifest&&!!city.east&&localItisBPreview(cityRevision,location.hostname,location.search)
  const itisCPilot=!!exactManifest&&!!city.east&&localItisCPreview(cityRevision,location.hostname,location.search)
  const itisDPilot=!!exactManifest&&!!city.east&&localItisDPreview(cityRevision,location.hostname,location.search)
  const lauttisJointPilot=local&&!!exactManifest&&localLauttisJointNative(cityRevision,location.hostname,location.search)
  const itisWestSharedPilot=signedItisWest||itisAPilot&&itisBPilot&&localItisWestSharedPreview(cityRevision,location.hostname,location.search)
  const nativeRoomCheckpointQuarantine=(westernRide&&!installed)||quarantineNativeRoomSaves(cityRevision,location.hostname,location.search,{
    localItisWest:itisWestSharedPilot,
    kulosaari:kulosaariNative?(localCorridor||local?'local':'public'):undefined,
  })
  const kalaContinuePilot=!!exactManifest&&!nativeRoomCheckpointQuarantine&&
    localKalaContinue(cityRevision,location.hostname,location.search)
  const lauttisContinuePilot=!!exactManifest&&!nativeRoomCheckpointQuarantine&&!itisDPilot&&!itisAPilot&&!itisBPilot&&!itisCPilot&&!siiliAPilot&&!siiliBPilot&&
    localLauttisMallContinue(cityRevision,location.hostname,location.search)
  return {eastScenery,westRooms,scene,camera,display,sky,city,game,paths,routes,table,network,meta,metro,metroUnavailable,restrictedNativeMetro,nativeRoomFailures,
    hakaniemiNativeDepth,kamppiEastNativeDepth,universityDepthOwner,itisAPilot,itisBPilot,itisCPilot,itisDPilot,itisWestSharedPilot,siiliJointPilot,siiliAPilot,siiliBPilot,
    kalaContinuePilot,lauttisContinuePilot,lauttisJointPilot,nativeRoomCheckpointQuarantine,
    metroNetwork,streetAccess,centralStreet,kulosaariNative,localCorridor,sourceTapiolaHDoor,sourceEast,metroApproaches:localCorridor?paths.metrosilta:undefined,keilaFStation:fFit?fStation:undefined,surface,fleet,life,marine,hetki,signals,track,layers,forward,
    lens,sound,frame,frameSharedWalk,frameSharedMetroRide,beginSharedMetroCab,frameSharedMetroCab,endSharedMetroCab,resize,prepare,prepareEmergence,emerge,title,gl,optics,rainlight,get ctx(){return ctx},get tick(){return tick},get titleTime(){return titleTime}}
}

export type Stage=Awaited<ReturnType<typeof makeStage>>
