import {caption as showCaption} from '../ui/caption.js'
import {packStationLighting} from '../render/packed.js'
import {nearbyStations,updateVisibleOnly} from './nearby.js'
import {queueMobileStartup} from '../render/mobile-startup.js'
import {prepareSourceEastAccess} from '../stations/metro/admission/source-east-atlas.js'
import {attachTapiolaHStageOwner,sourceTapiolaHStageFit,tapiolaHDepthRole} from '../stations/metro/tapiola/h-native-factory.js'
import {harbourNativeSeaCut} from '../stations/metro/ruoholahti/street.js'
import {ruoholahtiWestPublic} from '../stations/metro/admission/native-ruoholahti-area.js'
import {prepareSourceHertsiArt} from '../stations/metro/admission/local-hertsi-art.js'
import {sourceKulosaariADoor} from '../stations/metro/kulosaari/native-a.js'
import {hakaniemiNorthPublic,kamppiDPublic,universitySharedPublic} from '../stations/metro/admission/native-central-area.js'
import {Ground,bytes,hydrate,type Tile} from "../town/ground/spatial.js"
import {section} from "../town/bridges/index.js"
import {hShaftSeaCut,hShaftTerrainFragment} from '../stations/metro/tapiola/h-shaft-optics.js'
import {universityStation} from '../stations/metro/university/public-fit.js'
import {kamppiEastNativeSeaCut} from '../stations/metro/kamppi/east-native-frame.js'
import {HAKANIEMI_D,hakaniemiAccess} from '../stations/metro/hakaniemi/access.js'
import {createEscalatorView} from '../stations/parts/escalator/index.js'
import {createHakaniemiMarket} from '../stations/metro/hakaniemi/front.js'
import {hakaniemiNativeSeaCut, hakaniemiNativeStation} from '../stations/metro/hakaniemi/native-frame.js'
import {fitAaltoSouthFacade} from '../stations/metro/aalto/south-render.js'
import {fitAaltoAPortal,fitAaltoAShell} from '../stations/metro/aalto/a-native-clearance.js'
import {AALTO} from '../stations/metro/aalto/layout.js'
import {KEILA_G,KEILANIEMI} from '../stations/metro/keilaniemi/geometry.js'
import { centralStreetDoor,centralStreetStation } from '../stations/metro/central/street-runtime.js'
import {vuorikatuLegacyCover} from '../town/landmarks/kaisa/index.js'
import {crossedStreetPortal,StreetPortals,type StreetPortal} from '../stations/parts/access/street-portal.js'
import {bindNativeStreetDoors,disposeUnadmittedNativeStreet,nativeStreetAdmission,type NativeStreetActivation,type PreparedNativeStreetStage} from '../stations/metro/admission/native-activation.js'
import {stagedNativeStreetRenderer,registerNativeStreetRenderers} from '../stations/metro/admission/native-renderer.js'
import {westRoomFit} from '../stations/metro/admission/native-west.js'
import {sourceKalaStageFit} from '../stations/metro/admission/native-room-owners.js'
import {cityFiles} from '../stations/metro/admission/release.js'
import {expandedKalaFit} from '../stations/metro/kalasatama/checkpoint.js'
import {cityRevision,cityProducer} from '../core/city-url.js'
import {siiliBCabinTerrainFragment} from '../stations/metro/siilitie/b-floor-cut.js'
import {activateReleasedEast,decodeEastAsset,eastAccess,eastAsset,nativeStreetPair} from '../stations/metro/admission/contract.js'
import {canSharpen,createCadence} from '../render/cadence.js'
import type {Cut,Cuts} from '../core/steady.js'
import {createSignals} from '../town/streets/signals/index.js'
import {createSharing} from '../travel/sharing/index.js'
import {createMarine} from '../town/water/boats/index.js'
import {createWinter} from '../life/winter/index.js'
import {createHetki} from '../life/encounters/index.js'
import {createScenes} from '../life/sketches/index.js'
import {createOptics} from '../render/optics/index.js'
import type {Lamp} from '../render/optics/lamps.js'
import type {Cabin} from '../render/optics/cinema.js'
import {WorkCars} from '../travel/workcars.js'
import {createYard} from '../vehicles/workcars/index.js'
import {createFarTrains} from '../vehicles/long-distance/index.js'
import {createRainlight} from '../render/rainlight/index.js'
import {createSurroundings} from '../town/streets/furniture/index.js'
import {createHold} from '../render/hold.js'
import {createWarmup} from './warm.js'
import * as T from 'three'
import {asset,file} from '../town/ground/files.js'
import {Session,helsinkiTime,stopPoint,type StartOptions,type JourneyInput,type Pedestrian} from '../travel/session.js'
import {timetabled} from '../stations/rail/departures.js'
import {Cab,railAdhesion} from '../travel/drive.js'
import {shortPlatforms} from '../vehicles/stock.js'
import {routesFrom,mod} from '../core/route.js'
import {DutyTable,surfaceRoutes} from '../travel/duties.js'
import {fitBridges} from '../town/bridges/index.js'
import {createSoundscape} from '../audio/index.js'
import {stopCalls} from '../audio/speech.js'
import {createSky,type Sky,type SkyTime} from '../render/weather.js'
import {createLighting} from '../render/lighting.js'
import type {StreetFit} from '../stations/room.js'
import type {StationPart} from '../town/landmarks/station-parts.js'
import {CityView} from './city.js'
import {Fleet,loadOperatorMark,loadValmet} from './fleet.js'
import {Lens} from './lens.js'
import {posts,wires} from './clearance.js'
import {stopSolids} from '../town/stops/footprint.js'
import {createShadows} from '../render/shadows.js'
import {showers} from '../render/showers.js'
import {loadHorizon} from '../town/ground/horizon-stream.js'
import {Neighbours} from './street.js'
import {cityCars} from '../life/traffic/index.js'
import {decorate} from '../town/buildings/decoration.js'
import {createTrack} from '../town/track/index.js'
import {readWorld,readHorizon,walkerNetwork,decodeWalkers,roads} from './scene-data.js'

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
  /** The player's own starting time in the service week, or null for the time in Helsinki. */
  time:number|null
}
type SceneFrame=SkyTime & {
  clock:number; walker:Pedestrian|null; night:number; watery?:number
  dynamicLamps?:readonly Lamp[]; cabin?:Cabin|null; tracking?:boolean
  contactHeight(p:{x:number; y:number; z:number}):number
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

/** Draw without the outdoors, which would show through any gap in a deep station. */
export function drawSealed(outdoors:readonly Pick<T.Object3D,'visible'>[],draw:()=>void){
  const seen=outdoors.filter(o=>o.visible)
  for(const o of seen)o.visible=false
  try{draw()}
  finally{for(const o of seen)o.visible=true}
}

export async function makeStage(canvas:HTMLCanvasElement,settings:StageSettings,progress:(value:number)=>void,stationRooms:NativeStreetActivation){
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
  // Stations are prepared while the terrain is still on its way, so both move the bar.
  let loadedWeight=0,prepared=0
  const showLoad=()=>progress(.08+.16*Math.min(1,loadedWeight/totalWeight)+prepared)
  const advance=(share:number)=>{prepared=share;showLoad()}
  const trackLoad=<T>(load:Promise<T>|((report:(share:number)=>void)=>Promise<T>),weight:number)=>{
    let counted=0
    const report=(share:number)=>{
      loadedWeight+=weight*share-counted
      counted=weight*share
      showLoad()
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
      // Keep trams usable when the reviewed Metro release isn't available.
      throw Error('The released Metro pair could not be verified')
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
  const pathsP=trackLoad(bulkLoad(()=>read('paths.rc')),4)
  // The terrain is the largest file and only the city view needs it. Inflating
  // off-thread keeps it out of the main heap, so it need not wait its turn on a phone.
  const horizonP=trackLoad(report=>inventoryP.then(r=>{
    const region=r?.regional
    return region?loadHorizon({url:asset('horizon.rc').href,sha256:region.hashMap['horizon.rc']},
      ()=>region.checked('horizon.rc'),report,titled):bulkLoad(()=>read('horizon.rc'))
  }),11).then(readHorizon)
  // A failure counts where the terrain is needed, below.
  horizonP.catch(()=>{})
  // The title needs street life, but station construction and WebGL setup do not.
  const [cityRaw,pathsRaw,timetable,network,earlyTraffic,earlyWalkers,fronts,,[piersRaw,signalsRaw,boats,originalMetro]]=await Promise.all([
    cityP,
    pathsP,
    trackLoad(read('timetable.rc'),1),
    trackLoad(read('network.rc'),.5),
    mobileBoot?undefined:trackLoad(inventoryP.then(r=>r?.regional?undefined:read('traffic.rc')),2),
    mobileBoot?undefined:trackLoad(inventoryP.then(r=>r?.regional?undefined:loadWalkers()),3),
    trackLoad(read('fronts.json').catch(error=>activeP.then(r=>{if(r)throw error;return {tiles:{}}})),.5),
    inventoryP.then(r=>r?.regional?false:loadOperatorMark().catch(()=>false)),
    extrasP
  ])
  let metro=originalMetro
  const installed=(await inventoryP)?.regional
  // The regional city has more stations than any one journey sees. Build
  // the outer rooms and rails on approach, on every device. The native
  // trunk rooms below stay eager on desktop, where one takes several frames.
  const onApproach=mobileBoot||!!installed
  const trunkFiles=installed?await (await import('./west-extension.js')).archivedFiles(installed.checked):await releaseP
  if(installed&&trunkFiles)metro=await activateReleasedEast(trunkFiles)
  const exactManifest=eastAsset(metro,'city.json')
  const {meta,paths}=readWorld(!installed&&exactManifest?await decodeEastAsset(exactManifest):cityRaw,pathsRaw)
  if(piersRaw)paths.piers=piersRaw
  const signals=createSignals(signalsRaw)
  scene.add(signals.group)
  paths.bridges=fitBridges(paths.bridges,paths.routes)
  const rails=routesFrom(paths),routes=surfaceRoutes(rails,paths.turns),table=new DutyTable(routes,timetable,paths.turns,paths.sharing?.meets)
  table.sharing=createSharing(paths.sharing,routes)
  const works=table.works=new WorkCars(table)
  advance(.02)
  await nextPaint()
  const quality=settings.quality&&!mobileBoot?'high':'light'
  const continuous=new Set(exactManifest&&metro?.stations.length===16?metro.stations.map(s=>s.id):[])
  const stamp=installed&&trunkFiles?trunkFiles:{revision:cityRevision,appSource:cityProducer}
  const reviewedDoors=nativeStreetAdmission(stamp,nativeStreetPair(metro),stationRooms.contract,metro?.stations??[])
  const urheilu=installed?await import('../stations/metro/urheilupuisto/index.js'):undefined
  const finnooAccess=installed?await import('../stations/metro/finnoo/west.js'):undefined
  const localWestHall=urheilu&&finnooAccess&&{...urheilu,seaCut:urheilu.seaCut+finnooAccess.finnooSeaCut}
  const matinkyla=localWestHall?await import('../stations/metro/matinkyla/room.js'):undefined
  const niitty=localWestHall?await import('../stations/metro/niittykumpu/room.js'):undefined
  const westFits:{terrainCut:(x?:number,z?:number,size?:number)=>string;fitTile?:(tile:Tile)=>Promise<Tile>}[]=[]
  const westCut=localWestHall?(x?:number,z?:number,size?:number)=>
    localWestHall.urheiluCut(x,z,size)+westFits.map(f=>f.terrainCut(x,z,size)).join(''):undefined
  if(installed){
    // The railway supplement owns both tracks and the deck. The generic
    // arched crossing otherwise puts pavement through the train floor.
    paths.crossings=paths.crossings.filter(d=>d.way!=='w466088453')
  }
  const artwork={vuorikatuCover:!!vuorikatuLegacyCover(paths.kaisa)}
  const surfaceKeys=new Set(Object.keys(routes))
  let portals:StreetPortals|undefined
  let preparedStreet:PreparedNativeStreetStage|undefined
  let sourceHertsi:Awaited<ReturnType<typeof prepareSourceHertsiArt>>|undefined
  const nativeRoomFailures=new Map<string,string>()
  let kulosaariNative:StreetPortal|undefined
  advance(.05)
  // Prepare the Kulosaari grade before either extension copies the trunk stations.
  let candidates:readonly StreetPortal[]=[]
  if(reviewedDoors&&metro&&continuous.size){
    try{
      if(stationRooms.prepare){
        if(!trunkFiles)throw Error('Verified original Stage files are required for native rooms')
        preparedStreet=await stationRooms.prepare({files:trunkFiles,terrain:installed,metro,scene,footing:new Ground(meta,paths,section),surfaceKeys})
      }
      candidates=pointer.matches&&preparedStreet?.buildCooperatively?
        await preparedStreet.buildCooperatively(nextPaint,quality,metro.stations,artwork,reviewedDoors):
        (preparedStreet?.build??stationRooms.build)(quality,metro.stations,artwork,reviewedDoors)
    }catch(error){
      preparedStreet?.dispose()
      preparedStreet=undefined
      console.warn('Native Metro preparation unavailable',error)
    }
  }
  const western=installed?await (async()=>{
    if(!metro||!exactManifest)throw Error('Western service needs the verified trunk')
    const {westernTracks}=await import('./west-extension.js')
    const [inner,outer]=await Promise.all([installed.checked('matinkyla.json'),installed.checked('kivenlahti.json')])
    return {base:metro,extension:await westernTracks(metro,inner,outer)}
  })():undefined
    const eastern=western&&installed
    ?await (await import('./east-extension.js')).prepareEast({...western.base,...western.extension},'both',meta,installed.checked,true):undefined
  const eastScenery=eastern?.scenery
  if(eastern?.ground)Object.assign(meta,eastern.ground.meta)
  for(const id of eastScenery?.walks.keys()??[])continuous.add(id)
    if(reviewedDoors&&metro&&candidates.length){
    try{
      for(const [id,why] of preparedStreet?.unavailable??[])nativeRoomFailures.set(id,why)
      if(nativeRoomFailures.size)console.warn('Held native Metro entrances',JSON.stringify(Object.fromEntries(nativeRoomFailures)))
      const available=reviewedDoors.filter(d=>!nativeRoomFailures.has(d.entrance))
      portals=new StreetPortals([...bindNativeStreetDoors(available,candidates),...(eastScenery?.doors??[])],continuous,surfaceKeys,
        new Set(available.filter(d=>d.entry==='exit-only').map(d=>d.entrance)),
        new Set(available.filter(d=>d.entry==='geometry-only').map(d=>d.entrance)))
      registerNativeStreetRenderers(portals,scene,metro,stamp,stationRooms.contract,nativeRoomFailures,eastScenery?.doors)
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
  const publicAalto=reviewedDoors&&metro&&westRoomFit(portals,scene,metro,AALTO,false)
  const publicKeila=reviewedDoors&&metro&&westRoomFit(portals,scene,metro,KEILANIEMI,false)
  if(reviewedDoors?.some(d=>d.entrance===KEILA_G)&&!publicKeila){
    disposeUnadmittedNativeStreet(portals?.doors??[])
    throw Error('Keilaniemi G requires the reviewed original Line 15 passage owner')
  }
  const doors=portals?.doors??[],components=portals?.components??[],centralDoors=portals?.atStation(centralStreetStation)??[]
  advance(.12)
  const nativeCenter=reviewedDoors?metro:undefined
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
  const stagedH=nativeCenter&&sourceTapiolaHStageFit(portals,scene,nativeCenter,
    door=>stagedNativeStreetRenderer(portals,scene,nativeCenter,door,tapiolaHDepthRole))
  const hShaft=!!stagedH
  if(mobileBoot)await horizonP
  const display=earlyDisplay??makeDisplay()
  const kiven=western&&localWestHall&&meta.cells.includes('-90_8')
    ?await (await import('../stations/metro/kivenlahti/access.js')).kivenlahtiStreet(western.extension.stations,quality,
      await file('tiles/-90_8.rc').then(hydrate).catch(error=>{console.warn(error);return undefined}),onApproach):undefined
  const sky=createSky(scene,display,components.map(d=>d.station!==universityStation||d===stagedUniversity?d.seaCut?.()??'':'').join('')+(localWestHall?.seaCut??'')+(matinkyla?.seaCut??'')+(niitty?.niittykumpuWaterCut()??'')+(kiven?.door?.seaCut()??'')+
    (stagedHaka?hakaniemiNativeSeaCut():'')+(market?.seaCut()??'')+(stagedKamppi?kamppiEastNativeSeaCut():'')+(hShaft?hShaftSeaCut():'')+(stagedHarbour?harbourNativeSeaCut():''))
  const shadows=createShadows(display,sky.sun)
  const centralStreet=portals&&centralDoors.length?{portals,doors:centralDoors,
    bank:(await import('../stations/metro/central/mapped-bank.js')).createMappedCentralBank(quality,true,
      new Set(centralDoors.flatMap(d=>d.entrance===centralStreetDoor?['A' as const]:d.entrance==='n2261292458'?['B' as const]:[])),
      centralDoors.some(d=>d.entrance==='n315285956'))}:undefined
  const streetAccess=portals?{portals,doors}:undefined
  let metroNetwork=nativeCenter&&preparedStreet&&streetAccess?{
    data:nativeCenter,root:new T.Group(),
    surface:undefined as ((clock:number,eye:T.Vector3,concourseAudio?:AudioContext,aboard?:boolean)=>void)|undefined,
  }:undefined
  if(metroNetwork){
    metroNetwork.root.name='Metro'
    metroNetwork.root.matrixAutoUpdate=false
    scene.add(metroNetwork.root)
  }
  const kalaDoors=portals?.atStation('1000107')??[]
  const nativeKalaFit=!!reviewedDoors&&!!metro&&sourceKalaStageFit(portals,scene,metro)
  const eastPrep=preparedStreet&&trunkFiles&&metro?await prepareSourceEastAccess(trunkFiles,metro,scene,
    {hertsi:true,siili:true,itis:['AB','C','D']},installed).catch(error=>{console.warn('Original East Metro owners unavailable',error);return undefined}):undefined
  const itisBallast=!!eastPrep?.selected.itisA
  const siiliTerrain=eastPrep?.selected.siili?siiliBCabinTerrainFragment:undefined
  const streetTerrain=components.filter(d=>d.nearTerrainFragment&&(d.station!==universityStation||d===stagedUniversity))
  const nearTerrain=hShaft||streetTerrain.length?(x:number,z:number,size:number)=>
    (siiliTerrain?.(x,z,size)??'')+streetTerrain.map(d=>d.nearTerrainFragment?.(x,z,size)??'').join('')+
    (hShaft?hShaftTerrainFragment(x,z,size):''):siiliTerrain
  const tileBytes=installed?undefined:preparedStreet||sourceHertsi?(key:string)=>preparedStreet?.tileBytes(key)??sourceHertsi?.tileBytes(key):undefined
  advance(.16)
  const horizon=await horizonP
  await nextPaint()
  const parts=new Set<StationPart>()
  const real=(part:StationPart,open:boolean)=>{if(open)parts.add(part)}
  real('university-a',portals?.ownsArtwork('1000104','n4435014124')??false)
  real('university-f',portals?.ownsArtwork('1000104','n3083184147')??false)
  real('central-hall',centralDoors.some(d=>d.entrance==='n315279614'))
  real('kalasatama-street',kalaDoors.some(d=>d.aboveGround))
  real('kalasatama-lifts',nativeKalaFit)
  real('redi-hall',nativeKalaFit&&expandedKalaFit(kalaDoors))
  real('kamppi-d',portals?.ownsArtwork('1000102','n256267084')??false)
  real('itakeskus-ballast',itisBallast)
  real('kulosaari-a',!!kulosaariNative)
  real('tapiola-h',!!stagedH)
  const fit:StreetFit={
    cut:westCut||portals?(x,z,size,fitted)=>(westCut?.(x,z,size)??'')+(matinkyla?.matinkylaTerrainCut(x,z,size)??'')+
      (niitty?.niittykumpuTerrainCut(x,z,size)??'')+components.map(d=>fitted&&d.groundCuts?'':d.terrainCut(x,z,size)).join('')+
      (market?.terrainCut(x,z,size)??''):undefined,
    shells:localWestHall&&niitty
      ?[localWestHall.shell,...niitty.underpassShells,...doors.flatMap(d=>d.replaces??[])]
      :portals?[...new Set(doors.flatMap(d=>d.replaces??[]))]:undefined,
    fitTile:matinkyla||sourceHertsi||market||portals&&components.some(d=>d.fitTile)?async tile=>{
      const fitted=portals?await portals.fitTile(tile):tile
      const h=sourceHertsi?sourceHertsi.fitTile(fitted):fitted
      const m=matinkyla?matinkyla.fitMatinkylaTile(await h):h
      const n=niitty?niitty.fitNiittykumpuTile(await m):m
      let result=await n
      for(const fit of westFits)if(fit.fitTile)result=await fit.fitTile(result)
      return result
    }:undefined,
    near:nearTerrain,
    tileBytes:eastern?.ground?(key=>eastern.ground.scopedTileBytes(key)??tileBytes?.(key)):tileBytes,
  }
  const city=new CityView({scene,meta,paths,horizon:eastern?.horizon??horizon,weather:sky,quality:settings.quality,mobile:mobileBoot,
    metro,regional:installed?metro:undefined,fit,parts})
  for(const id of kiven?.door?.replaces??[])city.suppressed.add(id)
  // Tapiola draws its lower rooms apart from its street doors.
  const rooms=city.tapiolaRoom?[city.tapiolaRoom.group]:[]
  for(const door of components)if(door.groundCuts)city.rata?.shareGround(door.groundCuts,[door.group,...rooms])
  sourceHertsi?.mount(city.layers.landmarks,city.replacements)
  // Detached eastern approaches are not street collision providers in this
  // incident scope. Closed lips keep the same ordinary sidewalk, not a portal.
  const closedEast=installed&&metroNetwork?undefined:eastAccess(metro)?.routes.filter(r=>!metroNetwork||!portals?.canEnter(r.id))
  let sourceEast:ReturnType<NonNullable<typeof eastPrep>['mount']>|undefined
  if(closedEast||eastPrep){
    city.ground.eastAccess=undefined
    if(city.east&&eastPrep)try{
      sourceEast=eastPrep.mount(city.east,city.ground,city.layers.landmarks)
      city.ground.eastAccess=sourceEast.surface
    }catch(error){console.warn('Original East Metro hall not mounted',error)}
  }
  city.fitCampus(group=>{
    if(publicAalto)fitAaltoAShell(group)
    if(publicAalto)fitAaltoSouthFacade(group)
  },publicAalto?fitAaltoAPortal:undefined)
  if(centralStreet)scene.add(centralStreet.bank.group)
  if(portals)scene.add(...components.map(d=>d.group))
  const sourceTapiolaHDoor=stagedH&&nativeCenter&&attachTapiolaHStageOwner(stagedH,scene,nativeCenter,city)?stagedH:undefined
  if(portals||kiven?.streets||closedEast?.length)city.ground.passageContact=(from,x,z)=>{
    if(closedEast?.some(r=>!(metroNetwork&&sourceEast?.canEnter(r.id))&&crossedStreetPortal({point:r.street,outward:r.outward,halfWidth:1.32},from,[x,from[1],z],true)))return false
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
  const westRooms=await (async()=>{
    if(!finnooAccess||!metro)return terrainRooms
    const {stations}=metro
    const finnoo=await finnooAccess.finnooTerrainRoom(stations,quality,city,onApproach)
    const kaitaa=await import('../stations/metro/kaitaa/access.js')
    const espoo=await import('../stations/metro/espoonlahti/access.js')
    const kaitaaFit=await kaitaa.kaitaaTerrainRoom(stations,quality,city,onApproach)
    const soukka=await (await import('../stations/metro/soukka/access.js')).soukkaTerrainRoom(stations,quality,city,onApproach)
    const espooFit=await espoo.espoonlahtiTerrainRoom(stations,quality,city,onApproach)
    if(finnoo.terrainCut)westFits.push({terrainCut:finnoo.terrainCut,fitTile:finnoo.fitTile})
    if(kaitaaFit?.door)westFits.push(kaitaaFit.door)
    if('fit' in soukka)westFits.push(soukka.fit)
    if(espooFit?.fit)westFits.push(espooFit.fit)
    if(kiven?.door)westFits.push(kiven.door)
    return [...terrainRooms,finnoo,kaitaaFit?.room??kaitaa.kaitaaRoom(stations,quality),soukka,
      espooFit?.room??espoo.espoonlahtiRoom(stations,quality),
      kiven?.room??(await import('../stations/metro/kivenlahti/access.js')).kivenlahtiRoom(stations,quality)]
  })().catch(error=>{
    console.warn('Metro unavailable',error)
    metroNetwork?.root.removeFromParent()
    metroNetwork=undefined
    // The street doors lead nowhere now, so keep walkers on the pavement.
    const {ground}=city
    ground.eastAccess=ground.passageContact=ground.passageSurface=undefined
    return []
  })
  for(const room of westRooms)scene.add(room.group)
  if(mobileBoot){
    for(const root of [metroNetwork?.root,city.east?.group,city.tapiolaRoom?.group,
      eastern?.scenery.group,...components.map(d=>d.group),...westRooms.map(room=>room.group)]){
      if(root)packStationLighting(root)
    }
  }
  const lens=new Lens(camera,city.ground)
  const game=new Session(routes,table,city.ground)
  city.rata?.showDepartures(timetabled(table))
  const weatherFX=showers(scene,sky)
  const track=createTrack(rails,paths,table,{mobile:pointer.matches})
  const upright=posts(track.poleMap,track.furniture)
  lens.clearance.stand(upright)
  // On foot only the post counts, not the board above it.
  game.solids?.stand([...upright.map(s=>({...s,r:.09})),...stopSolids(track.furniture)])
  lens.clearance.wires=()=>wires(Object.values(routes).filter(route=>route.vehicle!=='sm5'))
  const fleet=new Fleet(routes,shadows.join)
  fleet.setRoute('12-0')
  const optics=createOptics(display,scene,camera,sky,city)
  const lighting=createLighting(city.ground,settings,optics.supported)
  const rainlight=createRainlight(display,scene,camera,city,sky,fleet)
  city.finishGround=rainlight.terrain
  const surroundings=createSurroundings(display,scene,city,sky.u)
  // Keep the bridge live. The first surface journey needs the regional
  // simulation before Session.start, including a walk out of the Metro.
  const deferredStreet=installed
  const streetCars=mobileBoot||!settings.quality?1:cityCars
  const life=await (async()=>{
    if(deferredStreet)return new Neighbours(city,routes,paths,null,undefined,streetCars)
    const traffic=mobileBoot?await bulkLoad(()=>read('traffic.rc')):earlyTraffic
    if(!roads(traffic))throw Error('Invalid traffic.rc road network')
    const walkers=earlyWalkers??await bulkLoad(loadWalkers)
    return new Neighbours(city,routes,paths,traffic,walkers,streetCars)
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
      void startRegion(traffic)
    })().finally(()=>{pendingStreet=undefined})
    await pendingStreet
  }
  // Region-wide traffic is an extra: read its roads after the title is up, and
  // carry on without it if they cannot be read.
  let regionStarted=false
  async function startRegion(traffic:unknown){
    if(regionStarted||typeof Worker==='undefined')return
    regionStarted=true
    try{
      const {regionRoads}=await import('../life/traffic/flow/region.js')
      const {step,h}=eastern?.horizon??horizon
      const place={ground:city.ground,horizon:{step,h:typeof h==='string'?bytes(h,Int16Array):h},bounds:meta.bounds,routes:paths.routes}
      life.installRegion(await regionRoads(traffic,place,!mobileBoot&&settings.quality>0),place)
    }catch(error){console.warn('Region traffic unavailable',error)}
  }
  const scenes=createScenes(city.ground,sound)
  const marine=createMarine(boats)
  const winter=createWinter({game,life,ground:city.ground,sound,half:()=>fleet.player.sections.reduce((sum,s)=>sum+s.length,0)/2})
  const yard=createYard(winter.puffs),farTrains=createFarTrains()
  const hetki=createHetki({paths,routes,ground:city.ground,
    // The street and its walking routes can load after the first journey starts.
    ways:(x,z,reach)=>life.traffic&&life.walkers.ways(x,z,reach)})
  scene.add(marine.group)
  life.board=people=>fleet.board(people)
  life.group.add(hetki.group,scenes.group,winter.puffs.mesh)
  works.eye=camera.position
  scene.add(track.railLayer,track.wireLayer,track.stops,fleet.group,yard.group,farTrains.group,life.group)
  for(const root of [fleet.group,yard.group,farTrains.group,life.group,marine.group,signals.group])shadows.moving.add(root)
  const layers={...city.layers,rails:track.railLayer,wires:track.wireLayer,stops:track.stops,
    fleet:fleet.group,people:life.group,water:sky.water}
  // Sub-pixel street detail and distant 600-3160 m horizon canopies do not read
  // in the 544x312 planar sea reflection; active near/mid trees remain reflected.
  const {terrain,buildings,trees,objects,bridges,landmarks}=city.layers
  const outdoors=()=>[sky.sky,sky.water,terrain,buildings,trees,objects,track.railLayer,track.wireLayer,track.stops,
    fleet.group,yard.group,farTrains.group,life.group,signals.group,marine.group,
    bridges,...landmarks.children.filter(o=>o!==city.tapiolaRoom?.group)]
  const mirrorHide=[city.layers.objects,city.horizon.trees,life.group,signals.group,track.wireLayer,track.railLayer]
  const aroundHide=[city.blades.group,track.wireLayer,city.horizon.trees]
  const forward=new T.Vector3(),gl=display.getContext()
  const lastMirrorPos=new T.Vector3(),lastMirrorQuat=new T.Quaternion()
  const lastShadowPos=new T.Vector3(),lastShadowTarget=new T.Vector3()
  const tramLamps:Lamp[]=[]
  function pushTramLamps(x:number,y:number,z:number,tx:number,tz:number,beam:number,braking:boolean){
    // Warm-white headlight pool ~19 m ahead of tram centre (~5 m past nose)
    tramLamps.push([x+tx*19,y+1.45,z+tz*19,17,beam*6.5,1,.96,.84])
    // Ruby tail / brake-light pool ~16 m behind tram centre
    tramLamps.push([x-tx*16,y+1.15,z-tz*16,braking?11:7,beam*(braking?4.8:1.8),1,.14,.08])
  }
  let lastMirrorHour=NaN,lastShadowChanged=-1,lastShadowPaused=false,shadowSkipped=0
  let tick=0,lastMirror=false,titleTime=0,titleRead=0,titleNow=0,time=0
  let ctx:SceneFrame
  const cadence=createCadence()
  let adaptive=false,fewer=false
  /** Parts of the picture left out for now. None of them needs new shaders. */
  const relief:{out:Cuts}={out:new Set()}
  /** Parts that cost something in the picture as it was last drawn. */
  function costly(){
    const parts=new Set<Cut>()
    if(settings.optics!==false&&settings.quality>1)parts.add('light')
    if(settings.reflections&&(lastMirror||ctx.weather==='rain'))parts.add('reflections')
    if(!adaptive&&settings.resolution>.55)parts.add('pixels')
    if(settings.shadows&&sky.sun.intensity>.02)parts.add('shadows')
    return parts
  }
  function resize(){
    const detail=settings.quality
    const px=innerWidth*innerHeight
    const coarse=pointer.matches
    // Phones keep the phone's tile budget and local models at every level.
    city.setMobile(coarse)
    adaptive=canSharpen(settings,coarse,devicePixelRatio,px)
    cadence.reset()
    const ceiling=settings.ultra?8.3e6:[1.17e6,2.1e6,4.4e6][detail]
    const dprCap=settings.ultra?2:coarse?[1,1.15,1.35][detail]:[1,1.15,1.7][detail]
    const effective=Math.min(Math.sqrt(ceiling/px),Math.min(devicePixelRatio,dprCap)*settings.resolution)*(fewer?.77:1)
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
    game.mode='menu'
    game.walker=null
    game.controlled=game.displaced=game.parked=game.ride=null
    game.view='exterior'
    game.key='12-0'
    game.stock='x54'
    game.number=638
    game.clock=settings.time??(titleNow=helsinkiTime())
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
  const within=(o:T.Object3D|null,...groups:(T.Object3D|undefined)[])=>{
    for(;o;o=o.parent)if(groups.includes(o))return true
    return false
  }
  // A gap in a tram or in a station floor would be worse than a wait. A computer leaves out only ground, because
  // the distant view stands in for it.
  const hold=createHold(display,scene,camera,o=>within(o,fleet.group,metroNetwork?.root),
    o=>!pointer.matches&&!within(o,city.layers.terrain))
  city.hold=hold
  const warm=createWarmup(display,scene,camera,city,settings,rainlight,()=>pointer.matches)
  // A walk started from the Metro must prepare the same surface fleet
  // as a walk started from the title, even without a prior tram trip.
  const prepareSurfaceFleet=()=>Object.values(routes).some(r=>shortPlatforms(r.line))?loadValmet():Promise.resolve()
  async function prepareEmergence(point:Parameters<typeof city.prepare>[0]){
    await prepareStreet()
    await Promise.all([city.prepare(point),prepareSurfaceFleet()])
  }
  async function prepare(options:StageStart,report:(value:number)=>void=()=>{},all=false,note:(step:string)=>void=()=>{}){
    hold.end()
    signals.reset()
    calls.reset()
    winter.reset()
    scenes.reset()
    yard.reset()
    works.season=settings.season
    sound.resetSpeech()
    const gameMode=options.mode
    let pos
    if(gameMode==='menu')pos=title()
    else if(gameMode==='walk')pos=options.point??stopPoint(routes[options.key],options.index??0)
    else{
      const r=routes[options.key]
      pos=r.pose(options.s??r.stops[options.index??0].s)
    }
    if(gameMode!=='menu'){note('street life');await prepareStreet()}
    note('city tiles')
    // The menu opens without waiting for the far skyline to download.
    await city.prepare(pos,report,all,gameMode==='menu'?0:undefined)
    if(gameMode!=='menu')city.halli.update({clock:options.time??game.clock})
    if(gameMode==='walk'&&!city.ground.spawn(pos.x,pos.z,options.point?51:7)){
      throw Error('Pick a pavement or a park closer to the tram line.')
    }
    note('vehicles')
    if(gameMode!=='menu')game.start(options)
    if(game.stock==='valmet')await loadValmet()
    else if(gameMode!=='menu')await prepareSurfaceFleet()
    lens.free=null
    lens.reset()
    fleet.setRoute(game.key,game.number,game.stock)
    if(gameMode!=='menu')fleet.warm(routes[game.key],game.stock,3)
    lastMirror=false
    note('shaders')
    await warm(gameMode==='menu',()=>frame(0,{}))
    // A rehearsed frame draws neither the reflection nor the shadows.
    lastMirror=false
    lastShadowChanged=-1
    note('first picture')
    frame(0,{})
    if(gameMode!=='menu')hold.begin()
    await nextPaint()
    if(!mobileBoot)void startRegion(earlyTraffic)
  }
  // The door's neighbourhood has already streamed in during the walk.
  function emerge(options:StartOptions){
    signals.reset()
    calls.reset()
    winter.reset()
    scenes.reset()
    yard.reset()
    works.season=settings.season
    sound.resetSpeech()
    game.start(options)
    hold.begin()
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
    outdoor.night=sky.update(outdoor,eye,forward,lighting(eye.position,dt),dt)
    city.update(eye,forward,outdoor)
    sourceHertsi?.updateResident(city.ground.tiles)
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
  function frameSharedWalk(dt:number,clock:number,point:NonNullable<Session['walker']>,velocity:Session['velocity'],doorEye?:T.PerspectiveCamera,sealed=false){
    if(!game.shareWalk(clock,point,velocity))return false
    if(doorEye){
      if(camera!==doorEye)camera.copy(doorEye,false)
      lens.adoptSharedWalkFloor(point)
    }
    frame(dt,{},true,!!doorEye,undefined,sealed)
    return true
  }
  function frameSharedMetroRide(dt:number,clock:number,eye:T.PerspectiveCamera,surface:RideSurface='full'){
    if(!game.shareWalk(clock,undefined,undefined,eye.position))return false
    if(camera!==eye)camera.copy(eye,false)
    frame(dt,{},true,true,surface)
    return true
  }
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
  ],mobileBoot)
  function updatePortals(){
    centralStreet?.bank.update(game.clock)
    market?.update(game.clock)
    portals?.animateNearby(camera.position,game.clock)
  }
  /** A short scene places its actors, or the camera, once the vehicles are in position. */
  const act:{play?(dt:number,ctx:Pick<SceneFrame,'time'|'season'|'night'>):void}={}
  const spent={trams:0,city:0,picture:0}
  function frame(dt:number,inputs:Partial<JourneyInput>,shared=false,metroEye=false,onBoard?:RideSurface,sealed=false){
    if(adaptive){
      const ratio=cadence.sample(dt)
      if(ratio!==undefined)display.setDrawingBufferSize(innerWidth,innerHeight,ratio)
    }
    if(fewer!==relief.out.has('pixels')){
      fewer=!fewer
      display.setDrawingBufferSize(innerWidth,innerHeight,display.getPixelRatio()*(fewer?.77:1/.77))
    }
    display.info.reset()
    spent.trams=spent.city=spent.picture=0
    const menu=game.mode==='menu'
    const step=game.paused&&!shared?0:dt
    let heavyAdvance=false
    if(menu){
      if(!settings.reduced){
        titleTime=mod(titleTime+step,84)
        game.train.s=titleStart+(titleTime%28)*8.15
      }
      if(time-titleRead>10){titleRead=time;titleNow=helsinkiTime()}
      game.clock=settings.time??titleNow
    }else{
      if(!shared&&!game.paused&&!lens.free){
        if(game.train instanceof Cab)game.train.adhesion=railAdhesion(settings.season,settings.weather)
        works.season=settings.season
        const tAdv=performance.now()
        game.advance(dt,inputs)
        spent.trams=performance.now()-tAdv
        heavyAdvance=spent.trams>2.5
      }
      if((!game.walking&&fleet.player.route.key!==game.key)||fleet.player.fleetNumber!==game.number||fleet.player.stock!==game.stock)fleet.setRoute(game.key,game.number,game.stock)
    }
    const elapsed=step*game.rate
    time+=elapsed
    const {season,weather}=settings
    ctx={time,contactHeight:track.clearances.height,hour:mod(game.clock/3600,24),clock:game.clock,walker:onBoard?null:game.walker,season,
      weather,wind:seasonalWind(season,weather,time),night:sky.u.night.value}
    const preview=lens.bird?.sky
    if(preview)Object.assign(ctx,preview,{wind:seasonalWind(preview.season,preview.weather,time)})
    const tramView=!shared&&!metroEye&&(game.mode==='drive'||game.mode==='ride')
    const onTram=!shared&&!metroEye&&!game.walking
    // Place the eye before the environment, then submit actors with current light.
    if(!game.walking)fleet.player.pose(game.train.s,game.train,ctx)
    if(!metroEye)lens.update(game,fleet,dt,settings,inputs,titleTime)
    if(!menu)act.play?.(step,ctx)
    if(!tramView)updatePortals()
    const silent=menu||game.paused||settings.muted||lens.free||lens.bird
    if(!shared&&metroNetwork?.surface){
      const foot=game.walking&&!silent&&step>0&&settings.voices&&settings.volume&&settings.effects?game.walker:undefined
      const hall=foot&&market?.streetSurface(foot.x,foot.z,foot.y)
      metroNetwork.surface(game.clock,camera.position,hall?sound.context():undefined,!game.walking&&!menu&&!lens.free)
    }
    camera.getWorldDirection(forward)
    // The camera can fly across a covered area while the timetable is paused.
    ctx.night=sky.update(ctx,camera,forward,lighting(camera.position,dt,lens.bird?.sunset),elapsed)
    const coarse=pointer.matches
    const quality=settings.optics===false||(coarse&&settings.quality<2)?0:relief.out.has('light')?1:settings.ultra?3:settings.quality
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
    const cityBegan=performance.now()
    const reflective=settings.reflections&&!relief.out.has('reflections')
    // Under the ground no water is in view. The first frame outside draws a new mirror.
    const mirror=reflective&&wet&&city.cover(p)<2
    city.update(camera,forward,ctx,heavyAdvance)
    spent.city=performance.now()-cityBegan
    sourceHertsi?.updateResident(city.ground.tiles)
    const tileBuilt=city.busy
    details.update(ctx)
    track.update(camera,ctx)
    fleet.update(game,ctx,camera,true,forward,settings.quality,mirror,heavyAdvance||tileBuilt)
    if(!menu){
      yard.update(game,ctx,camera,settings.quality,pointer.matches)
      farTrains.update(game,ctx.night,camera,settings.quality,pointer.matches)
      winter.update(step,ctx,camera)
      life.guests=scenes.update({...ctx,forward,walker:game.walking?game.walker:null,people:life.people,
        crowd:settings.quality===0||pointer.matches?0:settings.quality===1?1:2},camera.position)
    }else life.guests=[]
    life.update(game,ctx,camera,forward)
    fleet.drawRiders(ctx,camera.position)
    signals.update(ctx,camera.position,game,life.roadUsers)
    const speaker=hetki.update({...ctx,people:life.people},camera.position,game)
    const speech=sound.speaking(silent?0:settings.volume*settings.speech)
    if(speech){
      if(game.walking)calls.reset()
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
    rainlight.update(ctx,settings.ultra?3:settings.quality,reflective,heavyAdvance||tileBuilt)
    const mirrorMoved=!lastMirror||lastMirrorPos.distanceToSquared(p)>.0025||
      Math.abs(camera.quaternion.dot(lastMirrorQuat))<.99998||Math.abs(ctx.hour-lastMirrorHour)>1e-4
    const mirrorStride=settings.ultra?mirrorMoved?1:6:mirrorMoved?(coarse?(settings.quality===2?7:9):(settings.quality===2?6:7)):(coarse?20:18)
    const drawMirror=mirror&&(!lastMirror||(game.paused&&!lens.bird&&mirrorMoved)||(!heavyAdvance&&!tileBuilt&&tick%mirrorStride===0))
    if(tramView){
      if(drawMirror)updatePortals()
      else withEscalatorView(updatePortals)
    }
    stationsNear(p,()=>sky.reflect(camera,mirror,drawMirror,mirrorHide),metroEye,onTram)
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
    // Buildings, trees and other still things are redrawn every few frames,
    // later during heavy traffic ticks and tile builds. Whatever moves is
    // drawn into the map every frame. See shadows.ts.
    // Phones wait longest, which pays for what they now draw every frame.
    const shadowStride=coarse?12:shadowSamePos?6:settings.quality===0?5:4,shadowReach=coarse?12:5
    const shadowDefer=(heavyAdvance||tileBuilt)&&shadowSkipped<4&&lastShadowChanged>=0
    const shaded=!relief.out.has('shadows')
    sky.sun.shadow.intensity=shaded?1:0
    if(!shaded)lastShadowChanged=-1
    const stillSkip=!shaded||shadowStatic||shadowDefer||settings.shadows&&!game.paused&&lastShadowChanged===city.changed&&
      lastShadowPos.distanceToSquared(sky.sun.position)<shadowReach**2&&tick%shadowStride!==0
    display.shadowMap.autoUpdate=shaded&&!shadowStatic
    if(!stillSkip){
      shadows.refresh()
      lastShadowPos.copy(sky.sun.position)
      lastShadowTarget.copy(sky.sun.target.position)
      lastShadowChanged=city.changed
      lastShadowPaused=game.paused
      shadowSkipped=0
    }else shadowSkipped++
    tramLamps.length=0
    const beam=ctx.night>.04?Math.max(ctx.night,ctx.weather==='rain'?.55:0):0
    if(beam>.04&&settings.quality>=1){
      if(!game.walking){
        const gp=game.pose
        const braking=(game.train.brake??0)>.08||game.train.speed<.15
        pushTramLamps(gp.x,gp.y,gp.z,gp.tx,gp.tz,beam,braking)
      }
      for(let i=0;i<fleet.visible.length&&tramLamps.length<14;i++){
        const v=fleet.visible[i]
        if(v.dist>6400)continue
        pushTramLamps(v.pos.x,v.pos.y,v.pos.z,v.pos.tx,v.pos.tz,beam,v.entry.speed<.2)
      }
      yard.lamps(tramLamps,beam,game.clock)
      farTrains.lamps(tramLamps,beam)
      if(!menu)tramLamps.push(...scenes.lamps)
      if(tramLamps.length)ctx.dynamicLamps=tramLamps
    }
    const aboard=tramView&&!lens.free&&!lens.bird
    ctx.tracking=aboard&&(game.view==='exterior'||game.view==='chase')||menu
    ctx.cabin=aboard&&(game.view==='cab'||game.view==='saloon'||game.view==='aisle'||game.view==='front')?
      {...nearCar(game.route,game.train.s,camera.position),car:fleet.player.group,front:game.view==='cab'||game.view==='front'}:null
    const drawBegan=performance.now()
    stationsNear(p,()=>surroundings.update(camera,quality===3&&reflective,aboard?3.2:0,aroundHide),metroEye,onTram)
    drawSealed(sealed?outdoors():[],()=>
      stationsNear(p,()=>optics.render(ctx,quality,!settings.reduced&&!lens.bird&&!game.walking),metroEye,onTram))
    spent.picture=performance.now()-drawBegan
    tick++
    if(!menu&&!lens.bird)updateSound(step,wet,true,silent?undefined:hetki.rave)
    if(!menu&&game.walking&&farTrains.warns(game,game.walker)){
      sound.antic('warning')
      if(settings.captions)showCaption('Varokaa ohittavaa junaa. / Se upp för passerande tåg.',5)
    }
  }
  function updateSound(step:number,wet:boolean,streetFleet:boolean,stage?:typeof hetki.rave){
    const p=camera.position
    let close=null,distance=1e3
    if(game.walking){
      if(streetFleet)for(const v of fleet.visible)if(v.dist<distance*distance){close=v;distance=Math.sqrt(v.dist)}
    }else distance=Math.hypot(game.pose.x-p.x,game.pose.z-p.z)
    const t=game.walking?close?.entry:game.train
    const route=close?.train.route??game.route
    ctx.watery=wet?.83:.04
    const side=camera.matrixWorld.elements
    const range=stage?Math.hypot(stage.x-p.x,stage.y-p.y,stage.z-p.z):0
    const rave=stage?{set:stage.set,distance:range,
      pan:((stage.x-p.x)*side[0]+(stage.z-p.z)*side[2])/Math.max(range,.1)}:undefined
    sound.update({...ctx,rave,work:streetFleet?yard.sound(camera):undefined,passing:streetFleet?farTrains.sound(camera):undefined,stock:game.walking?close?.stock:game.stock,dt:step,view:game.walking?'walk':game.view==='cab'?'cab':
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
  // A desktop has room to fetch the street ahead of the first journey.
  if(deferredStreet&&!mobileBoot)setTimeout(()=>void prepareStreet().catch(error=>console.warn('Street life will load with the journey',error)),2500)
  progress(.97)
  await nextPaint()
  return {act,relief,costly,shadows,winter,yard,eastScenery,westRooms,scene,camera,display,sky,city,game,paths,routes,table,network,meta,metro:metroNetwork&&metro,metroUnavailable:metroUnavailable||!!metro&&!metroNetwork,nativeRoomFailures,
    scenes,hold,
    metroNetwork,streetAccess,centralStreet,kulosaariNative,sourceTapiolaHDoor,sourceEast,surface,fleet,life,marine,hetki,signals,track,layers,forward,
    lens,sound,surroundings,frame,frameSharedWalk,frameSharedMetroRide,spent,resize,prepare,prepareEmergence,emerge,title,gl,optics,rainlight,get ctx(){return ctx},get tick(){return tick},get titleTime(){return titleTime}}
}

export type Stage=Awaited<ReturnType<typeof makeStage>>
