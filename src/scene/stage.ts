import '../render/measures.js'
import {Stories} from '../life/stories.js'
import {getItem,putItem} from '../ui/preferences.js'
import {Grooves} from '../travel/bike-surface.js'
import {setPassengerPainter} from '../vehicles/saloon/portraits.js'
import {paintPassengers} from '../life/people/portraits.js'
import {readHoles} from '../town/ground/holes.js'
import {wheelTracks,wheelYear} from '../town/ground/ruts.js'
import type {Coupled,Lamps} from '../vehicles/commuter/coupling.js'
import {streetsAhead} from './ahead.js'
import {caption as showCaption} from '../ui/caption.js'
import {chillShapes} from '../render/cold.js'
import {collect,keepTidy,sweep} from '../render/collect.js'
import {Spells,rime,temperature} from '../render/frost.js'
import {packStationLighting} from '../render/packed.js'
import {sliced,works as builder,type Work} from '../core/works.js'
import {doorWalls,stationModels,streetDoors} from '../stations/parts/access/door-walls.js'
import {nearbyStations} from './nearby.js'
import {BESIDE,stationsAt,stationsBeside,stationsWithin} from './beside.js'
import {updateVisibleOnly} from '../render/gpu/still.js'
import {mains} from '../render/mains.js'
import {initialLevel,levelAt,startGraphics,startingReduction,limitedMemory,recommended} from '../render/levels.js'
import {stationOnMains} from '../render/dress.js'
import {model,rideBegun,rideNears} from '../render/models.js'
import {plannerSteps,queueMobileStartup} from '../render/mobile-startup.js'
import {fitKulosaariService} from '../stations/metro/kulosaari/native-a.js'
import {prepareSourceEastAccess} from '../stations/metro/admission/source-east-atlas.js'
import {Ground,SIZE,bytes,cellKey} from "../town/ground/spatial.js"
import {holds} from "../town/ground/earth.js"
import {LIE_SIDE,LIE_STEP,createLie} from '../town/ground/lie.js'
import {section} from "../town/bridges/index.js"
import {createEscalatorView} from '../stations/parts/escalator/index.js'
import {streetArtwork} from '../town/landmarks/kaisa/index.js'
import {crossedStreetPortal,StreetPortals,type StreetPortal} from '../stations/parts/access/street-portal.js'
import {bindNativeStreetDoors,disposeUnadmittedNativeStreet,nativeStreetAdmission,type NativeStreetActivation,type PreparedNativeStreetStage} from '../stations/metro/admission/native-activation.js'
import {extendNativeStreetRenderers,registerNativeStreetRenderers} from '../stations/metro/admission/native-renderer.js'
import {comingDoors} from '../stations/metro/admission/coming-doors.js'
import {checkPassageOwner} from '../stations/metro/admission/native-west.js'
import {askAhead,cityFetch,forgetAhead} from '../core/ahead.js'
import {cityFiles} from '../stations/metro/admission/release.js'
import type {createTrace} from '../core/trace.js'
import {cityRevision,cityProducer} from '../core/city-url.js'
import {activateReleasedEast,easternParts,guardTiles,decodeEastAsset,eastAccess,eastAsset,nativeStreetPair} from '../stations/metro/admission/contract.js'
import {canSharpen,createCadence,drawingRatio} from '../render/cadence.js'
import {installFilm} from '../render/film.js'
import {awake} from '../render/lit-windows.js'
import {createLamplight,usePhoneLamps} from '../render/lamplight.js'
import {markets} from './market.js'
import {pavement} from './pavement.js'
import {frontWalks} from '../town/buildings/shopfronts/pavement.js'
import {lampPlaces} from '../render/optics/lamp-places.js'
import {createFlags} from '../town/streets/flags/index.js'
import {hangingLight} from '../town/streets/hanging-lamps.js'
import {shine,swingingLamps} from './street.js'
import {createSignals} from '../town/streets/signals/index.js'
import {dryHalls,sheltered} from '../town/landmarks/asema/hall-plan.js'
import {dryTunnels,tunnelSea,underTracks} from '../stations/rail/central-tunnel-plan.js'
import {createSharing} from '../travel/sharing/index.js'
import {trackbeds} from '../travel/trackbeds.js'
import {createHarbour} from '../town/water/boats/harbour.js'
import {createMarine} from '../town/water/boats/index.js'
import {createArcs,type Runner} from '../life/winter/arcs.js'
import {pressed,pressWires,restWires} from '../town/track/wires/lift.js'
import {createWinter} from '../life/winter/index.js'
import {createTraces} from '../life/winter/traces.js'
import {ageTraces,traced} from '../render/traces.js'
import {Happenings} from './ears/happenings.js'
import {createLeafy,createWake} from '../life/winter/wake.js'
import {createCaps,shelteredBy} from '../life/winter/caps.js'
import {awnings} from '../life/winter/awnings.js'
import {createFalls} from '../life/winter/falls.js'
import {createLitter} from '../life/winter/litter.js'
import {createAnswers} from '../life/answers/index.js'
import {railsOf} from '../life/answers/rails.js'
import {createHetki} from '../life/encounters/index.js'
import {createScenes} from '../life/sketches/index.js'
import {setSmallCrowd} from '../life/people/budget.js'
import {createOptics} from '../render/optics/index.js'
import {metresToRoom} from '../render/optics/rooms.js'
import type {Still} from './still.js'
import type {MovingCar} from '../render/optics/velocity.js'
import {COMPUTER,untilWhole} from '../render/whole.js'
import {createDisplay,type Display} from '../render/gpu/display.js'
import {loadScans,lying,scanned,surfaceWater} from '../render/materials.js'
import {packedSheets} from '../town/flora/packed.js'
import {unported} from '../render/gpu/unported.js'
import {MOVING,WINDOW,tunnelLamps} from '../render/gpu/lamplight.js'
import {cabBeams,type Lamp} from '../render/optics/lamps.js'
import {createFullBeam} from './full-beam.js'
import {FROM_STREET,createStanding,saloonLight} from './saloon-light.js'
import type {Cabin,CinemaFrame} from '../render/optics/cinema.js'
import {WorkCars} from '../travel/workcars.js'
import {createYard} from '../vehicles/workcars/index.js'
import {createFarTrains} from '../vehicles/long-distance/index.js'
import {passingGlass} from '../render/rainlight/fronts.js'
import {createSkins} from '../town/buildings/skin/map.js'
import {createRainlight} from '../render/rainlight/index.js'
import {pane as windowPane} from '../render/rainlight/shaders.js'
import {createSurroundings} from '../render/rainlight/views.js'
import {createBehind} from '../render/behind.js'
import {splitStoreys} from '../render/storeys.js'
import {createHold,type Drawn} from '../render/hold.js'
import {createEyes} from '../render/unseen.js'
import {watchSea} from '../render/unseen-sea.js'
import {createSettle} from '../render/settle.js'
import {buildForChoice} from '../render/ready-made.js'
import {buildEarly,firstGuess,firstOfViews,firstShadows} from './early.js'
import {createWarmup,type View} from './warm.js'
import * as T from 'three'
import {asset,file} from '../town/ground/files.js'
import {Session,helsinkiTime,stopPoint,type StartOptions,type JourneyInput,type Pedestrian} from '../travel/session.js'
import {timetabled,type Departures} from '../stations/rail/departures.js'
import {railheadAt} from '../travel/railhead.js'
import {Cab} from '../travel/drive.js'
import {shortPlatforms} from '../vehicles/stock.js'
import {isTrain} from '../vehicles/train-type.js'
import {driverSeat} from '../vehicles/desk/console.js'
import {enter,lookThrough,seated} from '../vehicles/desk/driver.js'
import {createDeskShade} from '../vehicles/desk/shade.js'
import {atPlatforms,type AtPlatform} from '../vehicles/long-distance/spec.js'
import {Points,routesFrom,mod,smooth,type Pose} from '../core/route.js'
import {tuckAway} from '../core/tuck.js'
import {SHORT_PATHS,fromShort} from '../core/short.js'
import {askEarly,dedupeReads} from '../core/early.js'
import {part as fetched} from '../core/part.js'
import {patiently} from '../core/patient.js'
import {DutyTable,surfaceRoutes} from '../travel/duties.js'
import {fitBridges} from '../town/bridges/index.js'
import {createSoundscape} from '../audio/index.js'
import {createEars} from './ears/index.js'
import {createFixtures} from './ears/fixtures.js'
import {stopCalls} from '../audio/speech.js'
import {createDays} from '../render/days.js'
import {createPassing,LOOKS,type Look} from '../render/passing.js'
import {createBlizzard} from './blizzard/index.js'
import {createWetness,falling as fallsNow,rainfall,wetness} from '../render/wetness.js'
import {autumnIn} from '../render/year.js'
import {cleared,createWinterDay} from '../render/winter-day.js'
import {createSky,sunPosition,type Sky,type SkyTime} from '../render/weather.js'
import {createLighting} from '../render/lighting.js'
import {stationList} from '../stations/list.js'
import {joinStreets,type StationHall,type StationRoom,type StreetFit} from '../stations/room.js'
import {CityView,cityFoundations,type CityFit} from './city.js'
import {Fleet,INSIDE,loadOperatorMark,loadValmet,type Ride} from './fleet.js'
import {Lens} from './lens.js'
import {glows,posts,wires} from './clearance.js'
import {stopSolids} from '../town/stops/footprint.js'
import {createScreen} from '../render/screen.js'
import {createShadows} from '../render/shadows.js'
import {wetGlass} from '../render/wet-glass.js'
import {showers} from '../render/showers.js'
import {createRain} from '../render/rain/index.js'
import {farView} from './far-view.js'
import {Neighbours,wildlifeLines} from './street.js'
import {wildlifeSteps} from '../life/wildlife/index.js'
import type {TrafficData} from '../life/traffic/index.js'
import {clearSky,createMidnight,homesOf,homesUp} from './midnight/index.js'
import {budgetOf} from './midnight/fire.js'
import {createShow,type MidnightShow} from './midnight/show.js'
import {createHush} from './hush/index.js'
import {createThunderstorm} from './storm/index.js'
import type {Midnight} from '../core/midnight.js'
import {Nights} from '../core/nights.js'
import {Calendar,awningsOut,dayAfter} from '../core/calendar.js'
import {furled} from '../town/buildings/shopfronts/cloth.js'
import {createStreets,createStreetsSteps} from '../life/traffic/flow/streets.js'
import {allRoads} from '../life/traffic/flow/roads.js'
import {decorate} from '../town/buildings/decoration.js'
import type {RideSurface} from './metro-world.js'
import {hallOver} from '../stations/parts/platforms/hall-over.js'
import {createTrack} from '../town/track/index.js'
import {deferAdverts} from '../town/adverts/sheet.js'
import {readWorld,walkerNetwork,decodeWalkersOffThread,decodeTraffic,decodeTrafficOffThread,roads} from './scene-data.js'

setPassengerPainter(paintPassengers)

/** Whether a roof of the central station or the ground under its tracks is overhead. */
const roofed=({x,y,z}:{x:number,y:number,z:number})=>sheltered(x,z,y)||underTracks(x,z,y)

export interface StageSettings {
  graphics:number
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
  /** Season and weather follow Helsinki. */
  live?:boolean
  /** The player's own starting time in the service week, or null for the time in Helsinki. */
  time:number|null
}
type SceneFrame=SkyTime & {
  clock:number; walker:Pedestrian|null; metroRide?:boolean; night:number; watery?:number
  exposed?:CinemaFrame['exposed']; cars?:CinemaFrame['cars']; tram?:CinemaFrame['tram']; people?:CinemaFrame['people']; road?:CinemaFrame['road']; dynamicLamps?:readonly Lamp[]; glows?:readonly Lamp[]; cabin?:Cabin|null; roofed?:CinemaFrame['roofed']; sheltered?:CinemaFrame['sheltered']; inHall?:number; carriage?:CinemaFrame['carriage']; tracking?:boolean; hours?:boolean
  trains?:Session['traffic']; own?:{key:string; s:number; doors?:number; run?:Coupled}|null; far?:readonly AtPlatform[]
  /** Whether houses hide who stands here. */ covered?(x:number,y:number,z:number):boolean
  contactHeight(p:{x:number; y:number; z:number}):number
  ride?:Ride
  /** Only while rockets fly over the town. */ midnight?:Midnight
}
type StageStart=StartOptions|{mode:'menu'}
/** Milliseconds between two collections while the city is built in the planner. */
const TIDY=2500
export const nextPaint=()=>new Promise<number>(requestAnimationFrame)
export const titleStart=4306
/** What stands this near to an arriving player, in metres, is ready before the loading cover goes. */
const AROUND=50
/** Milliseconds that a journey may wait for what else would change before the eyes of the player. */
const HOLD=500
/** Milliseconds between two groups of a station that is built during a ride. */
const BREATH=250
const SEASON_WIND:Record<SkyTime['season'],number>={spring:1,summer:.88,autumn:1.22,winter:1.12}
function seasonalWind(season:SkyTime['season'],{wind}:Pick<Look,'wind'>,t:number){
  const base=wind*SEASON_WIND[season]
  return Math.max(.15,Math.min(2.5,base+.12*Math.sin(t*.19)*Math.sin(t*.07)))
}

// Rail pose beside the eye. A long tram bends, so its centre is no guide here.
function nearCar(route:Pick<Session['route'],'pose'>,s:number,eye:T.Vector3){
  const middle=route.pose(s)
  const along=T.MathUtils.clamp((eye.x-middle.x)*middle.tx+(eye.z-middle.z)*middle.tz,-26,26)
  return {...route.pose(s+along),along}
}

export function drawEnclosedMetro(scene:T.Scene,root:T.Group,sky:Pick<Sky,'sun'|'fill'>,
  layers:Pick<CityView['layers'],'objects'|'landmarks'>,shadow:Pick<Display['shadowMap'],'autoUpdate'|'needsUpdate'>,draw:()=>void){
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
export function drawSealed(outdoors:readonly Pick<T.Object3D,'visible'>[],draw:()=>void,
  shadow?:Pick<Display['shadowMap'],'autoUpdate'|'needsUpdate'>){
  const seen=outdoors.filter(o=>o.visible),before=shadow&&{autoUpdate:shadow.autoUpdate,needsUpdate:shadow.needsUpdate}
  for(const o of seen)o.visible=false
  if(shadow)shadow.autoUpdate=shadow.needsUpdate=false
  try{draw()}
  finally{
    for(const o of seen)o.visible=true
    if(shadow)Object.assign(shadow,before)
  }
}

// The Metro needs these before the menu opens, but only after the tracks are read. Asked for at once, they arrive meanwhile.
const metroFiles=['trunk/release.json','trunk/city.json','trunk/metro.rc','trunk/metro-world.rc','matinkyla.json','kivenlahti.json','vuosaari.json','mellunmaki.json']

export interface PlannerData {
  subway?:import('../travel/metro/data.js').MetroData
  meta:ReturnType<typeof readWorld>['meta']
  routes:ReturnType<typeof surfaceRoutes>
  table:DutyTable
  network:unknown
  preview():Session
}

export async function makeStage(canvas:HTMLCanvasElement,settings:StageSettings,progress:(value:number)=>void,stationRooms:NativeStreetActivation,lost?:Display['lost'],story?:Pick<ReturnType<typeof createTrace>,'step'|'extend'>,onRoutes?:(data:PlannerData)=>void,launch?:Promise<void>,opening?:Pick<SkyTime,'hour'|'season'|'weather'>,planning?:()=>boolean,cautious=false,begins?:()=>{key:string;index:number}|undefined,/** The line of the tram trip that was chosen. */ line?:()=>string|undefined){
  deferAdverts(true)
  try{
  // Do not keep a GPU context resident while large mobile startup bundles
  // are being decoded and native entrance geometry is being assembled.
  const note=(step:string)=>story?.step(step)
  // The display chooses its lamp textures at creation. Select the same
  // budget as the materials before starting the parallel desktop load.
  let reduction=startingReduction(settings.graphics)
  let level=startGraphics(settings.graphics-reduction)
  const compact=level.compact
  const displayP=limitedMemory?undefined:createDisplay(canvas,lost,note)
  progress(.08)
  // Only count the bundles in the initial download phase.
  const totalWeight=limitedMemory?9:14
  // Stations are prepared while files are still on their way, so both move the bar.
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
  // What stands half empty when the city comes stays half empty for the whole ride, so a phone tidies between the steps.
  const tidy=async()=>{if(limitedMemory)await collect()}
  // Now and then while somebody plans a journey or rides. While one loads, `prepare` has its own moments for it.
  let busy=!launch
  /** Nothing on the way that a short stop of the picture would spoil. */
  let calm=()=>true
  if(launch)void launch.then(()=>{busy=true})
  if(limitedMemory){
    keepTidy(()=>1500,undefined,()=>busy||document.hidden)
    sweep(20000,undefined,undefined,undefined,()=>calm())
  }
  let metroUnavailable=false
  // The routes need these in turn, so have them come together with the files. Their readers hear of a failure.
  if(launch){
    for(const module of [import('./west-extension.js'),import('./east-extension.js'),easternParts()])module.catch(()=>{})
    askAhead(guardTiles)
  }
  const getBytes=(name:string)=>patiently(async()=>{
    const response=await cityFetch(asset(name),{redirect:'error'})
    if(!response.ok)throw Error('Missing released city role '+name)
    return response.arrayBuffer()
  })
  let stopRegional:(()=>void)|undefined
  const inventoryP=cityRevision&&cityProducer?cityFiles(cityRevision,cityProducer,getBytes).then(r=>{
    if(!r.regional)return r
    const deduped=dedupeReads(launch?r.regional:askEarly(r.regional,metroFiles))
    stopRegional=deduped.stop
    return {...r,regional:deduped.source}
  }).catch(error=>{
    metroUnavailable=true
    console.warn('Metro release unavailable',error)
    return undefined
  }):Promise.resolve(undefined)
  const releaseP=inventoryP.then(r=>r?.legacy)
  const activeP=inventoryP.then(r=>r?.legacy??r?.regional)
  const stored=(name:string)=>activeP.then(r=>r?r.checked(name):getBytes(name))
  const read=(name:string)=>activeP.then(r=>r?r.checked(name).then(decodeEastAsset):file(name))
  const bulkLoad=queueMobileStartup(limitedMemory,nextPaint)
  // Wait just once for a quiet planner or an immediate departure. Later
  // boundaries check for new input before continuing the very same build.
  let idle=launch&&planning?plannerSteps(launch,planning):undefined
  if(launch)void launch.then(()=>{idle=undefined})
  /** Work through these steps, with a pause between them in the planner. */
  async function inSteps<T>(steps:Work<T>){
    for(;;){
      const step=steps.next()
      if(step.done)return step.value
      if(idle)await idle()
    }
  }
  /** Between the heavy parts of the build, have Safari let go of what they left behind. It does so beside the next part, and
   * waiting for it would take a second each time. */
  let tidied=performance.now()
  /** The streets of the chosen stop stand and nothing is left over from building them. */
  let ready=false
  let expectTiles=()=>{}
  const settleDown=async()=>{
    if(!idle)return
    expectTiles()
    if(performance.now()-tidied>=TIDY){
      tidied=performance.now()
      void tidy()
    }
    await idle()
  }
  const start=idle?.()??launch
  const atPlanner=<T>(read:()=>Promise<T>)=>start?start.then(read):read()
  const cityP=trackLoad(activeP.then(r=>r?.city??file('city.json')),.5)
  const extrasP=cityP.then(cityRaw=>{
    const extras=cityRaw&&typeof cityRaw==='object'&&'extras' in cityRaw&&Array.isArray(cityRaw.extras)?cityRaw.extras:[]
    const has=(name:string)=>extras.includes(name)
    async function metroData(){
      const release=await releaseP
      if(release)return activateReleasedEast(release)
      // Keep trams usable when the reviewed Metro release isn't available.
      throw Error('The released Metro pair could not be verified')
    }
    return {
      street:atPlanner(()=>Promise.all([
        has('piers.rc')?trackLoad(read('piers.rc'),.5):undefined,
        has('signals.rc')?trackLoad(read('signals.rc'),.5):null,
        has('marine.rc')?trackLoad(read('marine.rc'),.5):undefined,
      ])),
      metro:has('metro.rc')?trackLoad(metroData().catch(error=>{
        metroUnavailable=true
        console.warn('Metro unavailable',error)
        return undefined
      }),.5):undefined
    }
  })
  async function loadWalkers(){
    const region=(await inventoryP)?.regional
    if(region)return decodeWalkersOffThread(await region.checked('walkers.rc'))
    const walkers=await read('walkers.rc')
    if(!walkerNetwork(walkers))throw Error('Invalid walkers.rc pedestrian network')
    return walkers
  }
  // A city with the short form of its paths loads a third of the bytes.
  const loadPaths=async()=>{
    const region=(await inventoryP)?.regional
    if(region?.roles.includes(SHORT_PATHS)){
      const paths=fromShort(await read(SHORT_PATHS),region.hashMap['paths.rc'])
      if(paths)return paths
      console.warn('The short paths belong to other paths')
    }
    return read('paths.rc')
  }
  const pathsP=trackLoad(bulkLoad(loadPaths),4)
  const farP=atPlanner(()=>trackLoad(read('horizon.rc'),.5))
  // The planner needs the checked routes and timetable. Street traffic, facades
  // and a graphics device can finish independently while someone chooses a line.
  const routesP=Promise.all([
    cityP,pathsP,trackLoad(read('timetable.rc'),1),trackLoad(read('network.rc'),.5),extrasP.then(e=>e.metro)
  ])
    .then(async([cityRaw,pathsRaw,timetable,network,originalMetro])=>{
      let metro=originalMetro
      const installed=(await inventoryP)?.regional
      // The regional city has more stations than any one journey sees. Build
      // the outer rooms and rails on approach, on every device. The native
      // trunk rooms below stay eager on desktop, where one takes several frames.
      const onApproach=limitedMemory||!!installed
      const rawTrunk=installed?await (await fetched(import('./west-extension.js'))).archivedFiles(installed.checked):await releaseP
      const dedupedTrunk=rawTrunk?dedupeReads(rawTrunk):undefined
      const trunkFiles=dedupedTrunk?.source
      if(installed&&trunkFiles)metro=await activateReleasedEast(trunkFiles)
      const exactManifest=eastAsset(metro,'city.json')
      const {meta,paths}=readWorld(!installed&&exactManifest?await decodeEastAsset(exactManifest):cityRaw,pathsRaw)
      paths.bridges=fitBridges(paths.bridges,paths.routes)
      const rails=routesFrom(paths),routes=surfaceRoutes(rails,paths.turns),table=new DutyTable(routes,timetable,paths.turns,paths.sharing?.meets,paths.sharing?.opposed)
      table.sharing=createSharing(paths.sharing,routes)
      const works=table.works=new WorkCars(table)
      const planner={meta,routes,table,network,preview:()=>new Session(routes,table,new Ground(meta,paths,section))}
      const western=installed?await (async()=>{
        if(!metro||!exactManifest)throw Error('Western service needs the verified trunk')
        const {westernTracks}=await fetched(import('./west-extension.js'))
        const [inner,outer]=await Promise.all([installed.checked('matinkyla.json'),installed.checked('kivenlahti.json')])
        return {base:metro,extension:await westernTracks(metro,inner,outer)}
      })():undefined
      // Use the same checked timetable for the map and the journey. Only the
      // scenery has to wait for the player to choose a train.
      const pair=western&&installed?await (async()=>{
        const {readEasternTracks}=await fetched(import('./east-extension.js'))
        return readEasternTracks({...western.base,...western.extension},installed.checked)
      })():undefined
      // Many releases of the same tracks stay loaded, and few builders read them again.
      tuckAway([metro,western?.extension,pair?.tracks,pair?.south,pair?.north].flatMap(part=>part?[...part.directions,...'vuosaariDirections' in part&&part.vuosaariDirections||[]]:[]),['points'])
      onRoutes?.({...planner,subway:pair&&western?{...western.base,...western.extension,...pair.tracks}:metro})
      if(launch)await start
      return {western,pair,meta,paths,rails,routes,table,network,works,metro,installed,onApproach,dedupedTrunk,trunkFiles,exactManifest}
    })
  const [plan,earlyDisplay,[piersRaw,signalsRaw,boats],earlyTraffic,earlyWalkers,fronts]=await Promise.all([
    routesP,displayP,extrasP.then(e=>e.street),
    limitedMemory?undefined:trackLoad(inventoryP.then(r=>r?.regional?undefined:read('traffic.rc')),2),
    limitedMemory?undefined:trackLoad(inventoryP.then(r=>r?.regional?undefined:loadWalkers()),3),
    atPlanner(()=>trackLoad(read('fronts.json').catch(error=>activeP.then(r=>{if(r)throw error;return {tiles:{}}})),.5)),
    atPlanner(()=>inventoryP.then(r=>r?.regional?false:loadOperatorMark().catch(()=>false))),
  ])
  await tidy()
  if(idle)await idle()
  const scene=new T.Scene()
  // The world origin never moves. Re-composing this identity every pass
  // forces Three to multiply even the frozen city meshes again.
  scene.matrixAutoUpdate=false
  updateVisibleOnly(scene)
  const camera=new T.PerspectiveCamera(54,innerWidth/innerHeight,.065,8000)
  // A phone's city is small, and finding out what the houses hide costs as much as it saves.
  const screen=createScreen(scene,camera,!compact)
  const caption=document.getElementById('speech-caption')
  const calls=stopCalls()
  const talk:{on?:(talking:boolean)=>void}={}
  let watery=.04,trafficBed=.04
  const sound=createSoundscape(line=>{
    talk.on?.(line!==null)
    if(!caption)return
    caption.textContent=line??''
    caption.hidden=line===null||!settings.captions
  },compact)
  const {meta,paths,rails,routes,table,network,works,installed,onApproach,dedupedTrunk,trunkFiles,exactManifest}=plan
  let {metro}=plan
  if(piersRaw)paths.piers=piersRaw
  const signals=createSignals(signalsRaw)
  scene.add(signals.group)
  advance(.02)
  await nextPaint()
  const quality=level.stations
  const continuous=new Set(exactManifest&&metro?.stations.length===16?metro.stations.map(s=>s.id):[])
  const stamp=installed&&trunkFiles?trunkFiles:{revision:cityRevision,appSource:cityProducer}
  const reviewedDoors=nativeStreetAdmission(stamp,nativeStreetPair(metro),stationRooms.contract,metro?.stations??[])
  const modules=await Promise.all(stationList.filter(station=>installed||!station.regional).map(async({id,load})=>({id,...await fetched(load())})))
  if(idle)await idle()
  let westRooms:readonly StationRoom[]=[]
  if(installed){
    // The railway supplement owns both tracks and the deck. The generic
    // arched crossing otherwise puts pavement through the train floor.
    paths.crossings=paths.crossings.filter(d=>d.way!=='w466088453')
  }
  const artwork=streetArtwork(paths)
  const surfaceKeys=new Set(Object.keys(routes))
  let portals:StreetPortals|undefined
  let preparedStreet:PreparedNativeStreetStage|undefined
  const nativeRoomFailures=new Map<string,string>()
  advance(.05)
  // A phone builds the Metro stations beside the tram line of the trip. Building all of them leaves more than a gigabyte of
  // scraps behind. The others follow when a trip, a walk or the Metro comes near them.
  const beside=(key:string|undefined)=>key&&reviewedDoors?stationsBeside(key,routes,reviewedDoors):new Set<string>()
  const firstStations=limitedMemory&&compact?beside(line?.()):undefined
  // Prepare the street rooms before either extension copies the trunk stations.
  let candidates:readonly StreetPortal[]=[]
  if(reviewedDoors&&metro&&continuous.size){
    try{
      if(stationRooms.prepare){
        if(!trunkFiles)throw Error('Verified original Stage files are required for native rooms')
        preparedStreet=await stationRooms.prepare({files:trunkFiles,terrain:installed,metro,scene,footing:new Ground(meta,paths,section),surfaceKeys,wanted:firstStations&&(station=>firstStations.has(station))})
      }
      candidates=limitedMemory&&preparedStreet?.buildCooperatively?
        await preparedStreet.buildCooperatively(()=>idle?idle():nextPaint(),quality,metro.stations,artwork,reviewedDoors):
        (preparedStreet?.build??stationRooms.build)(quality,metro.stations,artwork,reviewedDoors)
    }catch(error){
      preparedStreet?.dispose()
      preparedStreet=undefined
      console.warn('Native Metro preparation unavailable',error)
    }
  }
  if(idle)await idle()
  const waiting:ReadonlySet<string>=preparedStreet?.waiting??new Set()
  /** The reviewed doors of the stations that stand. */
  const built=reviewedDoors?.filter(d=>!waiting.has(d.station))
  const {western,pair}=plan
  const eastern=western&&installed
    ?await (await fetched(import('./east-extension.js'))).prepareEast({...western.base,...western.extension},'both',meta,installed.checked,true,pair):undefined
  if(idle)await idle()
  const eastScenery=eastern?.scenery
  if(eastern?.ground)Object.assign(meta,eastern.ground.meta)
  for(const id of eastScenery?.walks.keys()??[])continuous.add(id)
    if(reviewedDoors&&metro&&candidates.length){
    try{
      for(const [id,why] of preparedStreet?.unavailable??[])nativeRoomFailures.set(id,why)
      if(nativeRoomFailures.size)console.warn('Held native Metro entrances',JSON.stringify(Object.fromEntries(nativeRoomFailures)))
      const available=built!.filter(d=>!nativeRoomFailures.has(d.entrance))
      portals=new StreetPortals([...bindNativeStreetDoors(available,candidates),...(eastScenery?.doors??[])],continuous,surfaceKeys,
        new Set(available.filter(d=>d.entry==='exit-only').map(d=>d.entrance)),
        new Set(available.filter(d=>d.entry==='geometry-only').map(d=>d.entrance)))
      registerNativeStreetRenderers(portals,scene,metro,stamp,stationRooms.contract,
        new Map([...nativeRoomFailures,...reviewedDoors.filter(d=>waiting.has(d.station)).map(d=>[d.entrance,'not built yet'] as const)]),eastScenery?.doors)
    }catch(error){
      disposeUnadmittedNativeStreet(candidates)
      preparedStreet?.dispose()
      preparedStreet=portals=undefined
      // A bad fit fails the native roster as one unit; the original city,
      // timetable, and tram modes remain available instead of half a room.
      console.warn('Native Metro rooms unavailable',error)
    }
  }
  if(built&&metro)checkPassageOwner(built,portals,scene,metro)
  const doors=portals?.doors??[],components=portals?.components??[]
  advance(.12)
  if(idle)await idle()
  const nativeCenter=reviewedDoors?metro:undefined
  const halls:StationHall[]=[]
  if(portals&&preparedStreet&&trunkFiles&&metro)for(const {id,hall} of modules)if(!waiting.has(id))try{
    if(hall&&idle)await idle()
    const made=await hall?.({portals,metro,scene,quality,files:trunkFiles,terrain:installed})
    if(made)halls.push(made)
  }catch(error){
    nativeRoomFailures.set(id,String(error))
    console.warn('Held the hall of station '+id,error)
  }
  if(idle)await idle()
  const display=earlyDisplay??await createDisplay(canvas,lost,note)
  /** The journey now builds what is left by itself, or there is none. */
  let ownShaders=false
  const {device}=(display as unknown as {backend:{device?:GPUDevice}}).backend
  const readyMade=limitedMemory&&!cautious&&launch&&begins&&device&&display.api==='WebGPU'&&settings.graphics===recommended?
    buildForChoice(device,()=>begins()?.key.split('-')[0],(opening??settings).season,()=>!ownShaders).then(built=>{if(built!==undefined)note(built+' shaders built from the list')},error=>console.warn('No shaders were built from the list',error)):undefined
  if(idle)await idle()
  if(compact||display.api==='WebGPU')installFilm(display)
  const seaCuts=()=>[...components.map(d=>d.seaCut?.()),...western?modules.map(station=>station.sea?.(western.extension.stations)):[],...halls.map(hall=>hall.sea),tunnelSea()]
  const seaCut=[...seaCuts(),preparedStreet?.ahead?.sea]
  // The sea of a phone has no waves, so its openings are flat outlines. The few with a round side stay text.
  const area=[-1e5,-1e5,1e5,1e5] as const,holes=compact?await sliced(readHoles(seaCut.join(''),area),idle):undefined
  const sky=createSky(scene,display,holes?.rest??seaCut.join(''),holes?.solids)
  usePhoneLamps(compact,sky.u)
  const shadows=createShadows(display,sky.sun,screen.restore)
  const startSun=()=>{if(limitedMemory&&display.api==='WebGPU'&&level.shadows)shadows.start(note)}
  const streetAccess=portals?{portals,doors}:undefined
  let metroNetwork=nativeCenter&&preparedStreet&&streetAccess?{
    data:nativeCenter,root:new T.Group(),
    surface:undefined as ((clock:number,eye:T.Vector3,concourseAudio?:AudioContext,aboard?:boolean)=>void)|undefined,
    /** How near the eye is to a platform, from 0 to 1. */
    platform:0,roof:0,
    /** The detailed trains around the eye, the player's own first. */
    trains:[] as readonly MovingCar[],
    /** The car that the eye sits in. */
    carriage:undefined as CinemaFrame['carriage'],
    roofed:undefined as CinemaFrame['roofed'],
    sheltered:undefined as CinemaFrame['sheltered'],
    inHall:0,
  }:undefined
  if(metroNetwork){
    metroNetwork.root.name='Metro'
    metroNetwork.root.matrixAutoUpdate=false
    scene.add(metroNetwork.root)
  }
  if(idle)await idle()
  const eastPrep=preparedStreet&&trunkFiles&&metro?await prepareSourceEastAccess(trunkFiles,metro,scene,installed).catch(error=>{console.warn('Original East Metro owners unavailable',error);return undefined}):undefined
  advance(.16)
  const far=farView(meta,await farP,stored)
  await nextPaint()
  const fitted:Parameters<NonNullable<CityFit['fitLandmark']>>[]=[]
  let lastOpening:Promise<unknown>=Promise.resolve(),buildable=()=>{}
  const canBuild=new Promise<void>(resolve=>{buildable=resolve}),unbuilt=new Set(waiting),arriving=new Set<string>(),openings=new Map<string,Promise<void>>()
  /** Builds these stations if nobody has, one group after another. Nobody sees any of them before it is done. */
  async function openStations(stations:Iterable<string>){
    const all=[...stations],these=new Set(all.filter(station=>unbuilt.delete(station)))
    if(these.size){
      for(const station of these)arriving.add(station)
      const opening=Promise.all([lastOpening,canBuild]).then(()=>addStations(these)).catch(error=>{
        for(const d of reviewedDoors??[])if(these.has(d.station))nativeRoomFailures.set(d.entrance,String(error))
        console.warn('Native Metro rooms unavailable',error)
      }).finally(()=>{for(const station of these)arriving.delete(station)})
      lastOpening=opening
      for(const station of these)openings.set(station,opening)
    }
    await Promise.all(all.map(station=>openings.get(station)))
  }
  const doorStreets:StreetFit={
    cut:(x,z,size,fitted)=>components.map(d=>fitted&&d.groundCuts?'':d.terrainCut(x,z,size)).join(''),
    near:(x,z,size)=>components.map(d=>d.nearTerrainFragment?.(x,z,size)??'').join(''),
    async fitTile(tile){
      if(!portals)return tile
      // Its stations change the ground, so they come first.
      if(waiting.size||openings.size)await openStations(stationsAt(tile,SIZE,reviewedDoors??[]))
      return portals.fitTile(tile)
    },
    tileBytes:preparedStreet?.tileBytes,
  }
  const streets=joinStreets(()=>[doorStreets,eastPrep?.street??{},
    ...halls.map(hall=>hall.street??{}),...westRooms.map(room=>room.street)])
  const fit:CityFit={...streets,
    shells:[...new Set([...metro?modules.flatMap(station=>station.shells??[]):[],...doors.flatMap(d=>d.replaces??[]),...reviewedDoors?.flatMap(d=>waiting.has(d.station)?d.replaces??[]:[])??[]])],
    fitLandmark:(landmark,group)=>{
      fitted.push([landmark,group])
      for(const d of components)d.fitLandmark?.(landmark,group)
    },
  }
  const parts=new Set([...doors.flatMap(d=>d.parts??[]),...preparedStreet?.ahead?.parts??[],...eastPrep?.parts??[]])
  const options={scene,blendStreets:display.api==='WebGPU',meta,paths,horizon:far,weather:sky,level,screen,
    metro,regional:installed?metro:undefined,branches:pair?[...pair.north.directions,...pair.south.directions]:[],fit,parts,stations:modules.flatMap(station=>station.scenery??[]),signals:signals.heads,trees:packedSheets(display)}
  const steps=cityFoundations(options)
  if(idle)await idle()
  const foundation=await inSteps(steps)
  // Where Safari has closed the game before, the rest waits until the journey is chosen, and the page holds less meanwhile.
  if(cautious&&launch)await launch
  const city=new CityView(options,foundation)
  void city.flora.load(opening?.season??settings.season)
  for(const door of components)if(door.groundCuts)
    city.rata?.shareGround(door.groundCuts,[door.group,...city.scenery.flatMap(({station,room})=>station===door.station&&room||[])])
  for(const hall of halls)hall.mount?.(city.layers.landmarks,city.replacements)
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
  for(const {group} of halls)if(group)scene.add(group)
  if(portals)scene.add(...components.map(d=>d.group))
  const joinedDoors=new Set(doors.filter(d=>nativeCenter&&portals&&d.join?.(portals,scene,nativeCenter,city)))
  if(portals||closedEast?.length)city.ground.passageContact=(from,x,z)=>{
    if(closedEast?.some(r=>!(metroNetwork&&sourceEast?.canEnter(r.id))&&crossedStreetPortal({point:r.street,outward:r.outward,halfWidth:1.32},from,[x,from[1],z],true)))return false
    return portals?.pavement(from,x,z)
  }
  city.ground.passageSurface=portals
  city.flora.canopyLight.value=sky.u.canopyLight.value
  /** The place where the journey on the trip page would begin. */
  const place=()=>{
    const choice=begins?.(),route=choice&&routes[choice.key],stop=route?.stops[choice!.index]
    return route&&stop?{name:choice!.key+' '+choice!.index,pose:route.pose(stop.s)}:undefined
  }
  const chosen=()=>idle?place():undefined
  // Its tiles come while the rest is built, which takes longer.
  let expected=''
  expectTiles=()=>{
    const place=chosen()
    if(!place||place.name===expected)return
    expected=place.name
    void openStations(beside(line?.()))
    city.expect(place.pose)
  }
  expectTiles()
  progress(.45)
  await nextPaint()
  await tidy()
  if(idle)await idle()
  const details=decorate(city,fronts,compact?undefined:sky.u),skins=initialLevel.passes===3?createSkins(fronts):undefined
  if(details.units)scene.add(details.units.group)
  // Static eastern scenery uses the original surveyed chainages. Rebase only the train and bore data.
  if(western)metro=Object.assign(western.base,western.extension)
  // The archived scenery above still uses the original chainages.
  if(eastern&&metro){
    Object.assign(metro,eastern.tracks)
    scene.add(eastern.scenery.group)
  }
  if(western&&metro)fitKulosaariService(metro,doors)
  westRooms=await (async()=>{
    const rooms:StationRoom[]=[]
    if(!metro)return rooms
    const {stations}=metro,{ground,reader,suppressed}=city
    // One after another, because each one wraps the pavement of the last.
    for(const {open} of modules)if(open){
      await settleDown()
      rooms.push(await open({stations,quality,onApproach,ground,reader,suppressed}))
    }
    return rooms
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
  if(city.ground.passageContact)doorWalls(city.ground,streetDoors(portals,westRooms,sourceEast?.gates),stationModels({
    portals,halls,westRooms,scenery:city.scenery,groups:[city.east?.group,eastern?.scenery.group]}))
  const rooms=city.scenery.flatMap(({room})=>room??[])
  if(limitedMemory){
    for(const root of [metroNetwork?.root,city.east?.group,...rooms,
      eastern?.scenery.group,...components.map(d=>d.group),...westRooms.map(room=>room.group)]){
      if(!root)continue
      await settleDown()
      packStationLighting(root)
    }
    // The others are built on the way there.
    builder.built.add(packStationLighting)
  }
  // Phones have no nights without current.
  if(initialLevel.detail>1){
    for(const root of [metroNetwork?.root,city.east?.group,...rooms,eastern?.scenery.group,...halls.map(h=>h.group),...components.map(d=>d.group),...westRooms.map(room=>room.group)])if(root)stationOnMains(root)
    builder.built.add(stationOnMains)
  }
  const stationShapes=()=>[metroNetwork?.root,eastern?.scenery.group,...halls.map(h=>h.group),
    ...components.map(d=>d.group),...westRooms.map(room=>room.group)].flatMap(group=>group??[])
  /** What stands still. */
  const still=()=>[city.terrain.distant,...[...city.active.values()].map(row=>row.field),city.layers.buildings,city.layers.landmarks,city.layers.bridges,city.layers.objects,...stationShapes()]
  /** On a phone these shapes wait packed. Those that building has read again do so too. */
  async function restShapes(roots:readonly T.Object3D[]){
    if(!limitedMemory)return
    let since=performance.now()
    for(const root of roots)for(const _ of chillShapes(root,true))if(performance.now()-since>12){
      if(idle)await idle()
      else await new Promise(resolve=>setTimeout(resolve,0))
      since=performance.now()
    }
  }
  /** What was built since then follows during the ride, a little in each frame. */
  let resting:ReturnType<typeof chillShapes>|undefined,restAgain=0
  function restMore(now:number){
    if(!limitedMemory||now<restAgain)return
    resting??=(function*(){for(const root of rideShapes())yield* chillShapes(root)})()
    for(const end=performance.now()+1;performance.now()<end;)if(resting.next().done){
      resting=undefined
      restAgain=now+10000
      return
    }
  }
  /** What is below the street of a station does not count as seen from it. */
  function parted(group:T.Object3D){
    if(!metro)return
    const around=new T.Box3().setFromObject(group).expandByScalar(20),at=new T.Vector3()
    const doors=metro.stations.flatMap(s=>s.entrances).filter(({x,y,z})=>around.containsPoint(at.set(x,y,z)))
    if(doors.length)splitStoreys(group,Math.min(...doors.map(door=>door.y))-1.5)
  }
  if(limitedMemory&&metro)for(const {group} of [...halls,...components,...westRooms])if(group){
    if(idle)await idle()
    parted(group)
  }
  await restShapes(still())
  dedupedTrunk?.stop()
  stopRegional?.()
  forgetAhead()
  await settleDown()
  const lens=new Lens(camera,city.ground)
  const game=new Session(routes,table,city.ground),farDoors=atPlatforms(routes)
  calm=()=>game.paused||!game.walking&&Math.abs(game.train.speed)<.05
  function showDepartures(source:Departures){
    city.rata?.showDepartures(source)
    city.terminus.showDepartures(routes,source)
  }
  showDepartures(timetabled(table))
  if(idle)await idle()
  const track=createTrack(rails,paths,table,{mobile:compact})
  game.grooves=new Grooves(track.trackBed)
  city.poles=track.poleLamps.map(([x,y,z])=>hangingLight('mast',x,y,z))
  let lampsStarted=false
  const fetchLamps=()=>{
    if(lampsStarted||!meta.extras?.includes('lamps.rc'))return
    lampsStarted=true
    void read('lamps.rc').then(raw=>{city.places=lampPlaces(raw,shine);lampsOf=homesOf(raw)})
      // Without it only the streets of loaded tiles are lit.
      .catch(error=>console.warn('Lamp places unavailable',error))
  }
  const upright=posts(track.poleMap,track.furniture)
  lens.clearance.stand(upright)
  lens.clearance.shine([...glows(track.furniture),...track.poleLamps.map(([x,y,z])=>({x,y:y-.3,z,top:y+.3,r:.4}))])
  // On foot only the post counts, not the board above it.
  game.solids?.stand([...upright.map(s=>({...s,r:.09})),...stopSolids(track.furniture)])
  await settleDown()
  const market=markets(city,track.furniture,()=>life.walkers)
  const streetLife=pavement(city,track.furniture,sky.u,game.solids,market)
  const walks={entrances:city.buildings.entrances,stops:track.furniture,fronts:frontWalks}
  lens.clearance.wires=()=>wires(Object.values(routes).filter(route=>route.vehicle!=='sm5'))
  await settleDown()
  const fleet=new Fleet(routes,shadows.join),bed=trackbeds(routes,table.sharing,city.rata?.railway)
  fleet.setRoute('12-0')
  if(idle)await idle()
  const platformRooms=()=>metroNetwork?.root.children.flatMap(layer=>layer.children).filter(room=>room.userData.stationId)??[]
  /** The stations around the eye, with their halls and platforms. A door can be 100 m from the far end of a hall. */
  function roomsNear(eye:T.Vector3){
    const near=[...stationsNear.near(eye,130),...city.rata?.near(eye,60)??[]]
    if(!metro?.stations.some(s=>s.entrances.some(e=>Math.hypot(e.x-eye.x,e.z-eye.z)<130)))return near
    return [...near,...platformRooms(),...city.scenery.flatMap(({room,group})=>[room,group]),city.east?.group,eastern?.scenery.group]
      .filter(room=>room!==undefined).filter(room=>room.visible)
  }
  const optics=createOptics(display,scene,camera,sky,city,{shelters:track.stops,rooms:roomsNear,panes:details.units?.all,lit:createDeskShade(display,seated)})
  /** Everything that carries people, for the rain. The Metro adds its trains to the roots that move. */
  const vehicles={*[Symbol.iterator](){yield* shadows.moving;yield city.terminus.group}}
  // Phones keep the few drops of old.
  const weatherFX=showers(scene,sky,display,optics.cover,compact,{...dryHalls,boxes:[...dryHalls.boxes,...dryTunnels]},optics.over)
  const lamplight=compact?createLamplight(display,city,sky.u.haze):undefined
  if(lamplight)scene.add(lamplight.halos,lamplight.dots)
  if(optics.dots)scene.add(optics.dots)
  const glass=wetGlass(sky)
  scene.add(glass.group)
  const post=optics.supported&&(!compact||display.api==='WebGPU')
  const lighting=createLighting(city.ground,()=>level,post,!!display.surroundings,eye=>sky.u.streetSky.value?.sunlit(eye,forward,sky.u.sunDir.value)??1,city.roofed,
    // Only on Ultra do these decks cast a shadow.
    initialLevel.passes===3?city.rata?.decked:undefined)
  const rainlight=createRainlight(display,scene,camera,city,sky,fleet)
  const surroundings=createSurroundings(display,scene,sky.u,sky.sun)
  for(const eye of surroundings.cameras)screen.around.add(eye)
  /** What stands in for shapes of the city until their own shaders are ready. */
  let standIns=(_:readonly Drawn[]):T.Mesh[]=>[]
  /** The first picture of the chosen journey, once it has been rehearsed. */
  let foreseen:{views:readonly View[];rest:readonly View[]}|undefined
  if(limitedMemory&&!cautious&&launch&&begins&&post&&display.api==='WebGPU'){
    fitCity()
    const eye=camera.clone(),{terrain,buildings}=city.layers
    // The page with the choice is gone after Ride.
    let earlier:Pose|undefined
    const look=()=>{
      if(foreseen){
        const {views,rest}=foreseen,[first]=views
        return first?[...firstOfViews([...views,{...first,drawn:standIns(first.drawn)}]),...level.shadows&&!shadows.dark?firstShadows([scene,...shadows.joined()],first.eye):[],...firstOfViews(rest)]:[]
      }
      const pose=place()?.pose??earlier
      if(!pose)return []
      earlier=pose
      eye.position.set(pose.x-12*pose.tx,pose.y+4,pose.z-12*pose.tz)
      eye.lookAt(pose.x+20*pose.tx,pose.y+3,pose.z+20*pose.tz)
      display.adopt(eye)
      return firstGuess([sky.sky,sky.water,fleet.player.group],[terrain,buildings,track.railLayer],eye,optics.city)
    }
    void Promise.resolve(readyMade).then(()=>buildEarly(display,scene,look,()=>foreseen??city.changed,async()=>{await idle?.();return !ownShaders},o=>display.alone(()=>shadows.ahead(scene,camera,o))))
      .then(built=>note(built+' shaders built early'),error=>console.warn('No shaders were built early',error))
  }
  // Keep the bridge live. The first surface journey needs the regional
  // simulation before Session.start, including a walk out of the Metro.
  const deferredStreet=installed
  async function loadStreets(data:TrafficData){
    return createStreets(await allRoads(data,meta.bounds,paths.platforms),data,routes,city.ground,far.land)
  }
  const metroTracks=metro?[...metro.directions,...metro.vuosaariDirections??[]].map(d=>Points.of(d.points.map(([,x,y,z])=>[x,y,z]))):[]
  const life=await (async()=>{
    if(idle)await idle()
    if(deferredStreet){
      const animals=await inSteps(wildlifeSteps(city.ground,wildlifeLines(city.rata,routes,metroTracks)))
      if(idle)await idle()
      return new Neighbours(city,routes,paths,null,undefined,metroTracks,animals)
    }
    const traffic=limitedMemory?await bulkLoad(()=>read('traffic.rc')):earlyTraffic
    if(!roads(traffic))throw Error('Invalid traffic.rc road network')
    const walkers=earlyWalkers??await bulkLoad(loadWalkers)
    return new Neighbours(city,routes,paths,await loadStreets(traffic),walkers,metroTracks)
  })()
  const happenings=new Happenings(),ears=createEars({city,fleet,life,stops:track.furniture,fronts,stations:()=>[city.layers.bridges,city.layers.landmarks,...stationShapes()],bed,routes,happenings,
    fixtures:createFixtures(()=>city.active.values(),()=>flags?.close??[],(x,z)=>city.ground.surface(x,z).y),stands:()=>[...upright,...stopSolids(track.furniture).map(({x,y,z,r,dx,dz})=>({x,y,z,top:y+2.6,r:Math.max(r,Math.hypot(dx,dz))}))]})
  game.roads=life.traffic??undefined
  game.signals=signals.priority
  game.roadUsers=()=>life.roadUsers??[]
  life.market=market
  life.shops={fronts,entrances:[...metro?.stations.flatMap(s=>s.entrances)??[],...halls.flatMap(hall=>hall.streetDoors??[])]}
  let pendingStreet:Promise<void>|undefined,streetInstalled=false,hurryStreet=false
  async function paceStreet<T>(steps:Generator<unknown,T,void>,budget=6):Promise<T>{
    let since=performance.now()
    for(;;){
      const step=steps.next()
      if(step.done)return step.value
      if(!hurryStreet&&performance.now()-since>=budget){
        await (idle?.()??nextPaint())
        since=performance.now()
      }
    }
  }
  async function prepareStreet(sliced=false){
    if(!deferredStreet||streetInstalled)return
    if(!sliced)hurryStreet=true
    pendingStreet??=(async()=>{
      const region=(await inventoryP)?.regional
      // A worker sends the whole road graph back by structured clone. Avoid
      // the second copy under the phone loading cover. During a ride the
      // worker still keeps the street download from blocking the controls.
      const decode=limitedMemory&&!sliced?decodeTraffic:decodeTrafficOffThread
      const trafficP=bulkLoad(()=>region?region.checked('traffic.rc').then(decode):read('traffic.rc').then(value=>{
        if(!roads(value))throw Error('Invalid traffic.rc road network')
        return value
      }))
      const walkersP=bulkLoad(loadWalkers)
      const streetsP=trafficP.then(async data=>{
        if(!sliced)return loadStreets(data)
        if(!hurryStreet)await nextPaint()
        const net=await allRoads(data,meta.bounds,paths.platforms)
        return paceStreet(createStreetsSteps(net,data,routes,city.ground,far.land))
      })
      const [streets,walkers]=await Promise.all([streetsP,walkersP])
      game.roads=life.installTraffic(streets)
      if(!hurryStreet)await nextPaint()
      await paceStreet(life.installWalkersSteps(city.ground,paths,walkers))
      streetInstalled=true
    })().finally(()=>{pendingStreet=undefined;hurryStreet=false})
    await pendingStreet
  }
  let lampsOf:ReturnType<typeof homesOf>|undefined
  const town={water:(x:number,z:number)=>sky.land.open(x,z),homes:(x:number,z:number)=>lampsOf?.homes(x,z),street:(x:number,z:number,roll:number)=>lampsOf?.street(x,z,roll),height:(x:number,z:number)=>far.land.relief(x,z)}
  const midnight=createMidnight(town,getItem('midnight'),memory=>putItem('midnight',memory),budgetOf(initialLevel).sea)
  let show:MidnightShow|undefined
  const hush=createHush()
  const thunder=createThunderstorm(scene,sky,initialLevel,{height:(x,z)=>city.ground.surface(x,z).y??far.land.relief(x,z)})
  const stories=new Stories(city.ground,getItem('stories'),recent=>putItem('stories',recent))
  life.stories=stories
  let storyRoute:string|undefined
  if(idle)await idle()
  const scenes=createScenes(city.ground,sound)
  const marine=createMarine(boats,sky.lift)
  const traces=traced?createTraces():undefined
  const harbour=initialLevel.compact?undefined:createHarbour({surface:(x,z,y)=>city.ground.surface(x,z,y),clear:(x,y,z)=>city.banks.clearOfTracks(x,y,z),ways:(x,z,reach)=>life.traffic&&life.walkers.ways(x,z,reach)},
    marine.sea,()=>[...city.active.values()].map(({tile})=>tile))
  const winter=createWinter({game,life,ground:city.ground,sound,half:()=>fleet.player.sections.reduce((sum,s)=>sum+s.length,0)/2})
  shelteredBy(optics.cover)
  const caps=cleared?createCaps((x,z,y)=>city.ground.surface(x,z,y)):undefined
  /** What stands or hangs along the street and has no mesh of its own. */
  function* loose(){
    yield* streetLife.snowy
    for(const {tile} of city.active.values())yield* awnings(fronts,tile)
  }
  if(caps)scene.add(caps.group)
  const arcs=createArcs({puffs:winter.puffs,bed,happen:happenings.add})
  const answers=createAnswers(display,routes,sky,optics.over,{standing:()=>streetLife.standing,happen:happenings.add,tiles:city.ground.tiles})
  const blizzard=createBlizzard(scene,display,sky,initialLevel,{city,routes,casters:optics.casters,standing:[track.stops]})
  const falls=cleared&&answers?.powder?createFalls({puffs:winter.puffs,powder:answers.powder.veil,eaves:city.eaves.group,fronts,ground:city.ground}):undefined
  if(answers)life.wildlife.guests.birds=answers.birds
  const yard=createYard(winter.puffs),farTrains=createFarTrains(),litter=!level.compact&&level.detail===2?createLitter(city.ground.tiles,sky,answers&&{display,air:answers.air,rails:railsOf(routes),over:optics.over}):undefined
  const rain=initialLevel.passes===3&&optics.over?createRain(display,sky,optics.over,{side:LIE_SIDE,step:LIE_STEP,street:createLie(city.ground.tiles,track.trackBed),routes},optics.cover,(x,z)=>{const tile=city.ground.tiles.get(cellKey(x,z));return tile?holds(tile,x,z):1}):undefined,wake=createWake(city.ground.tiles,routes,sky,display.lamps,happenings.add,rain?.spray)
  const whistle=()=>sound.antic('whistle')
  const hetki=createHetki({paths,routes,fronts,ground:city.ground,
    // The street and its walking routes can load after the first journey starts.
    ways:(x,z,reach)=>life.traffic&&life.walkers.ways(x,z,reach)})
  scene.add(marine.group)
  if(harbour)scene.add(harbour.group)
  life.board=people=>fleet.board(people)
  life.group.add(hetki.group,scenes.group,winter.puffs.mesh,arcs.mesh,wake.mesh)
  if(litter)life.group.add(litter.mesh)
  works.eye=camera.position
  scene.add(track.railLayer,track.wireLayer,track.stops,fleet.group,yard.group,farTrains.group,life.group)
  const rideShapes=()=>[...still(),track.railLayer,track.wireLayer,track.stops,fleet.group,farTrains.group]
  for(const root of [fleet.group,yard.group,farTrains.group,life.group,marine.group,...harbour?[harbour.group]:[],signals.group])shadows.moving.add(root)
  fitLife()
  const layers={...city.layers,rails:track.railLayer,wires:track.wireLayer,stops:track.stops,
    fleet:fleet.group,people:life.group,water:sky.water}
  // Sub-pixel street detail and distant 600-3160 m horizon canopies do not read
  // in the 544x312 planar sea reflection; active near/mid trees remain reflected.
  const {terrain,buildings,trees,objects,bridges,landmarks}=city.layers
  const outdoors=()=>[sky.sky,sky.water,terrain,buildings,trees,objects,track.railLayer,track.wireLayer,track.stops,
    fleet.group,yard.group,farTrains.group,life.group,signals.group,marine.group,...harbour?[harbour.group]:[],
    bridges,...landmarks.children.filter(o=>!rooms.some(room=>room===o))]
  // The street first comes into use on leaving a train underground. Send one
  // group at a time through the same shaders and target as the street view.
  let streetPass=0
  const streetGroups:T.Object3D[][]=[[terrain],[buildings],[trees],[objects],[track.railLayer,track.wireLayer,track.stops]]
  function warmWalk(p:T.Vector3,passes:number){
    const group=streetGroups[streetPass]
    if(tick%(group?3:12))return
    const render=()=>stationsNear(p,()=>optics.warmStreet(passes),true)
    if(!group)return render()
    streetPass++
    drawSealed(outdoors().filter(o=>!group.includes(o)),render)
  }
  const farSea=watchSea(sky.water,display,camera)
  const mirrorHide:T.Object3D[]=[city.horizon.trees,life.group,signals.group,track.wireLayer,track.railLayer,glass.group]
  const shoreHide=[...mirrorHide,trees,fleet.group,yard.group,farTrains.group,track.stops,city.blades.group,...city.beds?[city.beds.group]:[]]
  const aroundHide:T.Object3D[]=[city.blades.group,...city.flora.grove?[city.flora.grove]:[],...city.beds?[city.beds.group]:[],track.wireLayer,track.railLayer,city.horizon.trees,glass.group,weatherFX.rain,...litter?[litter.mesh]:[]]
  const forward=new T.Vector3(),ownTram=()=>({entry:{uid:'own',key:game.key,s:game.car.s,speed:game.train.speed},train:fleet.player})
  const lastMirrorPos=new T.Vector3(),lastMirrorQuat=new T.Quaternion()
  const lastShadowPos=new T.Vector3(),lastShadowTarget=new T.Vector3()
  // On High and Ultra a pantograph lifts its wire, and lamps swing from theirs.
  const gives=level.detail===2,swinging=gives?swingingLamps():undefined
  if(swinging)objects.add(swinging.group)
  const flags=gives?createFlags(sky.u,level.deep):undefined
  if(flags)objects.add(flags.group)
  function contactHeight(p:Parameters<typeof track.clearances.height>[0]){
    const high=track.clearances.height(p)
    return gives?high+pressed(high):high
  }
  /** The trams under a wire. */
  function* runners():Generator<Runner>{
    if(!game.walking&&!isTrain(game.stock))yield {uid:'own',train:fleet.player,key:game.key,s:game.train.s,speed:game.train.speed}
    for(const {entry,stock,train} of fleet.visible)if(!isTrain(stock))yield {uid:entry.uid,train,key:entry.key,s:entry.s,speed:entry.speed}
  }
  const tramLamps:Lamp[]=[],standing=createStanding(),fullBeam=createFullBeam(city)
  let shading:ReturnType<typeof standing>=[]
  function pushTramLamps(car:typeof fleet.player,{x,y,z,tx,tz}:Session['pose'],beam:number,lampmap:boolean,braking:boolean,lamps:Lamps='both',flip=false,full=0){
    // Between two units nothing lights the track.
    if(lamps==='both'||lamps==='front')tramLamps.push(...cabBeams(car.sections,beam,lampmap,flip,full))
    if(lamps==='front'||lamps==='none')return
    // Ruby tail / brake-light pool ~16 m behind tram centre
    tramLamps.push([x-tx*16,y+1.15,z-tz*16,braking?11:7,beam*(braking?4.8:1.8),1,.14,.08])
  }
  /** Light from the saloon on the street beside the car. */
  function pushTramWindows(car:typeof fleet.player,{x,y,z,tx,tz}:Session['pose'],doors:Pick<Session['car'],'doors'|'doorSide'|'flip'>,beam:number,lampmap:boolean,aboard=false){
    beam*=mains.wire.value
    if(initialLevel.passes===3)return saloonLight(tramLamps,car,doors,beam,shading,aboard||ctx.season==='winter'?undefined:FROM_STREET)
    if(lampmap){for(const along of [-8,0,8])tramLamps.push([x+tx*along,y+2.6,z+tz*along,7.5,beam*6,1,.9,.72]);return}
    for(const along of [-9,0,9])for(const side of [-1,1])
      tramLamps.push([x+tx*along-tz*side*1.4,y+2.1,z+tz*along+tx*side*1.4,9,beam*26,1,.79,.53,Math.atan2(-tz*side,tx*side)+WINDOW+MOVING])
  }
  let lastMirrorHour=NaN,mirrorSkipped=0,lastShadowChanged=-1,lastShadowPaused=false,shadowSkipped=0
  /** How far the eye is in a hall. `ctx` is a new one in every frame and remembers nothing. */
  let hallward=0
  const settled=new T.Vector3(Infinity,0,0),windscreen=new T.Vector3()
  let below=0,platform=0,roof=0,tick=0,lastMirror=false,titleTime=0,titleRead=0,titleNow=0,time=0
  let ctx:SceneFrame
  function conditions(season:SkyTime['season'],weather:SkyTime['weather'],turning?:SkyTime['turning'],aboard=false):SceneFrame{
    return {time,contactHeight,hour:mod(game.clock/3600,24),clock:game.clock,walker:aboard?null:game.walker,metroRide:aboard,season,date:dateOf(season),
      weather,turning,spell:spells.now(!!settings.live),wind:seasonalWind(season,turning??LOOKS[weather],time),night:sky.u.night.value,
      trains:game.traffic,own:game.walking?null:{key:game.key,s:game.train.s,doors:game.train.doors,run:game.train},far:farDoors(game.traffic),covered:screen.covers}
  }
  /** The live clock knows the day. Any other ride draws one, and checks have the typical day of the season. */
  const calendar=new Calendar()
  if(new URLSearchParams(location.search).has('qa'))calendar.fixed=false
  const dateOf=(season:SkyTime['season'])=>game.work?undefined:settings.live?new Date:calendar.date(season,game.clock)
  /** What everything that stands outside for a part of the year asks. */
  function dated(){
    const rained=wetness(ctx)
    ctx.day=ctx.year?dayAfter(ctx.year.day,rained):calendar.day({season:ctx.season,clock:game.clock,date:ctx.date,degrees:settings.live?ctx.spell?.degrees:undefined,rained})
    furled.value=awningsOut(ctx.day,ctx.hour)?0:1
  }
  const spells=new Spells(),nights=new Nights(),damp=createWetness(),frosty=createWinterDay(),passing=createPassing(),menuSky=createPassing(),days=createDays(),photoDays=createDays()
  let openingAge=0
  function releaseMenuLight(){opening=undefined}
  const cadence=createCadence()
  let adaptive=false,paced='',sharper:number|undefined
  /** Real stone. It comes after the first picture of the menu or of a phone, so that no start waits for it. */
  let started=false
  function fetchScans(){
    const bank=level.scans
    if(started)return loadScans(display,note,bank==='small'&&display.api!=='WebGPU'?'none':bank)
  }
  function reduce(steps:number){
    if(steps===reduction)return
    reduction=steps
    resize()
  }
  /** Does the picture have the size of the screen? The cadence may have changed the one without the shape of the view. */
  const laid=new T.Vector2()
  let dense=0
  function fits(){
    display.getSize(laid)
    return laid.x===innerWidth&&laid.y===innerHeight&&camera.aspect===innerWidth/innerHeight&&dense===devicePixelRatio
  }
  /** What the graphics step asks of the city, whatever the size of the picture. Shaders depend on it. */
  function fitCity(){
    city.setLevel(level)
    if(level.shadows&&!display.shadowMap.enabled)startSun()
    display.shadowMap.enabled=level.shadows
    const {shadowSize}=level
    if(sky.sun.shadow.mapSize.x!==shadowSize)sky.sun.shadow.mapSize.set(shadowSize,shadowSize)
    sky.sharpen(level.deep,level.reflections,!level.compact)
  }
  function fitLife(){
    life.detail=level.detail
    setSmallCrowd(!level.crowd)
    life.mobile=level.compact
  }
  function resize(){
    dense=devicePixelRatio
    level=levelAt(settings.graphics-reduction)
    fetchScans()
    const px=innerWidth*innerHeight
    adaptive=canSharpen(level,devicePixelRatio,px)
    // A turned phone or a hidden address bar keeps the pace it has found.
    const chosen=[adaptive,level.shadows].join()
    if(chosen!==paced)cadence.reset(level.shadows)
    paced=chosen
    sharper=undefined
    display.setPixelRatio(drawingRatio(level,devicePixelRatio,px,cadence.ratio))
    display.setSize(innerWidth,innerHeight,false)
    optics.resize()
    fitCity()
    fitLife()
    city.force=true
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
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
  // Without ground, water, a bridge or rails, a tram would drive on the sea or in the air.
  const base=(o:T.Object3D)=>within(o,city.layers.terrain,city.layers.bridges,track.railLayer,sky.water)
  /** Is a part of this within so many metres of the eye? */
  const ball=new T.Sphere(),eyeAt=new T.Vector3()
  const reaches=(o:T.Object3D,metres:number)=>{
    const bounds=!(o instanceof T.Mesh)||!o.frustumCulled?null:o instanceof T.InstancedMesh?o.boundingSphere:o.geometry.boundingSphere
    if(!bounds)return true
    const {center,radius}=ball.copy(bounds).applyMatrix4(o.matrixWorld)
    return center.distanceTo(eyeAt.setFromMatrixPosition(camera.matrixWorld))-radius<metres
  }
  display.own=o=>within(o,inMetro?metroNetwork?.root:fleet.player.group)
  let inMetro=false
  // One shader built in a frame can stop the graphics process of a browser for a second. A ride comes past much that is
  // far away and seen for the first time, such as a landmark or roofs across the bay. On a computer that appears a moment
  // later. A gap in a tram, in the ground or in a station would be worse than a wait. From a tram or the street, the Metro
  // is a part of the view like any other. People share shapes that are never culled, and may come a moment later too, as
  // may what is `late`: the snow on the roof of one's own tram.
  if(!limitedMemory)display.urgent=o=>base(o)?reaches(o,within(o,city.layers.terrain,sky.water)?400:150):
    inMetro?o.frustumCulled&&within(o,metroNetwork?.root)&&reaches(o,40):within(o,fleet.player.group)&&!o.userData.late
  // On a phone a shader can take a second. There the ground is drawn in one colour until its own is ready, and a vehicle
  // that comes up from afar appears when it can be drawn.
  const there=new T.Vector3()
  // The people aboard are drawn together, in no place of their own.
  const near=(o:T.Object3D)=>within(o,fleet.carriages.group)||o.getWorldPosition(there).distanceTo(eyeAt.setFromMatrixPosition(camera.matrixWorld))<40
  // Without the normals of the shapes, whose formats differ, one shader serves them all.
  const plain=Object.fromEntries((['ground','water','stone','front'] as const).map(name=>
    [name,Object.assign(new T.MeshLambertMaterial({side:T.DoubleSide,flatShading:true}),{name:'plain '+name})])) as Record<'ground'|'water'|'stone'|'front',T.MeshLambertMaterial>
  plain.front.color.set(0x6b6d6c)
  // The wall of a house is open where a station has its door. Without the front one would look through the house.
  const doorways=[...halls,...components,...westRooms].flatMap(({group})=>group??[])
  const front=(o:T.Object3D)=>within(o,...doorways)
  if(limitedMemory){
    // Not the Metro itself, whose trains move.
    const {terrain,...standing}=city.layers,roof=new T.Vector3()
    const behind=(height:()=>number)=>createBehind(city.active,(x,z)=>city.cover(roof.set(x,0,z)),[...Object.values(standing),city.terrain.distant,eastern?.scenery.group,...[...halls,...components,...westRooms].map(({group})=>group)],undefined,height,key=>city.horizon?.skyline(key))
    display.behind=behind(()=>display.domElement.height)
    display.aside=behind(()=>windowPane.target.height)
  }
  const eyes=createEyes(display,scene,camera,o=>!!display.own?.(o),o=>within(o,fleet.group))
  const never=(o:T.Object3D)=>within(o,fleet.group)&&(!limitedMemory||near(o))||limitedMemory&&within(o,inMetro?metroNetwork?.root:undefined)
  const wall=(o:T.Object3D)=>within(o,city.layers.terrain,city.layers.buildings)&&reaches(o,150)
  const hold=createHold(display,scene,camera,never,
    // Ten new materials at once, as where a Metro train comes out into the streets, would be a quarter of a second of script.
    (o,easy)=>!limitedMemory&&!city.coveredFor(o)&&(easy||!!display.urgent?.(o)),undefined,limitedMemory?{
      eyes,
      first:o=>within(o,city.layers.terrain,sky.water),
      // Rails, bridges, the sea and distant land have a stand-in.
      wall,
      unit(o){
        let top:T.Object3D|null=o
        while(top&&top.parent!==fleet.group)top=top.parent
        return top??undefined
      },
      standIn(o,material){
        // Facets of rock lie on the ground and get their places from their own shader.
        if(!(o instanceof T.Mesh)||o instanceof T.InstancedMesh||(material as {positionNode?:unknown}).positionNode||material.transparent||!base(o)&&!front(o)||city.coveredFor(o))return undefined
        const snow=settings.season==='winter'||settings.weather==='snow'
        plain.ground.color.set(snow?0xb4bcc4:0x6d7060)
        plain.water.color.set(0x44606e)
        plain.stone.color.set(snow?0xa9adb1:0x807d78)
        return within(o,city.layers.terrain)?plain.ground:within(o,sky.water)?plain.water:front(o)?plain.front:plain.stone
      },
    }:undefined)
  city.hold=hold
  standIns=hold.standIns
  const settle=createSettle(async()=>{
    const began=performance.now()
    await hold.gather(0,o=>within(o,fleet.player.group),4000)
    note(`the picture stood still ${Math.round(performance.now()-began)} ms for a view of the own vehicle`)
  })
  /** The loading picture is up. */
  let covered=true
  screen.trust(hold.drawn)
  const again=()=>{
    rainlight.again()
    surroundings.again()
    lastMirror=false
  }
  const warm=createWarmup(display,scene,again,limitedMemory?collect:undefined,undefined,
    limitedMemory?eye=>eye===camera?eyes.measure().then(hold.sift):undefined:undefined,limitedMemory?o=>never(o)||wall(o):undefined)
  let foreseeing=false
  /** Build what a camera will show before the picture cuts to it, while the present picture goes on.
   * `look` takes the camera there and returns the way back. Nothing is drawn. */
  function foresee(look:()=>()=>void){
    return display.alone(async()=>{
      await new Promise(turn=>setTimeout(turn))
      const {render}=display,target=display.getRenderTarget()
      let ready:Promise<void>|undefined
      display.render=(root,eye)=>{if(root===scene&&eye===camera)ready??=display.compileAsync(root,eye)}
      const back=look()
      foreseeing=true
      try{frame(0,{})}
      finally{
        foreseeing=false
        display.render=render
        back()
        // Shadows and mirrors believe that they were drawn.
        display.kept?.again()
      }
      try{await ready}finally{display.setRenderTarget(target)}
    })
  }
  display.kept={
    again(){
      again()
      optics.again()
      lastShadowChanged=-1
    },
    whole:optics.whole,
  }
  // A walk started from the Metro must prepare the same surface fleet
  // as a walk started from the title, even without a prior tram trip.
  const prepareSurfaceFleet=()=>Object.values(routes).some(r=>shortPlatforms(r.line))?loadValmet():Promise.resolve()
  /** A page covers the city on a phone. Give back what the ride makes again in one frame, so that the map has room.
   * False on a desktop, which has enough. */
  function rest(){
    if(!display.idle)return false
    display.idle.rest()
    display.idlePictures?.release()
    // The first pictures still bind the live depth texture while its intensity is zero.
    if(display.api==='WebGPU'&&level.shadows)startSun()
    else shadows.release()
    optics.release()
    display.letGo()
    return true
  }
  async function prepareEmergence(point:Parameters<typeof city.prepare>[0]){
    hold.end()
    display.idlePictures?.release()
    fetchLamps()
    deferAdverts(false)
    await Promise.all([prepareStreet(),city.prepare(point),prepareSurfaceFleet()])
  }
  /** Ready the streets that a Metro ride cannot see yet, or the picture in which it leaves the tunnel would build
   * their shaders. So would the first look from the cab into the rest of the player's own `train`. The loading cover must be up. */
  async function prepareStreets(sealed=false,train?:T.Object3D){
    if(!started){started=true;fetchScans();fetchLamps();deferAdverts(false)}
    if(sealed)await city.prepareMouth()
    else await hold.gather(0,o=>within(o,city.layers.buildings,city.layers.objects,city.layers.trees),4000,'shaders')
    // A phone never builds a shader in a frame, and has no room for what nobody may look at.
    if(train&&!limitedMemory)await hold.gather(0,o=>within(o,train),4000)
    hold.begin(limitedMemory?0:undefined)
  }
  async function prepare(options:StageStart,report:(value:number)=>void=()=>{},all=false,note:(step:string)=>void=()=>{}){
    hold.end()
    covered=busy=fleet.hurry=city.hurry=true
    // Make room for the next streets behind the loading cover.
    display.idle?.release()
    display.idlePictures?.release()
    signals.priority?.reset()
    calls.reset()
    winter.reset()
    wake.clear()
    answers?.clear()
    rain?.clear()
    litter?.clear()
    arcs.clear()
    restWires()
    happenings.clear()
    spells.reset()
    nights.reset()
    calendar.reset()
    damp.reset()
    frosty.reset()
    passing.reset()
    days.reset()
    photoDays.reset()
    scenes.reset()
    yard.reset()
    works.season=settings.season
    sound.resetSpeech()
    const gameMode=options.mode
    if(gameMode==='menu')ownShaders=true
    storyRoute=undefined
    stories.reset(()=>0)
    midnight.reset()
    thunder.reset()
    hush.reset()
    blizzard.reset()
    flags?.reset()
    if(gameMode!=='menu'){releaseMenuLight();fetchLamps();deferAdverts(false)}
    let pos
    if(gameMode==='menu'){game.work=undefined;pos=title()}
    else if(gameMode==='walk')pos=options.point??stopPoint(routes[options.key],options.index??0)
    else{
      const r=routes[options.key]
      pos=r.pose(options.s??r.stops[options.index??0].s)
    }
    // What loading left behind goes while the tiles come, and what the tiles left before the first frame.
    if(limitedMemory&&!ready)void collect()
    ready=false
    const streetP=gameMode!=='menu'?prepareStreet():Promise.resolve()
    const fleetP=gameMode!=='menu'?prepareSurfaceFleet():Promise.resolve()
    // What a player would see change beside the track comes behind the cover, if it is quick.
    let changing:Promise<unknown>|undefined
    if(gameMode!=='menu'&&display.gathers){
      rideNears()
      started=true
      // Who walks first may drive next, and then finds it here.
      const desk=model('desk-artic','ultra',gameMode==='drive')
      changing=Promise.all([details.units?.built,fetchScans(),gameMode==='drive'?desk:undefined])
    }
    note('city tiles')
    void city.flora.load(opening?.season??settings.season)
    // The menu opens without waiting for the far skyline to download.
    // Those beside the whole line now, so that none has to be built during the ride.
    const stationsP=gameMode==='menu'?undefined:openStations(gameMode==='walk'?stationsWithin(pos,BESIDE,reviewedDoors??[]):beside(options.key))
    await Promise.all([city.prepare(pos,report,all,gameMode==='menu'?0:undefined),streetP,fleetP,stationsP])
    if(gameMode!=='menu')city.halli.update({clock:options.time??game.clock})
    if(gameMode==='walk'&&!city.ground.spawn(pos.x,pos.z,options.point?51:7)){
      throw Error('Pick a pavement or a park closer to the tram line.')
    }
    note('vehicles')
    if(gameMode!=='menu')game.start(options)
    if(game.work)await yard.start(game.route,game.work)
    if(game.stock==='valmet')await loadValmet()
    lens.free=null
    lens.reset()
    fleet.setRoute(game.key,game.number,game.stock)
    if(gameMode!=='menu')fleet.warm(routes[game.key],game.stock)
    lastMirror=false
    await restShapes(rideShapes())
    if(limitedMemory&&gameMode!=='menu'){
      await collect()
      // The first frame makes snow, rails and people for the whole street, and leaves hundreds of megabytes behind. Take it in two.
      note('city')
      cityOnly=true
      try{frame(0,{})}finally{cityOnly=false}
      // The distant houses would come in the first seconds of the ride, when a phone has the least room.
      for(const end=performance.now()+2500;city.horizon.waiting&&performance.now()<end;)city.horizon.pump(40,4)
      await collect()
    }
    if(changing)await Promise.race([changing,new Promise(resolve=>setTimeout(resolve,HOLD))])
    ownShaders=true
    note('shaders')
    if(display.gathers)await untilWhole(display,()=>{frame(0,{})},COMPUTER)
    else if(gameMode!=='menu')await warm(()=>frame(0,{}),note)
    cadence.forgive()
    // A rehearsed frame draws neither the reflection nor the shadows.
    lastMirror=false
    lastShadowChanged=-1
    startSun()
    note('first picture')
    frame(0,{})
    if(gameMode!=='menu'){
      // After a whole picture, finish the last nearby batch alongside the first shadows.
      if(limitedMemory){
        await display.drawn()
        await collect()
        await hold.gather(AROUND,o=>base(o)&&reaches(o,150),12000,'follow')
      }
      hold.begin(limitedMemory?0:undefined)
      covered=false
    }
    await nextPaint()
    started=true
    busy=fleet.hurry=city.hurry=false
    // On a phone the sun, the shaders and the stone do not all come at once.
    if(limitedMemory&&gameMode!=='menu'){
      setTimeout(()=>void collect(),700)
      setTimeout(()=>void collect().then(fetchScans),2500)
    }else fetchScans()
    fetchLamps()
    deferAdverts(false)
  }
  // The door's neighbourhood has already streamed in during the walk.
  function emerge(options:StartOptions){
    startSun()
    void prepareStreet()
    void prepareSurfaceFleet()
    signals.priority?.reset()
    calls.reset()
    winter.reset()
    wake.clear()
    answers?.clear()
    rain?.clear()
    litter?.clear()
    arcs.clear()
    restWires()
    happenings.clear()
    spells.reset()
    nights.reset()
    calendar.reset()
    thunder.reset()
    hush.reset()
    blizzard.reset()
    flags?.reset()
    passing.reset()
    days.reset()
    photoDays.reset()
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
  const shedding=createLeafy(city.ground.tiles),onRail={} as Pose
  /** What lies on the rail of the driven tram: the weather, and the trees beside it. */
  function railOf(s:number){
    if(!ctx)return 'dry'
    const {weather,season,hour}=ctx,fallen=autumnIn(ctx),{x,z}=fallen>.3?game.route.pose(s,0,onRail):onRail
    return railheadAt({weather,season,hour,fallen,wet:wetness(ctx)},fallen>.3&&!game.route.bridgeAt(s)&&shedding(x,z))
  }
  // metro owns the clock and eye. Leave the suspended street trip alone.
  function surface(eye:T.PerspectiveCamera,clock:number,dt:number,draw:boolean){
    eastScenery?.updateTracks(eye.position)
    const outdoor:SceneFrame={time:clock,clock,hour:mod(clock/3600,24),walker:null,season:settings.season,date:dateOf(settings.season),
      contactHeight,weather:settings.weather,wind:settings.weather==='rain'?.86:.47,night:0,
      wet:damp.step(0,settings)}
    eye.getWorldDirection(forward)
    outdoor.night=sky.update(outdoor,eye,forward,lighting(eye.position,dt),dt)
    city.update(eye,forward,outdoor)
    for(const hall of halls)hall.resident?.(city.ground.tiles)
    details.update(outdoor)
    track.update(eye,outdoor)
    if(draw){
      marine.update(outdoor,eye.position)
      weatherFX(outdoor,{view:'exterior'},0,eye,vehicles)
      sky.reflect(eye,0,false)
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
    void prepareStreet(true)
    void prepareSurfaceFleet()
    const step=()=>game.shareWalk(clock,point,velocity)
    if(!(sealed&&life.traffic?life.traffic.flow.underground(step):step()))return false
    if(doorEye){
      if(camera!==doorEye)camera.copy(doorEye,false)
      // Another lens has carried the eye here, so begin afresh from this floor.
      lens.gait.reset()
    }
    frame(dt,{},true,!!doorEye,undefined,sealed)
    return true
  }
  function frameSharedMetroRide(dt:number,clock:number,eye:T.PerspectiveCamera,surface:RideSurface='full',prepareTraffic=false){
    if(prepareTraffic)void prepareStreet(true)
    if(surface==='full'){void prepareStreet();void prepareSurfaceFleet()}
    const step=()=>game.shareWalk(clock,undefined,undefined,eye.position)
    if(!(surface!=='full'&&life.traffic?life.traffic.flow.underground(step):step()))return false
    if(camera!==eye)camera.copy(eye,false)
    frame(dt,{},true,true,surface)
    return true
  }
  const withEscalatorView=createEscalatorView(camera)
  const thresholds=(from:readonly StreetPortal[])=>from.map(p=>p.threshold.point)
  const at=(station:string)=>{
    const platform=metro?.stations.find(s=>s.id===station)?.platform
    return platform?.length?{station,middle:[0,1,2].map(i=>platform.reduce((sum,p)=>sum+p[i],0)/platform.length) as [number,number,number]}:{}
  }
  const sitesOf=(components:readonly StreetPortal[],halls:readonly StationHall[])=>[
    ...components.map(d=>({root:d.group,...at(d.station),doors:thresholds(doors.filter(p=>p.group===d.group))})),
    ...halls.flatMap(({group,station})=>group&&portals?[{root:group,...at(station),doors:thresholds(portals.atStation(station))}]:[]),
  ]
  const stationsNear=nearbyStations([
    ...sitesOf(components,halls),
    ...westRooms.flatMap(room=>{
      const entrances=metro?.stations.find(s=>s.id===room.station)?.entrances??[]
      return entrances.length?[{root:room.group,...at(room.station),doors:entrances.map(e=>[e.x,e.y,e.z] as const)}]:[]
    }),
  ],limitedMemory,city.scenery.flatMap(({group})=>group??[]))
  const stationsAdded=new Set<(stations:ReadonlySet<string>,doors:readonly StreetPortal[],halls:readonly StationHall[])=>void>()
  async function addStations(stations:ReadonlySet<string>){
    if(!portals||!preparedStreet?.later||!metro||!reviewedDoors||!trunkFiles)return
    // During a ride the frames in between catch up.
    const breathe=()=>idle?idle():covered||hurried?nextPaint():new Promise(resolve=>setTimeout(resolve,BREATH))
    const made=await preparedStreet.later(breathe,stations)
    for(const [id,why] of preparedStreet.unavailable)nativeRoomFailures.set(id,why)
    extendNativeStreetRenderers(portals,made)
    const open=reviewedDoors.filter(d=>stations.has(d.station)&&!nativeRoomFailures.has(d.entrance))
    const ids=(entry:typeof open[number]['entry'])=>new Set(open.filter(d=>d.entry===entry).map(d=>d.entrance))
    const added=portals.add(made,ids('exit-only'),ids('geometry-only')),rooms:StationHall[]=[]
    checkPassageOwner(open,portals,scene,metro,made)
    for(const {id,hall} of modules)if(hall&&stations.has(id)){
      await breathe()
      const room=await hall({portals,metro,scene,quality,files:trunkFiles,terrain:installed})
      if(room)rooms.push(room)
    }
    halls.push(...rooms)
    for(const d of added){
      for(const [landmark,group] of fitted)d.fitLandmark?.(landmark,group)
      if(d.groundCuts)city.rata?.shareGround(d.groundCuts,[d.group,...city.scenery.flatMap(({station,room})=>station===d.station&&room||[])])
    }
    for(const room of rooms)room.mount?.(city.layers.landmarks,city.replacements)
    const roots=[...added.map(d=>d.group),...rooms.flatMap(({group})=>group??[])]
    scene.add(...roots)
    for(const d of made)if(nativeCenter&&d.join?.(portals,scene,nativeCenter,city))joinedDoors.add(d)
    if(city.ground.passageContact)doorWalls(city.ground,made.map(d=>d.threshold),stationModels({
      portals,halls,westRooms,scenery:city.scenery,groups:[city.east?.group,eastern?.scenery.group]}))
    for(const root of roots){
      if(limitedMemory)packStationLighting(root)
      if(initialLevel.detail>1)stationOnMains(root)
      if(limitedMemory)parted(root)
      doorways.push(root)
      display.behind?.admit(root)
      display.aside?.admit(root)
    }
    for(const site of sitesOf(added,rooms))stationsNear.add(site)
    if(compact)sky.land.reopen((await sliced(readHoles(seaCuts().join(''),area),idle)).solids)
    if(life.shops)life.shops={...life.shops,entrances:[...life.shops.entrances,...rooms.flatMap(room=>room.streetDoors??[])]}
    for(const tell of stationsAdded)tell(stations,added,rooms)
    await restShapes(roots)
  }
  buildable()
  /** Builds the nearest station of those that the eye comes close to, or all of them once somebody is in the Metro. */
  let reaching=false,lookAgain=0,hurried=0
  function reachStations(){
    if(!unbuilt.size||reaching||covered||--lookAgain>0)return
    lookAgain=30
    const next=stationsWithin(camera.position,BESIDE,reviewedDoors??[]).find(station=>unbuilt.has(station))
    if(!next)return
    reaching=true
    void openStations([next]).finally(()=>{reaching=false})
  }
  /** One after another, the nearest first. `covered` when the loading picture is up. */
  async function openAllStations(covered=false){
    if(covered)hurried++
    try{for(const station of stationsWithin(camera.position,Infinity,reviewedDoors??[]))await openStations([station])}
    finally{if(covered)hurried--}
  }
  function updatePortals(){
    for(const hall of halls)if(hall.group?.visible!==false)hall.update?.(game.clock)
    portals?.animateNearby(camera.position,game.clock)
  }
  /** A short scene places its actors, or the camera, once the vehicles are in position. */
  const act:{play?(dt:number,ctx:Pick<SceneFrame,'time'|'season'|'night'>):void
    /** Set only while one of the antics is on. */
    also?(dt:number,ctx:Pick<SceneFrame,'time'|'season'|'night'>):void}={}
  const spent={trams:0,city:0,picture:0}
  // A phone can end the page while its first pictures are drawn, and says nothing
  // about it. The trace names the parts of those frames, each before it begins.
  let told=0
  /** The last whole update was so deep down that nothing of the weather was left in the picture. */
  let rested=false
  function draw(paint:()=>void){
    if(!story||told>4)return paint()
    const {render}=display
    display.render=(root,view)=>{
      const to=display.getRenderTarget()
      story.extend(', '+(to?to.width+'×'+to.height:'screen'))
      render.call(display,root,view)
    }
    try{paint()}finally{display.render=render}
    const {memory}=display.info
    story.extend(`, drawn with ${memory.geometries}/${memory.textures} on the graphics chip and ${memory.programs} shaders`)
  }
  const part=(name:string)=>{if(told<5)story?.extend(', '+name)}
  /** Stop a frame once the city is ready. */
  let cityOnly=false
  /** The light of the street, followed on the card while everything stands still. */
  let halted:Still|undefined
  function letGo(){
    halted?.dispose()
    halted=undefined
    display.kept?.again()
  }
  /** Turns it on or off. It ends by itself once the eye or the sky moves. */
  async function realLight(on:boolean,failed:()=>void){
    if(!on)return halted&&letGo()
    if(halted||!post||level.passes<2)return
    const [{RealLight},{Still}]=await Promise.all([import('../render/real/index.js'),import('./still.js')]),{bird}=lens
    if(halted||!bird&&!lens.free)return
    halted=new Still(camera,()=>new RealLight({display,scene,camera,sky,tiles:()=>city.ground.tiles.values(),develop:optics.develop,ground:optics.ground,street:()=>camera.position.y+city.cover(camera.position),
      seen:draw=>stationsNear(camera.position,()=>city.flora.seen(camera,draw))}),
      ()=>JSON.stringify([lens.bird===bird&&!bird?.hours,lens.bird?.sky,innerWidth,innerHeight,devicePixelRatio,level.passes]),error=>{
        console.warn('No light to follow',error)
        letGo()
        failed()
      })
  }
  function frame(dt:number,inputs:Partial<JourneyInput>,shared=false,metroEye=false,onBoard?:RideSurface,sealed=false){
    inMetro=shared||metroEye
    if(settle.busy&&!inMetro)return
    reachStations()
    if(halted?.on){
      if(lens.bird)lens.update(game,fleet,dt,settings,inputs,titleTime)
      display.beginFrame()
      const now=halted.frame()
      // A photo taken before the first sample shows what the game draws.
      if(now==='drawn'||now==='waits'&&dt)return
      if(now==='moved')letGo()
    }
    if(story&&told<5&&++told<5)story.step('picture '+told)
    if(adaptive){
      const ratio=cadence.sample(dt,false,game.rate<=1&&!city.busy)
      if(ratio!==undefined){
        sharper=ratio
        display.queue?.drain()
      }
      // The card keeps the old picture until it has drawn with it. Both at once are 90 MB, and Safari ends a page for less.
      if(sharper!==undefined&&display.queue?.empty!==false){
        display.setDrawingBufferSize(innerWidth,innerHeight,sharper)
        sharper=undefined
      }
    }

    const lacking=display.missed>0
    display.beginFrame()
    spent.trams=spent.city=spent.picture=0
    const menu=game.mode==='menu'
    const step=game.paused&&!shared?0:dt
    let heavyAdvance=false
    if(menu){
      if(!settings.reduced){
        // Keep the camera parked through the still's fade, then ease up to cruising speed.
        openingAge+=step
        const speed=opening?T.MathUtils.smoothstep(openingAge,1.8,4):1
        titleTime=mod(titleTime+step*speed,84)
        game.train.s=titleStart+(titleTime%28)*8.15
      }
      if(time-titleRead>10){titleRead=time;titleNow=helsinkiTime()}
      game.clock=settings.time??titleNow
    }else{
      if(!shared&&!game.paused&&!lens.free){
        if(game.train instanceof Cab)game.train.rail=railOf
        works.season=game.work?.season??settings.season
        game.most=streetsAhead(game,at=>city.stands(at))
        const tAdv=performance.now()
        if(game.bicycle){
          game.snowy=ctx?.weather==='snow'||ctx?.season==='winter'
          game.wetSetts=(ctx?.wet??0)>.16
        }
        // Whoever looks from above has no hands on the journey.
        game.dead=hush.dead
        game.advance(dt,lens.bird?.journey??inputs)
        spent.trams=performance.now()-tAdv
        heavyAdvance=spent.trams>2.5
      }
      if((!game.walking&&fleet.player.route.key!==game.key)||fleet.player.fleetNumber!==game.number||fleet.player.stock!==game.stock)fleet.setRoute(game.key,game.number,game.stock)
    }
    const elapsed=step*game.tempo
    time+=elapsed
    const light=menu?opening:undefined
    const season=light?.season??game.work?.season??settings.season
    if(menu){passing.reset();days.reset()}
    const chosen=light&&openingAge<4?light.weather:settings.weather
    const turning=light?menuSky.step(elapsed,{weather:chosen,season,live:true}):
      menu||game.work?undefined:passing.step(elapsed,settings)
    const weather=game.work?'clear':turning?.weather??chosen
    const previous=ctx
    ctx=conditions(season,weather,turning,!!onBoard)
    if(light){ctx.hour=light.hour;ctx.date=undefined}
    // The menu and pictures show each weather as it is after hours of it.
    if(menu&&!light){damp.reset();frosty.reset()}
    const preview=(lens.bird??lens.operator)?.sky
    thunder.step(ctx,camera.position,elapsed,{weather:settings.weather,live:!!settings.live,away:menu||!!game.work||!!preview})
    blizzard.step(ctx,elapsed,{weather:settings.weather,live:!!settings.live,away:menu||!!game.work||!!preview})
    if(life.traffic)life.traffic.flow.care=blizzard.pace
    hush.step(ctx,camera.position,elapsed,menu||!!game.work||!!preview,!!ctx.storm||!!blizzard.now||midnight.t!==undefined)
    // Under a wall of water a street is wet within half a minute.
    ctx.wet=damp.step(elapsed*(1+9*(ctx.storm?.pour??0)),{weather:ctx.weather,turning:ctx.turning,wind:ctx.wind,sun:sky.u.sunBright.value})
    ctx.aloft=menu?undefined:nights.step(elapsed,{season:ctx.season,frost:(ctx.spell?.degrees??(ctx.spell?.depth===1?-16:0))<-14?1:0,month:ctx.date?.getMonth()})
    const lapse=lens.bird?.hours
    if(preview)Object.assign(ctx,{date:undefined,wet:undefined,turning:undefined,wind:seasonalWind(preview.season,LOOKS[preview.weather],time)},preview)
    if(lens.bird?.overlook)ctx.over=lens.bird.overlook
    dated()
    const melted=frosty.step(elapsed,ctx)
    if(melted!==undefined)ctx.wet=Math.max(wetness(ctx),melted)
    if(midnight.clear&&!menu)ctx.turning=clearSky(ctx.turning??{...LOOKS[ctx.weather],weather:ctx.weather},midnight.clear)
    // The menu has the plain look of each weather, as its still pictures do.
    ctx.front=menu||game.work||preview?undefined:passing.front
    if(!menu&&!game.work){
      const date=ctx.date,height=sunPosition(ctx.hour,ctx.season,undefined,date).y,asked={season:ctx.season,hour:ctx.hour,height,date}
      ctx.heaven=preview?photoDays.step(elapsed,{...asked,weather:ctx.weather}):days.step(elapsed,{...asked,weather:settings.weather,live:!!settings.live,turning})
    }
    const tramView=!shared&&!metroEye&&(game.mode==='drive'||game.mode==='ride')
    const portalGated=tramView||!!onBoard
    const onTram=!shared&&!metroEye&&!game.walking
    // Place the eye before the environment, then submit actors with current light.
    ctx.ride={dt:step,bed}
    fleet.sprung=level.sprung
    fleet.player.springs.serve(game.train instanceof Cab&&!game.walking?game.train.coffee:undefined,!!game.train.flip)
    // The tram of a film goes on while the journey waits.
    const own=lapse?.changing?lapse.shown:game
    if(!game.walking){const {car}=own;fleet.player.pose(car.s,car,ctx,undefined,settings.reduced&&INSIDE.includes(game.view)?'still':'moving')}
    if(!metroEye)lens.update(game,fleet,dt,settings,inputs,titleTime)
    if(!menu){act.play?.(step,ctx);act.also?.(step,ctx)}
    // Only now is the hour that of the picture. Compared before `act` had set its own, it jumped in every picture of a film, and none of them had traced light.
    // The shutter can take this very frame, before the next turn of a mirror or the distant sun.
    if(previous&&!ctx.year&&(ctx.season!==previous.season||ctx.weather!==previous.weather&&!ctx.turning||
       !lapse&&Math.abs(ctx.hour-previous.hour)>(preview?0:.08)))display.kept?.again()
    if(!portalGated)updatePortals()
    const silent=menu||game.paused||settings.muted||lens.free||lens.bird
    if(!shared&&metroNetwork?.surface){
      const foot=game.walking&&!silent&&step>0&&settings.voices&&settings.volume&&settings.effects?game.walker:undefined
      const hall=foot&&portals?.streetConcourse?.streetSurface(foot.x,foot.z,foot.y)
      metroNetwork.surface((lens.bird?.hours?.shown??game).clock,camera.position,hall?sound.context():undefined,!game.walking&&!menu&&!lens.free)
    }
    camera.getWorldDirection(forward)
    if(!menu&&!covered)rideBegun()
    display.behind?.begin(camera,covered,onTram&&!lens.free)
    display.sheets?.step(camera,display.behind?.above)
    // The camera can fly across a covered area while the timetable is paused.
    // Unknown ground keeps the last answer, so a ride does not blink between tiles.
    const cover=city.cover(camera.position)
    if(cover>-Infinity)below=T.MathUtils.smoothstep(cover,6,12)
    else if(onBoard==='sealed'||onBoard==='hidden'){below=1;rested=true}
    ctx.below=below
    // The eye takes a second to get used to the lamps, but a cut shows the place as it is.
    const inHall=roofed(camera.position),near=inHall||ctx.night>.01&&hallOver(camera.position)?1:metroEye&&metroNetwork?metroNetwork.platform:0
    const cut=settled.distanceTo(camera.position)>40
    platform+=(near-platform)*(cut?1:1-Math.exp(-3*dt))
    settled.copy(camera.position)
    ctx.platform=platform
    hallward+=(Number(inHall)-hallward)*(cut?1:1-Math.exp(-3*dt))
    ctx.inHall=hallward
    if(below>.99)tunnelLamps(camera.position,forward,platform)
    const overhead=metroEye&&metroNetwork?Math.max(near,metroNetwork.roof):near
    roof+=(overhead-roof)*(cut?1:1-Math.exp(-3*dt))
    ctx.roof=roof
    show?.restore()
    thunder.restore()
    const aboard=tramView&&!lens.free&&(!lens.bird||!!lapse?.aboard)
    let pane:T.Vector3|undefined
    if(aboard&&game.view==='cab'){
      const {tx,tz}=nearCar(own.route,own.car.s,camera.position),ahead=driverSeat.z*(game.train.direction===-1?-1:1)
      pane=windscreen.copy(camera.position).add({x:tx*ahead,y:0,z:tz*ahead})
    }
    ctx.night=sky.update(ctx,camera,forward,lighting(camera.position,dt,lens.bird?.sunset,onBoard?metroNetwork?.roof:0,pane),elapsed)
    if(menu)ctx.midnight=undefined
    else{
      // A photo can have another hour than the journey, in the same night.
      const other=preview?mod(ctx.hour*3600-game.clock+43200,86400)-43200:0
      midnight.update({clock:game.clock+other,season:ctx.season,date:ctx.date},camera.position,elapsed,below<.5&&roof<.5,lapse?.rockets)
      ctx.midnight=midnight.now
      if(midnight.up)sky.u.awake.value.x=homesUp(awake(ctx.hour)[0],midnight.up)
      // Nothing of it exists before the first night that has it.
      if(midnight.t!==undefined)show??=createShow(scene,display,sky,initialLevel,town,far.land)
      show?.update(midnight,camera.position,elapsed,ctx.wind??.5,(1-below)*(1-roof),settings.reduced,lapse?.rockets?.share)
    }
    thunder.light(ctx,camera.position,forward,time,elapsed,(1-below)*(1-roof),!!settings.reduced)
    sky.u.streetSky.value?.update(city.active,camera.position,city.changed)
    lying.value=sky.u.snow.value
    surfaceWater.value=sky.u.rain.value
    if(scanned.value)wheelYear(ctx.year?.snow,city.ground.tiles,camera.position,track.trackBed,walks,city.ground.levels)
    if(scanned.value&&!ctx.year)wheelTracks(city.ground.tiles,camera.position,lying.value>0,track.trackBed,walks,city.ground.levels,{step:elapsed,whole:fleet.hurry})
    const passes=post?level.passes:0
    const p=camera.position
    eastScenery?.updateTracks(p)
    // This far down the sun, the rain, the lamps and the wet ground have all faded out. One whole
    // update has to say so before the street may rest, or the last of each would stay on.
    const deep=(ctx.below??0)>.99,atStation=onBoard==='sealed'||onBoard==='sealed-warm'
    if(passes===3&&inMetro){
      ctx.cars=metroNetwork?.trains
      ctx.carriage=metroNetwork?.carriage
    }
    if(passes===3){
      ctx.roofed=metroNetwork?.roofed
      ctx.sheltered=metroNetwork?.sheltered
    }
    if(metroNetwork&&onBoard&&onBoard!=='full'&&(!atStation||deep&&rested)){
      // The streets above stream in throughout the bore. They go to the graphics card
      // only near its mouth, so that the first street frame does not upload the entire view.
      const upload=tick%12===0,warming=onBoard==='warm'||onBoard==='sealed-warm'
      if(warming){void prepareStreet(true);void prepareSurfaceFleet()}
      if(upload||warming)city.update(camera,forward,ctx,heavyAdvance,performance.now(),warming?'warm':'bore')
      else city.underground(camera,ctx,tick%12)
      if(warming&&!heavyAdvance){
        life.traffic?.flow.approach(game.clock,p.x,p.z,3)
        track.prepare(p,performance.now()+6)
        fleet.prepare(game,ctx,p)
      }
      if(upload&&warming){
        stationsNear(p,()=>optics.warmStreet(passes),true)
      }
      lastMirror=false
      lastShadowChanged=-1
      sound.speaking(0)
      updateSound(step,false)
      if(atStation){
        // Whoever just came aboard may have left a cloud of breath on the platform.
        winter.update(step,ctx,camera)
        stationsNear(p,()=>withEscalatorView(updatePortals),true,false,true)
        // No sun gets here, so nothing asks for its shadows.
        const {shadow}=sky.sun,{intensity}=shadow
        shadow.intensity=0
        try{drawSealed(outdoors(),()=>stationsNear(p,()=>optics.render(ctx,passes),true,false,true),display.shadowMap)}
        finally{shadow.intensity=intensity}
      }else drawEnclosedMetro(scene,metroNetwork.root,sky,city.layers,display.shadowMap,()=>stationsNear(p,()=>optics.render(ctx,passes),true,false,true))
      tick++
      return
    }
    rested=deep
    part('city')
    const cityBegan=performance.now()
    const reflective=level.reflections
    // The street stays hidden while the station lighting settles, too.
    city.update(camera,forward,ctx,heavyAdvance,performance.now(),atStation?'warm':sealed)
    // Time stands still in every picture until the first one is on the screen.
    if(started&&dt>0&&!menu)city.ride()
    const share=(reflective||level.shore&&display.api==='WebGPU')&&city.cover(p)<2
      ?sky.land.mirror(camera,dt,cut||dt===0):0
    farSea.look(cut||!!city.recording)
    sky.rests.sea=farSea.hidden
    const mirror=share>0&&!farSea.hidden
    streetLife(camera,forward,ctx.season,ctx.hour,ctx.weather==='rain',ctx.season==='winter'||ctx.weather==='snow',onTram&&game.view==='cab'&&!lens.free&&!lens.bird,ctx.weather==='snow',ctx.day)
    // Make the distant shore visible under the fade without blocking a departure on downloads.
    if(light&&!limitedMemory&&openingAge<1.8)city.horizon.pump(3,8)
    spent.city=performance.now()-cityBegan
    for(const hall of halls)hall.resident?.(city.ground.tiles)
    if(cityOnly)return
    const tileBuilt=city.busy
    part('what stands and moves')
    details.update(ctx)
    details.units?.step(camera.position,{lacking,unseen:display.unseen,season:ctx.season,day:ctx.day})
    skins?.step(camera.position.x,camera.position.z,city.active.values(),details.units?.all())
    track.update(camera,ctx)
    if(started&&!tileBuilt)restMore(performance.now())
    const indoors=onTram&&!menu&&INSIDE.includes(game.view)
    // A train opens its own cabs, and the Metro does it for its own.
    if(!inMetro)enter(indoors&&fleet.player.livery!=='train'?fleet.player.group:null)
    fleet.player.springs.stir=indoors&&!lapse?happenings.add:undefined
    fleet.update(lapse?.shown??game,ctx,camera,true,forward,level.detail,mirror,heavyAdvance||tileBuilt,lens.free||lens.bird&&!lapse?.inside?camera.position:undefined)
    // Behind the menu too the calendar decides, if the game follows the real clock.
    flags?.update(light&&settings.live?{...ctx,date:new Date}:ctx.year?{...ctx,date:undefined}:ctx,camera.position,forward,city.active.values())
    if(gives&&!covered){
      pressWires(step,camera.position,runners())
      swinging?.update(step,camera.position,city.active.values(),settings.reduced)
    }
    // A phone loads a cab, and makes the inside of a commuter train, when somebody first looks.
    if(limitedMemory&&onTram&&!menu&&settle.look(covered,fleet.player,indoors))return
    if(!menu&&!foreseeing&&!covered){
      if(game.walking)storyRoute=undefined
      else if(storyRoute!==game.key){
        storyRoute=game.key
        stories.ride(game.route,game.train.s,hetki.itinerary(ctx.hour),ctx)
      }
      stories.begin(game.clock,game.walking,camera.position,forward,game.train.s)
    }
    if(!menu){
      yard.update(game,ctx,camera,level.detail,level.compact)
      farTrains.update(lapse?.shown??game,ctx.night,camera,level.detail,level.compact)
      winter.update(step,ctx,camera)
      caps?.update(step,ctx.season==='winter',camera.position,[city.layers.objects,city.layers.bridges,track.wireLayer,track.stops],()=>[...fleet.visible.map(({train})=>train),...fleet.player.group.visible?[fleet.player]:[]],loose)
      falls?.update(game.clock,step,camera.position,city.active.values(),runners())
      if(!level.compact&&level.detail===2&&!covered)arcs.update(game.clock,step,ctx.hour,camera,runners())
      const own=game.walking||isTrain(game.stock)?undefined:ownTram()
      if(!level.compact&&level.detail>=1&&!covered)wake.update(game.clock,step,ctx,camera.position,life.cars,fleet.visible,own)
      blizzard.lie(step,camera.position,(ctx.below??0)<.5&&!covered,life.cars,own?[...fleet.visible,own]:fleet.visible)
      if(!level.compact&&level.detail>=1&&!covered&&game.train instanceof Cab)wake.pours(game.clock,step,game.route,game.train)
      if(!covered&&level.detail===2)answers?.update(game.clock,step,ctx,camera,life.cars,own?[...fleet.visible,own]:fleet.visible,(x,z)=>city.ground.surface(x,z,camera.position.y),level.passes===3)
      litter?.update(ctx.time,covered||level.detail!==2?undefined:ctx.year?ctx.year.fallen>0?'autumn':undefined:ctx.season==='winter'?undefined:ctx.season,camera.position,wake.near,wetness(ctx),level.passes===3,ctx.year)
      life.guests=scenes.update({...ctx,stories,forward,walker:game.walking?game.walker:null,people:life.people,
        crowd:level.crowd},camera.position)
      const delivery=game.errand
      if(delivery&&!delivery.report){
        const {x,y,z,bearing}=delivery.task.target
        if(Math.hypot(x-camera.position.x,z-camera.position.z)<65)
          life.guests=[...life.guests,{x,y,z,id:985321,yaw:bearing,speed:0,pose:'wait'}]
      }
    }else life.guests=[]
    // Whoever is in the present picture stays there.
    if(!foreseeing){
      life.freeWindow=hetki.freeWindow({...ctx,stories},camera.position)
      life.ownEyes=!lens.free&&!lens.bird&&!inMetro&&!menu
      life.update(lapse?.exposed||lapse?.changing?lapse.shown:game,ctx,camera,forward,lens.gait)
      if(traces&&!lapse&&!ctx.year){
        const afoot=!menu&&!covered&&game.walking&&game.mode==='walk'&&!game.bicycle
        traces.update({clock:game.clock,season:ctx.season,wet:wetness(ctx),fall:fallsNow(ctx),eye:camera.position,
          gait:afoot?lens.gait:undefined,people:life.people,feet:id=>life.feet(id),cars:life.cars})
        ageTraces(display,step,camera.position,{fall:ctx.weather==='snow'?fallsNow(ctx):0,thaw:ctx.season==='winter'?T.MathUtils.smoothstep(temperature(ctx),-2,2):0})
      }
      life.yourself?.cast(sky.sun)
    }
    fleet.drawRiders(ctx,camera.position,mirror||reflective&&level.deep?undefined:forward)
    signals.update(ctx,camera.position)
    const speaker=hetki.update({...ctx,stories,whistle:silent?undefined:whistle,steam:winter.steam,people:life.people},camera.position,game)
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
    harbour?.update({clock:ctx.clock??ctx.time,season:ctx.season,day:ctx.day,snow:ctx.season==='winter'},camera.position,city.changed)
    weatherFX(ctx,game,passes,camera,vehicles)
    rainlight.update(ctx,level.rainlight,heavyAdvance||tileBuilt,life.group.visible?life.life.pedestrians:undefined)
    const mirrorMoved=!lastMirror||lastMirrorPos.distanceToSquared(p)>.0025||
      Math.abs(camera.quaternion.dot(lastMirrorQuat))<.99998||Math.abs(ctx.hour-lastMirrorHour)>1e-4
    const mirrorStride=mirrorMoved?level.mirrorStride:level.stillMirror
    // A fixed-step recording needs every moving view. During play give
    // tile uploads two frames of breathing room, even on Ultra.
    const busy=heavyAdvance||tileBuilt
    const followMirror=mirrorMoved&&(game.paused&&!lens.bird||level.deep&&(!!city.recording||mirrorSkipped>=2))
    const due=tick%mirrorStride===0
    const drawMirror=mirror&&sky.land.waterInView&&(cut||!lastMirror||followMirror||(!busy&&due))
    mirrorSkipped=mirror&&mirrorMoved&&!drawMirror?mirrorSkipped+1:0
    // A scheduled one- or two-frame wait is short enough to reproject
    // the previous image. Longer delays on lower settings ease to sky.
    const late=mirrorSkipped>0&&due&&(!level.deep||mirrorSkipped>2)
    const strength=share*sky.land.freshness(dt,drawMirror,late,cut||!lastMirror)
    part('mirror and light')
    if(drawMirror){
      stationsNear(p,()=>{
        if(portalGated)updatePortals()
        // Quays share a tile with street props. Reflect their walls and
        // railings, leaving the other details out of the mirror.
        const hide=reflective?mirrorHide:shoreHide,base=hide.length
        for(const tile of objects.children){
          if(!tile.userData.quay)hide.push(tile)
          else for(const child of tile.children)if(child!==tile.userData.quay)hide.push(child)
        }
        try{sky.reflect(camera,strength,true,hide)}finally{hide.length=base}
      },metroEye,onTram)
    }else sky.reflect(camera,mirror?strength:0,false,mirrorHide)
    if(drawMirror){
      lastMirrorPos.copy(p)
      lastMirrorQuat.copy(camera.quaternion)
      lastMirrorHour=ctx.hour
    }
    lastMirror=mirror
    const sunMove=lastShadowPos.distanceToSquared(sky.sun.position)
    const targetMove=lastShadowTarget.distanceToSquared(sky.sun.target.position)
    const shadowSamePos=sunMove<.0225&&targetMove<.0225
    const shadowStatic=level.shadows&&!lapse?.changing&&!city.changingStreets&&game.paused&&!shadows.holes&&lastShadowPaused&&lastShadowChanged===city.changed&&
      sunMove<1e-4&&targetMove<1e-4
    // Buildings, trees and other still things are redrawn every few frames,
    // later during heavy traffic ticks and tile builds. Whatever moves is
    // drawn into the map every frame. See shadows.ts.
    const shadowStride=shadowSamePos?level.stillStride:level.shadowStride,shadowReach=level.shadowReach
    const shadowDefer=(heavyAdvance||tileBuilt)&&shadowSkipped<4&&lastShadowChanged>=0
    const shaded=level.shadows&&(level.compact||sky.sun.intensity>.005)&&!((sealed||atStation)&&deep),dark=level.compact&&!sky.u.sunBright.value
    if(dark!==shadows.dark){
      shadows.dark=dark
      if(!dark)startSun()
    }
    sky.sun.shadow.intensity=shaded&&!dark&&!shadows.starting?1:0
    if(!shaded)lastShadowChanged=-1
    // In a year of thirty seconds the sun crosses the sky within one, and shade that follows in steps would flash.
    const sweeping=!!lapse?.exposed&&!shadowSamePos||!!lapse?.changing
    const stillSkip=!shaded||shadowStatic||!sweeping&&(shadowDefer||!game.paused&&lastShadowChanged===city.changed&&
      sunMove<shadowReach**2&&tick%shadowStride!==0)
    display.shadowMap.autoUpdate=shaded&&(!shadowStatic||shadows.starting)
    if(!stillSkip){
      shadows.refresh()
      lastShadowPos.copy(sky.sun.position)
      lastShadowTarget.copy(sky.sun.target.position)
      lastShadowChanged=city.changed
      lastShadowPaused=game.paused&&!city.changingStreets
      shadowSkipped=0
    }else shadowSkipped++
    passingGlass(game.walking||isTrain(game.stock)?undefined:fleet.player,fleet.visible)
    tramLamps.length=0
    const beam=ctx.night>.04?Math.max(ctx.night,rainfall(ctx)*.55):0
    const lampmap=level.compact&&level.shadows&&!passes
    if(beam>.04&&(level.detail>=1||lampmap)){
      if(initialLevel.passes===3)shading=standing(camera.position,game.solids,game.bystanders)
      if(!game.walking){
        const gp=game.pose
        const braking=(game.train.brake??0)>.08||game.train.speed<.15
        pushTramLamps(fleet.player,gp,beam,lampmap,braking,game.car.lamps,game.car.flip,
          lampmap||inMetro?0:fullBeam.update(step,game.route,game.train.s,fleet.visible,ctx))
        pushTramWindows(fleet.player,gp,game.car,beam,lampmap,['cab','saloon','aisle','front'].includes(game.view))
      }
      for(let i=0;i<fleet.visible.length&&tramLamps.length<(lampmap?14:initialLevel.passes===3?300:64);i++){
        const v=fleet.visible[i]
        // On High and Ultra the beam of a tram fades out with the metres, and does not come on at once.
        const far=passes>1?beam*(1-T.MathUtils.smoothstep(Math.sqrt(v.dist),90,130)):v.dist>6400?0:beam
        if(far<=0)continue
        pushTramLamps(v.train,v.pos,far,lampmap,v.entry.speed<.2,v.entry.lamps,v.entry.flip)
        if(v.dist<=6400)pushTramWindows(v.train,v.pos,v.entry,beam,lampmap)
      }
      if(life.group.visible&&life.fleet.group.visible)tramLamps.push(...life.fleet.pools)
      yard.lamps(tramLamps,beam,game.clock)
      farTrains.lamps(tramLamps,beam)
      if(!menu)tramLamps.push(...scenes.lamps,...hetki.lamps,...settings.reduced?[]:arcs.lamps)
      if(tramLamps.length)ctx.dynamicLamps=tramLamps
    }
    ctx.hours=!!lapse
    ctx.exposed=lapse?.exposed
    if(!menu&&life.group.visible)ctx.glows=life.signalled
    ctx.road=passes===3?life.roadUsers:undefined
    ctx.people=passes===3&&!inMetro?life.people:undefined
    if(passes===3&&!inMetro)ctx.cars=fleet.visible
    ctx.tram=passes===3&&!inMetro?fleet.player:undefined
    ctx.tracking=aboard&&(game.view==='exterior'||game.view==='chase')||menu
    ctx.cabin=aboard&&(game.view==='cab'||game.view==='saloon'||game.view==='aisle'||game.view==='front')?
      {...nearCar(own.route,own.car.s,camera.position),car:fleet.player.group,wide:isTrain(game.stock),front:game.view==='cab'||game.view==='front',outside:game.view==='front'}:null
    shadows.people?.prepare(camera,shaded&&level.deep?sky.u.daylit.value:0)
    if(passes===3)shadows.cabin=ctx.cabin&&!ctx.cabin.outside?fleet.around(p):undefined
    // On a Metro ride the Metro knows whose cab it is.
    if(!onBoard)lookThrough(ctx.cabin&&game.view==='cab'?ctx.cabin.car:null,camera,step,{speed:game.train.speed,cold:ctx.season==='winter'||ctx.weather==='snow',
      springs:settings.reduced?undefined:fleet.player.springs,coffee:game.train instanceof Cab?game.train.coffee:undefined})
    lamplight?.update(camera,ctx,lampmap)
    glass.update(ctx,camera)
    const drawBegan=performance.now()
    draw(()=>{
      if(sealed&&!onBoard)warmWalk(p,passes)
      if(passes===3&&reflective){
        const base=aroundHide.length
        for(const tile of objects.children){
          if(!tile.userData.quay)aroundHide.push(tile)
          else for(const child of tile.children)if(child!==tile.userData.quay)aroundHide.push(child)
        }
        try{stationsNear(p,()=>surroundings.update(camera,true,aboard?3.2:0,aroundHide,dt,life.yourself),metroEye,onTram,sealed||atStation,true)}
        finally{aroundHide.length=base}
      }
      else surroundings.update(camera,false,aboard?3.2:0,aroundHide,dt)
      if(rain){
        rain.spray.update(game.clock,ctx.night,passes===3&&!sealed&&!inMetro)
        rain.update(ctx,{eye:camera.position,ahead:forward,ground:city.ground.surface(camera.position.x,camera.position.z,camera.position.y-1).y??camera.position.y-1.7,cars:life.cars,trams:game.walking||isTrain(game.stock)?fleet.visible:[...fleet.visible,ownTram()],rooms:vehicles,whole:passes===3&&!sealed&&!inMetro,step:dt})
        answers?.settle(dt,ctx.season==='winter'&&passes===3&&!sealed&&!inMetro)
      }
      drawSealed(sealed||atStation?outdoors():[],()=>
        stationsNear(p,()=>{
          // Aboard a tram or Metro train only the halls and parts that this picture shows need to
          // move. They follow the clock, so the first picture of the rest is right too.
          if(portalGated&&!drawMirror)withEscalatorView(updatePortals)
          city.flora.seen(camera,()=>optics.render(ctx,passes,!settings.reduced&&!lens.bird&&!game.walking))
        },metroEye,onTram,sealed||atStation))
    })
    lapse?.drawn?.()
    if(shaded&&!foreseeing)shadows.submitted()
    spent.picture=performance.now()-drawBegan
    tick++
    halted?.rest(tileBuilt||city.busy)
    if(!menu&&(!lens.bird||lapse))updateSound(step,true,silent?undefined:hetki.rave)
    if(!menu&&game.walking&&farTrains.warns(game,game.walker)){
      sound.antic('warning')
      if(settings.captions)showCaption('Varokaa ohittavaa junaa. / Se upp för passerande tåg.',5)
    }
  }
  function updateSound(step:number,street:boolean,stage?:typeof hetki.rave){
    const p=camera.position,above=lens.bird?.hours,air=above?.air??0,loud={dt:step,volume:settings.volume*(settings.effects??1)*(above?.street??1),muted:settings.muted}
    const {distance:shore,density,water}=sky.land.surroundings(p)
    const ease=1-Math.exp(-step/1.5)
    watery+=(.04+.79*smooth((150-shore)/125)-watery)*ease
    trafficBed+=(.04+.89*density-trafficBed)*ease
    ctx.watery=watery
    // The Metro has a mix of its own, and none of the street comes down there.
    if(!street)return sound.update({...loud,view:'walk',placed:[]})
    const {walking,bicycle,train}=game,t=walking?undefined:train
    const side=camera.matrixWorld.elements
    const range=stage?Math.hypot(stage.x-p.x,stage.y-p.y,stage.z-p.z):0
    const rave=stage?{set:stage.set,distance:range,
      pan:((stage.x-p.x)*side[0]+(stage.z-p.z)*side[2])/Math.max(range,.1)}:undefined
    // Indoors neither rain nor wind is heard, and little of the street.
    const indoors=roofed(p),dry=indoors||(ctx.below??0)>.5
    const place={...loud,...ctx,...dry&&{weather:'clouds' as const,wind:0},doors:t?.doors??0,fall:(ctx.turning?.fall??1)*(1+1.6*(ctx.storm?.pour??0))*(1-air),
      ...air&&{wind:T.MathUtils.lerp(ctx.wind??.4,.8,air)},
      view:walking?'walk' as const:above?.air!==undefined&&!above.aboard?'exterior' as const:game.view==='cab'?'cab' as const:game.view==='saloon'||game.view==='aisle'?'saloon' as const:'exterior' as const}
    sound.update({...place,...ears.listen({...place,game,camera,density,watery,water:shore<90&&!frozen(water)?water:undefined,below:ctx.below??0,hall:underTracks(p.x,p.z,p.y)?'passage':indoors,
      work:yard.sound(),train:farTrains.sound,night:midnight.t===undefined?undefined:{plan:midnight.plan,t:midnight.t},thunder:thunder.now,hush:hush.now}),
      rave,patter:answers?.patter,speed:t?.speed??0,cycling:bicycle,footfall:walking&&!bicycle&&step>0?lens.gait.landed:0,running:lens.gait.run,
      deep:blizzard.muffles,lying:lying.value,cold:dry?0:rime.value,dead:hush.dead,city:dry?.2:T.MathUtils.lerp(trafficBed,.95,air),wiper:(sky.u.film.value>0?optics:glass).wiper})
  }
  const frozen=({x,z}:{x:number;z:number})=>sky.land.iceLevel(x,z,ctx.season)!==undefined
  /** Set up the chosen journey as Ride would, and find out what its first picture shows. Ride sets it up again. */
  async function rehearse(same:()=>boolean){
    const choice=begins?.()
    if(!choice||!limitedMemory||!post||display.api!=='WebGPU')return
    const goes=async()=>{await idle?.();return !!idle&&same()}
    resize()
    game.start({mode:'ride',key:choice.key,index:choice.index,time:settings.time??undefined})
    if(game.stock==='valmet')return
    if(!await goes())return
    lens.free=null
    lens.reset()
    fleet.setRoute(game.key,game.number,game.stock)
    if(!await goes())return
    fleet.warm(routes[game.key],game.stock)
    if(!await goes())return
    cityOnly=true
    try{frame(0,{})}finally{cityOnly=false}
    if(!await goes())return
    const seen=await warm.ahead(()=>{frame(0,{})})
    if(idle&&same())foreseen=seen
  }
  /** Build the streets where the journey on the trip page would begin, and those of the next choice, until one is pressed. */
  async function waitThere(){
    let last=''
    while(idle){
      const place=chosen()
      if(!place||place.name===last){
        await new Promise(resolve=>setTimeout(resolve,400))
        continue
      }
      last=place.name
      ready=false
      foreseen=undefined
      const same=()=>chosen()?.name===last
      await city.approach(place.pose,async()=>{await idle?.();return same()})
      if(!same()){
        last=''
        continue
      }
      story?.step('the first streets are ready')
      // The streets of an earlier choice go now.
      tidied=performance.now()
      void tidy().then(()=>{ready=same()})
      await idle?.()
      await rehearse(same)
    }
  }
  // All of this serves any journey, and so do the cars and the people. The rest depends on the one that is chosen.
  await settleDown()
  if(idle&&launch)await Promise.race([launch,prepareStreet(true).catch(error=>console.warn('Street life will load with the journey',error))])
  await settleDown()
  if(idle&&launch&&begins)await Promise.race([launch,waitThere()])
  if(launch)await launch
  resize()
  progress(.65)
  await nextPaint()
  if(!ready)await tidy()
  if(launch){
    title()
    // A Metro departure lights its trains before the first shared street frame.
    ctx=conditions(settings.season,settings.weather)
  }
  else await prepare({mode:'menu'},v=>progress(.65+v*.27),false,note)
  // A desktop has room to fetch the street ahead of the first journey.
  if(deferredStreet&&!limitedMemory)setTimeout(()=>void prepareStreet(true).catch(error=>console.warn('Street life will load with the journey',error)),2500)
  progress(.97)
  await nextPaint()
  async function waitForScans(){
    await loadScans(display,note,level.scans)
    if(level.scans!=='none'&&!scanned.value)throw Error('Missing street textures')
  }
  return {get level(){return level},far:{land:far.land,stored},places:()=>city.places,relief:(x:number,z:number)=>far.land.relief(x,z),
    /** What belongs to houses and what stands in the streets, but in no layer of the city. */
    homes:()=>[details.units?.group],kerbside:()=>[signals.group,life.lenses,marine.group,harbour?.group,yard.group,farTrains.group,...stationShapes()],
    /** Whether the eye is out of doors, with a way up. */
    skyAbove:()=>city.cover(camera.position)<1&&!roofed(camera.position),
    /** Whether the eye is in a hall or a tunnel whose lamps are known, so that rays find its light. */
    amongLamps:()=>metresToRoom(camera.position.toArray())===0,waitForScans,reduce,points:optics.points,act,screen,shadows,winter,caps,falls,skins,wake,yard,eastScenery,westRooms,scene,camera,display,sky,city,game,paths,routes,table,network,meta,metro:metroNetwork&&metro,metroUnavailable:metroUnavailable||!!metro&&!metroNetwork,nativeRoomFailures,
    stories,scenes,hold,passing,damp,spells,nights,calendar,midnight,thunder,hush,blizzard,flags,days,photoDays,
    openAllStations,stationsAdded,
    /** Whether the street doors of a station are still to be built. */
    stationWaits:(station:string)=>waiting.has(station)||arriving.has(station),
    /** Builds the station of this door first. */
    openDoor:(entrance:string)=>openStations(reviewedDoors?.filter(d=>d.entrance===entrance).map(d=>d.station)??[]),
    /** The ways in of those stations, for the map. */
    doorsToCome:()=>comingDoors(reviewedDoors?.filter(d=>!doors.some(({entrance})=>entrance===d.entrance)&&!nativeRoomFailures.has(d.entrance))??[]),
    showDepartures,metroNetwork,streetAccess,halls,joinedDoors,sourceEast,surface,fleet,life,marine,hetki,signals,track,layers,forward,
    releaseMenuLight,lens,sound,talk,surroundings,rainlight,frame,realLight,get halted(){return halted},foresee,frameSharedWalk,frameSharedMetroRide,spent,resize,fits,rest,prepare,prepareEmergence,prepareStreets,emerge,title,gl:display.health,optics,unported:()=>unported(scene),get ctx(){return ctx},get tick(){return tick},get titleTime(){return titleTime}}
  }catch(error){
    deferAdverts(false)
    throw error
  }
}

export type Stage=Awaited<ReturnType<typeof makeStage>>
