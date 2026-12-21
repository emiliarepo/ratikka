import {westRoomFit} from './access/native-west.js'
import {AALTO} from './aalto/layout.js'
import {nativeRuoholahtiFrame} from './access/native-ruoholahti-area.js'
import {ruoholahtiStreetStation} from './west/ruoholahti-street.js'
import {mountedSourceSornainenA,sornainenAStation} from './access/source-sorn-a.js'
import {bindManualFinalSill,m300SillBodySweep} from './access/manual-final-sill-study.js'
import {nativeManualTerminalReceivers} from './access/native-manual-terminal-receiver.js'
import {createLiveCabEgress} from './access/live-cab-egress.js'
import type {CabStudyInput} from './m300/cab-egress-study.js'
import type {JourneyInput} from '../core/session.js'
import {ordinaryManualStage,qualifyOrdinaryManual} from './access/ordinary-manual-stage.js'
import {resolveManualCommonRail} from './access/manual-span-inventory.js'
import type {MetroStart} from './journey.js'
import {cityRevision,cityProducer} from '../core/city-url.js'
import type {LocalHertsiWalkLeaf} from './access/local-hertsi-walk.js'
import {tapiolaId} from './tapiola/layout.js'
import {startNativeDoorEye} from './access/native-door-eye.js'
import {universityNativeFrame} from './central/university-native-frame.js'
import {universityStation} from './central/university-public-fit.js'
import {drawMetroInNativeStage} from './access/native-stage-frame.js'
import {centralOwnedNativeOrigin} from './central/railway-native-depth.js'
import {sourceCentralOrigin} from './access/native-room-owners.js'
import type {StreetPortal} from './access/street-portal.js'
import {kamppiEastNativeFrame} from './kamppi/east-native-frame.js'
import {kamppiStation} from './kamppi/east-fit.js'
import {hakaniemiNativeFrame,hakaniemiNativeStation} from './east/hakaniemi-native-frame.js'
import {KEILA_A} from './keilaniemi/geometry.js'
import {localKeilaAApproach} from './keilaniemi/a-approach.js'
import {centralBankStation,createMappedCentralBank} from './central/mapped-bank.js'
import {eastAccess} from './east-access/contract.js'
import {eastStation} from './east-access/geometry.js'
import * as T from 'three'
import {clamp} from '../core/route.js'
import {stationRooms} from './access/station-rooms.js'
import type {Point} from './stations/frame.js'
import type {Direction} from './bore/alignment.js'
import type {M300Pose} from './m300/index.js'
import {createBores} from './bore/index.js'
import {createCrowd} from './crowd/index.js'
import {places} from './crowd/places.js'
import type {SkyTime} from '../view/weather.js'
import {createDisplays} from './displays/index.js'
import {platformReflections} from './stations/reflection.js'
import {createStations,exactCompiledIsland} from './stations/index.js'
import {exactNativeTapiolaRoom} from './tapiola/index.js'
import {metroCamera} from './camera.js'
import {createExchange} from './exchange/index.js'
import {metroFleet} from './fleet.js'
import {createMetroSound} from './sound/index.js'
import {MetroJourney} from './journey.js'
import {callAt,outOfService,type MetroService} from './service.js'
import type {MetroData} from './data.js'
import type {Stage} from '../view/stage.js'

// The western bore ends at the daylight portal. Covered sections farther
// east still need the street scene for rail, lining and open sightlines.
export function metroRideSurface({id,bore,surface,stops}:Direction,pose:(s:number)=>M300Pose,
  s:number,eye:Pick<M300Pose,'x'|'y'|'z'>){
  if(!bore||!surface||bore[1-id]!==surface[id]||!(s>bore[0]&&s<bore[1]))return 'full'
  const p=pose(s),offset=(eye.x-p.x)*p.tx+(eye.z-p.z)*p.tz
  const along=s+offset
  if(!(Math.abs(offset)<55&&along>bore[0]&&along<bore[1]))return 'full'
  const rail=pose(along),height=eye.y-rail.y
  if(!(height>1&&height<4&&Math.hypot(eye.x-rail.x,eye.z-rail.z)<2))return 'full'

  // Keep the 190 m bore draw radius plus the platform and train ends
  // clear of the cut. Allow a longer view down the daylight approach.
  const lo=Math.min(s,along),hi=Math.max(s,along)
  let clearance=Math.min(lo-bore[0],bore[1]-hi)-550
  for(const stop of stops)clearance=Math.min(clearance,Math.max(lo-stop.s,stop.s-hi)-300)
  return clearance<=0?'full':clearance<120?'warm':'hidden'
}

export interface MetroSettings extends Partial<Pick<SkyTime,'season'|'weather'>> {
  fov:number
  quality:number
  reflections?:boolean
  muted:boolean
  effects:number
  volume:number
  voices:boolean
  calls:boolean
  speech:number
  captions:boolean
  reduced?:boolean
}

function audioMix(context:AudioContext,caption:(line:string|null)=>void){
  const limiter=context.createDynamicsCompressor()
  const bus=context.createGain(),speech=context.createGain()
  bus.connect(limiter);speech.connect(limiter)
  limiter.connect(context.destination)
  const sound=createMetroSound(context,bus,speech,caption)
  let a=-1,b=-1
  return {context,bus,sound,
    level(settings:MetroSettings){
      const gain=settings.muted?0:settings.volume,world=gain*settings.effects,voice=gain*settings.speech
      if(a!==world)bus.gain.setTargetAtTime(a=world,context.currentTime,.015)
      if(b!==voice)speech.gain.setTargetAtTime(b=voice,context.currentTime,.015)
    },
    dispose(){
      sound.dispose()
      bus.disconnect();speech.disconnect();limiter.disconnect()
    }
  }
}

export function underground(data:MetroData,service:MetroService,settings:MetroSettings,context:AudioContext|undefined,
                            caption:(line:string|null)=>void,seed:number,stage:Stage,nativeAaltoARoom=false,nativeAaltoBRoom=false,hertsiWalk?:LocalHertsiWalkLeaf,sourceEastWalk=false){
  const network=service.throughService&&stage.metroNetwork?.data===data?stage.metroNetwork:undefined
  const scene=network?stage.scene:new T.Scene()
  const layer=network?.root??scene
  const camera=network?stage.camera:new T.PerspectiveCamera(64,1,.045,8000)
  if(network?.surface)throw Error('Metro already mounted in this city')
  const dark=new T.Color(0x030407)
  if(!network)scene.background=dark
  const fill=new T.HemisphereLight(0xfffaff,0x9398a1,1.75)
  const key=new T.DirectionalLight(0xfff3dd,2.08)
  key.position.set(6,7,-4)
  const quality=settings.quality>0?'high':'light'
  const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)
  const flags=new URLSearchParams(location.search)
  const street=stage.streetAccess,central=stage.centralStreet
  const bank=central?.bank??(local&&flags.has('qa')&&flags.has('central-bank')?createMappedCentralBank(quality,true):undefined)
  if(bank&&!central)layer.add(bank.group)
  const {mappedWalks,openings}=stationRooms(data.stations,street?.portals,bank,stage.sourceEast?.room)
  const branch=stage.eastScenery
  if(branch){
    for(const [id,walk] of branch.walks)mappedWalks.set(id,walk)
    layer.add(branch.group)
  }
  const westRooms=stage.westRooms
  for(const west of westRooms){
    mappedWalks.set(west.station,west.walk)
    openings.set(west.station,'openings' in west?west.openings:[])
    layer.add(west.group)
  }
  const atlas=eastAccess(data),sornA=mountedSourceSornainenA(street?.portals,stage.scene,data)
  const publicAalto=!!westRoomFit(street?.portals,stage.scene,data,AALTO)
  const stream=!!network&&!stage.localCorridor?.manualSeal&&quality==='light'&&matchMedia('(pointer:coarse)').matches
  const stations=createStations(atlas?data.stations.filter(s=>!eastStation(s.id)&&!branch?.walks.has(s.id)):data.stations,
    quality,!!data.helmakuja,data.stations,openings,publicAalto||nativeAaltoARoom,stage.city.tapiolaRoom,publicAalto||nativeAaltoBRoom,sornA?.apron,stream)
  const sornIsland=sornA&&data.stations.find(s=>s.id===sornainenAStation)
  const harbourIsland=data.stations.find(s=>s.id===ruoholahtiStreetStation)
  const harbourHost=new T.Group()
  harbourHost.name='Ruoholahti original platform and live Metro actors in the city Stage'
  // This ownership grant has no detached copy to render or walk against.
  sourceEastWalk=sourceEastWalk||!!stage.sourceEast?.live()
  const east=hertsiWalk||sourceEastWalk||network?undefined:atlas?.scene(quality)
  if(east)layer.add(east.group)
  const easternCity=hertsiWalk||sourceEastWalk||network?stage.city.east:east
  if(branch)stations.obstacles.push(...branch.obstacles)
  if(easternCity)stations.obstacles.push(...easternCity.obstacles)
  if(stage.city.kalasatama)stations.obstacles.push(...stage.city.kalasatama.obstacles)
  if(stage.city.kulosaari)stations.obstacles.push(...stage.city.kulosaari.obstacles)
  const tunnels=createBores(data.directions,data.stations,quality,data.tapiolaPocket,stage.localCorridor?.manualSeal?'all':stream?'nearby':'visible')
  const crowd=createCrowd(data.stations,[
    ...stations.obstacles,...(easternCity?.crowdObstacles??[]),...(stage.city.kalasatama?.crowdObstacles??[]),
  ],quality,seed,service.throughService?places:[],stations.deferred)
  const journey=new MetroJourney(service,stations.obstacles,atlas&&{
    pack:atlas.pack,supports:(id,deck)=>atlas.routes.some(r=>r.id===id&&r.deck===deck),
    platform:(id,dir,foot,to)=>id==='1000111'&&(liveSill||manualStage?.platform)?
      !!stage.city.east?.platform(id,dir,foot,to):hertsiWalk&&id===hertsiWalk.route.station?
      dir===hertsiWalk.route.deck&&hertsiWalk.platform(foot,to):!!(sourceEastWalk&&stage.sourceEast?.live()?stage.city.east:east)?.platform(id,dir,foot,to),
  },mappedWalks,id=>stations.deferred.get(id)?.ensure())
  const exchange=createExchange(service,quality,seed)
  let mix=context?audioMix(context,caption):undefined
  const displays=createDisplays(journey.service,quality,[
    ...street?.portals.components??[],...(east??stage.city.east)?.displayRooms??[],
  ])
  if(!network)scene.add(fill,key)
  else if(openings.size)stage.display.localClippingEnabled=true
  layer.add(stations.group,tunnels.group,crowd.group,displays.group,exchange.group)
  const surfaceMetroActors=new T.Group()
  surfaceMetroActors.name='Metro actors in the shared city depth pass'
  let walking:MetroJourney['access']|MetroJourney['eastWalk']
  const fleet=metroFleet(journey,layer,quality,seed)
  const {cars,updateCars}=fleet
  const floors=network&&settings.quality>0?platformReflections(camera,data.stations,stations):undefined
  function reflectedActors(){
    const actors:T.Object3D[]=[displays.group,exchange.group]
    if(settings.quality>1)actors.push(crowd.group)
    for(const car of cars.values())if(car.near)actors.push(car.model.group)
    return actors
  }
  const stageMetro=new T.Group()
  stageMetro.name='Aalto platform and live Metro actors in the city Stage'
  const stageRider=new T.Group()
  stageRider.name='Scheduled Metro passenger trip in the original city Stage'
  const stageTapiola=new T.Group()
  stageTapiola.name='Tapiola original Stage train and platform traffic'
  const stageG=new T.Group()
  stageG.name='Keilaniemi G platform and live Metro actors in the city Stage'
  const stageAaltoB=new T.Group()
  stageAaltoB.name='Aalto Tietotie B platform and live Metro actors in the city Stage'
  const stageF=new T.Group()
  stageF.name='Keilaniemi F platform and live Metro actors in the city Stage'
  const stageLautta=new T.Group()
  stageLautta.name='Native underground platform and live Metro actors in the city Stage'
  const stageHaka=new T.Group()
  stageHaka.name='Hakaniemi native city depth: original platform and live Metro actors'
  const hakaRoom=stations.group.children.find(r=>r.userData.stationId===hakaniemiNativeStation)
  const stageUniversity=new T.Group()
  stageUniversity.name='University native city depth: original split island and live Metro actors'
  const universityRoom=stations.group.children.find(r=>r.userData.stationId===universityStation)
  const stageKamppi=new T.Group()
  stageKamppi.name='Kamppi D native city depth: original platform and live Metro actors'
  const kamppiRoom=stations.group.children.find(r=>r.userData.stationId===kamppiStation)
  const stageCentral=new T.Group()
  stageCentral.name='Central railway native city depth: original platform and live Metro actors'
  const stageCompass=new T.Group()
  stageCompass.name='Central Compass native city depth: original platform and live Metro actors'
  const centralRoom=stations.group.children.find(r=>r.userData.stationId===centralBankStation)
  let previousSpeed=0
  let doorEyeTransfer:ReturnType<typeof startNativeDoorEye>
  let lastNativePassengerInCar=false
  const screenSize=new T.Vector2()
  const landingPlane=new T.Plane()
  const landingClip=[landingPlane]
  function look(dx:number,dy:number){
    if(liveSill){liveSill.look(dx,dy);return}
    if(liveCabEgress){liveCabEgress.look(dx,dy);return}
    eyes.look(dx,dy)
  }
  const eyes=metroCamera(journey,camera,settings,stage.camera)
  function reset(){
    eyes.reset()
    previousSpeed=journey.train?.speed??0
    mix?.sound.reset()
  }
  function withEastRail<A>(indoor:boolean,draw:()=>A){
    const borrowed:{mesh:T.Group;street:T.Object3D}[]=[]
    if(indoor)for(const obj of [stage.city.eastTrack,stage.city.eastLining]){
      const mesh=obj?.group,street=mesh?.parent
      if(mesh&&street){borrowed.push({mesh,street});scene.add(mesh)}
    }
    try{return draw()}
    finally{for(const {mesh,street} of borrowed)street.add(mesh)}
  }
  let manualStage:ReturnType<typeof ordinaryManualStage>
  let liveCabEgress:ReturnType<typeof createLiveCabEgress>
  let liveSill:ReturnType<NonNullable<ReturnType<typeof bindManualFinalSill>>['startFromAisle']>
  let seatRequested=false,partitionRequested=false,passengerRequested=false
  let egressInput:CabStudyInput={}
  function advance(dt:number,input:JourneyInput){
    if(seatRequested||liveCabEgress||liveSill){
      egressInput={forward:input.forward,right:input.right,turn:input.turn}
      journey.advance(dt,{brake:1})
    }else{
      const rider=journey.rider
      journey.advance(dt,input,journey.mode==='ride'?journey.rate:1)
      if(rider&&!journey.rider&&journey.mode==='drive'){
        eyes.seated(rider)
      }
    }
  }
  function interactCabEgress(){
    if(!manualStage?.active||manualStage.closed||liveSill)return false
    if(liveCabEgress){
      if(liveCabEgress.aisle){passengerRequested=true;return true}
      if(liveCabEgress.standing)partitionRequested=true
      return true
    }
    if(!journey.stoppedCabEgressReady())return false
    seatRequested=true
    return true
  }

  function prepareOrdinaryManual(start:MetroStart){
    const signed=stage.localCorridor,seal=signed?.manualSeal
    if(!signed||!seal||signed.metro!==data||seal.revision!==cityRevision||seal.appSource!==cityProducer)return
    const approaches=stage.metroApproaches
    // This composed source has actual compiled bore and CityView eastern
    // rail identity. The four open-owner bands need separate mixed-portal
    // receipts; neither neighbouring endpoint nor an old slice grants them.
    // Admission still fails closed on unqualified rail classes, and these
    // receivers only name physically owned original terminal rooms.
    const arrivals=nativeManualTerminalReceivers(data,service,stage)
    const q=qualifyOrdinaryManual({seal,data,service,approaches,scene:stage.scene,outer:scene,arrivals,
      railClasses:new Set(['bore','city-eastern-track']),
      owners:(span,inventory)=>{
        const inventoryOwner=resolveManualCommonRail({inventory,dir:span.dir,s:(span.a+span.b)/2,
          stage:stage.scene,outerWorld:scene,cityLandmarks:stage.city.layers.landmarks,
          compiled:span.rail==='bore'?tunnels:stage.city.eastTrack??stage.scene})
        if(!inventoryOwner||inventoryOwner.span.key!==span.key)return
        const room=span.platform&&data.stations.find(s=>s.id===span.platform)
        const keep=room&&room.id===tapiolaId?exactNativeTapiolaRoom(stage.city.tapiolaRoom,room):
          room&&room.id==='1000111'&&arrivals.get(0)?.live?.current()?arrivals.get(0)?.owner:undefined
        const borrow=room&&room.id!==tapiolaId?exactCompiledIsland(stations,room):undefined
        if(room&&!keep&&!borrow)return
        const platform=keep??borrow
        return {platform,parts:[...inventoryOwner.parts,...(platform?[platform]:[])],
          borrow:[...(inventoryOwner.kind==='borrow-western-bore'?inventoryOwner.parts:[]),...(borrow?[borrow]:[])]}
      }},seal)
    if(q.grant){
      manualStage=ordinaryManualStage(q.grant,journey,start,stage)
      if(manualStage)eyes.choose('cab')
    }
    return q
  }
  function render(display:T.WebGLRenderer,dt:number,paused:boolean,keepStreetSession=false,routeOwnsStage=false,nativeAaltoA=false,fromKamppiD=false,nativeLauttaB=false,centralStreetDoor?:StreetPortal,nativeKeilaSide?:'F'|'G',nativePassengerTrip=false,nativeTapiolaH=false,nativeAaltoB=false){
    const j=journey
    if(sourceEastWalk&&!stage.sourceEast?.live())return
    const access=j.access
    if(hertsiWalk&&(!routeOwnsStage||!hertsiWalk.active()||!j.walking||j.station.id!==hertsiWalk.route.station))return
    const p=j.person,position:Point=[p.x,p.y,p.z],doors=street?.portals.componentsAt(j.station.id)??[]
    if(nativeTapiolaH&&(!keepStreetSession||!stage.city.tapiolaRoom||
      stage.city.tapiolaRoom.group.parent!==stage.city.layers.landmarks||!j.walking||j.station.id!==tapiolaId))return
    const universitySelected=keepStreetSession&&j.walking&&j.station.id===universityStation&&stage.universityDepthOwner
    const nativeUniversity=!!universitySelected&&!!universityRoom&&universityNativeFrame(universitySelected,stage.scene,doors)
    if(universitySelected&&!nativeUniversity)return // Never fall back into another renderer after a real doorway.
    const nativeHaka=!!hakaRoom&&hakaniemiNativeFrame(stage.hakaniemiNativeDepth,keepStreetSession,j.walking,j.station.id,stage.scene,doors)
    const nativeKamppi=!!kamppiRoom&&keepStreetSession&&kamppiEastNativeFrame(stage.kamppiEastNativeDepth,
      fromKamppiD,j.walking,j.station.id,stage.scene,doors)
    if(keepStreetSession&&j.walking&&stage.restrictedNativeMetro&&(
      j.station.id==='1000105'&&stage.hakaniemiNativeDepth&&!nativeHaka||fromKamppiD&&!nativeKamppi))return
    const centralSelected=centralStreetDoor&&j.walking&&j.station.id===centralBankStation?centralStreetDoor:undefined
    const nativeCentral=!!centralSelected&&!!centralRoom&&!!central&&keepStreetSession&&
      central.bank.group.parent===stage.scene&&(centralOwnedNativeOrigin(stage.scene,central.doors,centralSelected)||
        sourceCentralOrigin(central.portals,stage.scene,data,centralSelected.entrance,true)===centralSelected||
        stage.localCorridor?.central(centralSelected.entrance,true)===centralSelected)
    if(centralSelected&&!nativeCentral)return // Never fall back into a detached Central scene.
    const wantsSorn=j.walking&&j.station.id===sornainenAStation&&routeOwnsStage
    if(wantsSorn)stations.deferred.get(j.station.id)?.ensure()
    const sornRoom=wantsSorn&&sornIsland&&exactCompiledIsland(stations,sornIsland)
    const nativeSorn=wantsSorn&&keepStreetSession&&!!sornRoom&&!!sornA&&mountedSourceSornainenA(street?.portals,stage.scene,data)===sornA
    if(wantsSorn&&!nativeSorn)return
    const wantsHarbour=keepStreetSession&&stage.restrictedNativeMetro&&j.walking&&j.station.id===ruoholahtiStreetStation
    if(wantsHarbour)stations.deferred.get(j.station.id)?.ensure()
    const harbourRoom=wantsHarbour&&harbourIsland&&exactCompiledIsland(stations,harbourIsland)
    const nativeHarbour=wantsHarbour&&!!harbourRoom&&nativeRuoholahtiFrame(street?.portals,stage.scene,data,true,j.station.id)
    if(wantsHarbour&&!nativeHarbour)return
    const nearStreet=j.walking&&doors.some(d=>d.contains(position)&&(d.streetSight?.(position)??true))
    const aboveStreet=j.walking&&(routeOwnsStage||doors.some(d=>d.aboveGround))
    // An elevated station can still overlook the street from all levels.
    // Keep the original traffic and camera for that whole walk, rather
    // than replacing them at an arbitrary height above the doorway.
    const sharedStreet=keepStreetSession&&aboveStreet&&stage.game.walking&&!!stage.game.walker&&j.clock>=stage.game.clock
    if(routeOwnsStage&&!sharedStreet)return // Owned A never falls back to another scene.
    // Every Stage walk, including an elevated landing after a ride, receives
    // the exact same physical eye handoff. A short street draw can return
    // early only when no native door transfer is starting or in progress.
    let animateDoorEye=false
    const sharedFrame=()=>{
      street?.portals.updateInteriors(p,j.clock)
      return stage.frameSharedWalk(paused?0:dt,j.clock,p,j.walkVelocity,animateDoorEye?camera:undefined)
    }
    if(!lastNativePassengerInCar&&!doorEyeTransfer&&!nativeUniversity&&!nativeCentral&&!nativeHaka&&!nativeKamppi&&!nativeLauttaB&&nearStreet&&!aboveStreet&&keepStreetSession&&sharedFrame()){
      camera.copy(stage.camera,false)
      return
    }
    const connector=access??j.eastWalk
    if(connector!==walking){
      walking=connector
      if(connector)silence()
    }
    const platform=!access||access.s>=access.route.length-9
    if((nativeAaltoA||nativeAaltoB||nativeKeilaSide)&&!platform){
      // The permanent shaft and halls already belong to Stage. Never fall
      // back to an isolated passage draw after a physical A threshold.
      if(sharedFrame())camera.copy(stage.camera,false)
      return
    }
    const {own,nearest}=platform?updateCars():{own:undefined,nearest:undefined}
    const aspect=display.getSize(screenSize).x/screenSize.y
    const view=eyes.frame(aspect,own,dt,paused,{retreat:!manualStage&&!network,manualPlatform:manualStage?.platform,
      retainLens:sharedStreet,sill:!!liveSill})
    const inCar=!!(!network&&nativePassengerTrip&&j.nativeRideDoor&&own&&!j.walking)
    if(inCar!==lastNativePassengerInCar){
      // Both poses are in the one original world. The standing camera is
      // on the same real carriage slot; preserve the player's head angle.
      doorEyeTransfer=startNativeDoorEye(stage.camera,camera)
      lastNativePassengerInCar=inCar
      if(!inCar)eyes.leaveDoor()
    }
    if(doorEyeTransfer){
      animateDoorEye=true
      if(doorEyeTransfer.step(camera,paused?0:dt))doorEyeTransfer=undefined
    }
    const eye=camera.position
    branch?.updateTracks(eye)
    branch?.update(paused?0:dt)
    for(const west of westRooms)west.update(eye,j.clock)
    const near=[...cars.values()].filter(car=>car.near)
    for(const car of near)car.riders?.update(car.model,j.clock,car.frame.doors,car===own&&view==='saloon')
    exchange.update(j.clock,eye,near)
    if(access&&!platform&&!access.route.lift){
      const street=access.s<8
      if(street){
        if(keepStreetSession&&access.entrance===KEILA_A&&localKeilaAApproach(location)&&sharedFrame()){
          camera.copy(stage.camera,false)
          return
        }
        // Return views begin beyond the façade at the end of the hall.
        const near=camera.near
        camera.near=Math.max(near,access.s+.08)
        camera.updateProjectionMatrix()
        try{stage.surface(camera,j.clock,paused?0:dt,true)}
        finally{camera.near=near;camera.updateProjectionMatrix()}
      }
      return
    }
    let light=own?fleet.desk(own,view,dt,previousSpeed):1
    // Warm the same city tiles used by trams while the train is still
    // in the bore. Use the actual eye when it passes the portal.
    const {surface,underpass,corridorSections}=j.route.direction
    let daylight=-Infinity
    let cover=0
    let eastCoveredRail=false
    if(surface){
      const portal=surface[j.direction]
      const sign=j.direction===0?1:-1
      const along=sign*((j.train?.s??j.route.stops[j.index()].s)-portal)
      if(Math.abs(along)<120){
        const p=j.route.pose(portal)
        daylight=sign*((eye.x-p.x)*p.tx+(eye.z-p.z)*p.tz)
      }else daylight=along
      if(underpass&&j.train){
        const middle=(underpass[0]+underpass[1])/2
        if(Math.abs(j.train.s-middle)<120){
          const p=j.route.pose(middle)
          const eyeS=middle+(eye.x-p.x)*p.tx+(eye.z-p.z)*p.tz
          cover=clamp((Math.min(eyeS-underpass[0],underpass[1]-eyeS)+5)/12,0,1)
        }
      }
    }
    if(corridorSections){
      const s=j.train?.s??j.route.stops[j.index()].s
      const pose=j.route.pose(s),along=s+clamp((eye.x-pose.x)*pose.tx+(eye.z-pose.z)*pose.tz,-90,90)
      const span=corridorSections.find(p=>p.fromS<=along&&along<=p.toS)
      if(span){
        // Covered profiles keep the stage's geometry and depth, but not a
        // manufactured skyline under the surveyed/declared roof. Open
        // tracks and bridge approaches use the existing surface lighting.
        if(span.kind==='covered'){daylight=-165;cover=1;eastCoveredRail=true}
        else {daylight=170;cover=0}
      }
      const gate=j.eastWalk?.route.street
      if(gate&&Math.abs(j.person.y-gate[1])<.24&&Math.hypot(j.person.x-gate[0],j.person.z-gate[2])<4.2){
        daylight=100;cover=0
      }
    }
    if(j.mappedWalk&&j.walking){
      const outside=nearStreet||aboveStreet||westRooms.some(west=>j.station.id===west.station&&west.streetSight(position))
      daylight=outside?30:-165;cover=outside?0:1;eastCoveredRail=false
    }
    if(access?.route.lift&&access.s<1.6)daylight=0
    const outside=daylight>=-150&&(!access?.route.lift||access.s<1.6)
    const aperture=eastCoveredRail&&!outside&&!connector?stage.city.eastTrack?.westSightline(camera):undefined
    const drawExterior=outside||!!aperture
    if(!network&&!manualStage&&!sharedStreet&&!nativeAaltoA&&!nativeAaltoB&&!nativeHaka&&!nativeKamppi&&!nativeLauttaB&&!nativeCentral&&!nativeKeilaSide&&!nativeUniversity&&!nativePassengerTrip&&!nativeTapiolaH)display.info.reset()
    if(network||manualStage||sharedStreet||nativeAaltoA||nativeAaltoB||nativeHaka||nativeKamppi||nativeLauttaB||nativeCentral||nativeKeilaSide||nativeUniversity||nativePassengerTrip||nativeTapiolaH){
      const sun=clamp((daylight+26)/32,0,1)
      light=light*(1-sun)+sun*((1-stage.ctx.night*.72)*(1-cover)+.16*cover)
    }else if(daylight>=-350){
      const front=access?.route.lift?stage.city.tapiola:undefined
      front?.showFront(false)
      let night:number
      const exterior=stage.city.east?.group
      const old=exterior?.visible
      if(exterior)exterior.visible=false
      const clip=display.clippingPlanes
      if(aperture)display.clippingPlanes=aperture
      try{night=withEastRail(!!aperture,()=>stage.surface(camera,j.clock,paused?0:dt,drawExterior))}
      finally{
        display.clippingPlanes=clip
        front?.showFront(true)
        if(exterior)exterior.visible=!!old
      }
      const sun=clamp((daylight+26)/32,0,1)
      light=light*(1-sun)+sun*((1-night*.72)*(1-cover)+.16*cover)
    }
    for(const car of near)car.model.saloonLight(
      car===own&&quality==='high'&&view==='saloon'?1-light:0)
    fill.intensity=.68+light*1.07
    key.intensity=.42+light*1.66
    if(bank&&!central)bank.group.visible=j.station.id===centralBankStation
    if(!network){
      if(bank&&j.station.id===centralBankStation)bank.update(j.clock)
      for(const door of doors)door.update(j.clock)
    }
    east?.visible(eye)
    east?.animate(j.clock)
    stations.tapiola?.update(j.clock)
    stations.tapiola?.moveLift?.(access?.liftPose())
    const audible=!paused&&!settings.muted&&!!settings.volume
    updateStationTraffic(eye,!!own&&view!=='exterior',audible)
    if(mix){
      const car=own??nearest
      if(car&&!paused){
        const {direction,frame:f}=car
        const r=j.routeFor(direction,f.run)
        const path=f.path??r
        const a=path.pose(f.s-5),b=path.pose(f.s+5),p=path.pose(f.s)
        const dx=p.x-eye.x,dz=p.z-eye.z
        const u=clamp(dx*p.tx+dz*p.tz,-44,44)
        const dist=Math.hypot(dx-u*p.tx,dz-u*p.tz)
        const pan=clamp(((dx-u*p.tx)*Math.cos(camera.rotation.y)-(dz-u*p.tz)*Math.sin(camera.rotation.y))/Math.max(dist,1),-1,1)
        mix.sound.update({clock:j.clock,dt,view,speed:f.speed,doors:f.doors,muted:!audible||!!connector,
          acceleration:dt>0?clamp((f.speed-previousSpeed)/dt,-1.6,1.6):0,curvature:Math.hypot(a.tx-b.tx,a.tz-b.tz)/10,
          station:light,distance:own?0:Math.max(0,dist-1.6),pan:own?0:pan,manualDoors:j.mode==='drive',
          calls:!!own&&settings.calls&&settings.speech>0,next:own&&f.stop===undefined?r.stops[f.next]?.code:undefined})
      }else mix.sound.silence()
    }
    previousSpeed=(own??nearest)?.frame.speed??0
    if(network){
      floors?.update(display,settings.reflections?settings.quality:0,reflectedActors)
      const step=paused?0:dt
      const surfaceMode=own&&j.train&&!j.walking&&!j.train.path&&!connector&&!drawExterior&&(view==='cab'||view==='saloon')
        ?metroRideSurface(j.route.direction,j.route.pose,j.train.s,eye):'full'
      const presented=j.walking?stage.frameSharedWalk(step,j.clock,j.person,j.walkVelocity,camera)
        :stage.frameSharedMetroRide(step,j.clock,camera,surfaceMode)
      if(!presented)throw Error('Metro and street clocks diverged')
      return
    }
    if(manualStage){
      const actors=[crowd.group,displays.group,exchange.group,...[...cars.values()].flatMap(
        car=>[car.model.group,...car.riders?[car.riders.group]:[]])]
      if(manualStage.platform){
        manualStage.framePlatform(display,paused?0:dt,camera,actors)
        return
      }
      manualStage.frame(display,paused?0:dt,camera,actors,seatRequested||liveCabEgress||liveSill?(lease,eye)=>{
        if(!own||!own.near||!manualStage)return false
        if(liveSill){
          if(paused||dt===0)return true
          const exact=manualStage.terminalFrame(lease,eye)
          if(!exact||!liveSill.step(dt,egressInput,exact.launch.direction===0?'right':'left'))return false
          if(liveSill.promoted){liveSill=undefined;liveCabEgress=undefined;camera.copy(eye,false)}
          return true
        }
        if(!liveCabEgress){
          seatRequested=false
          liveCabEgress=createLiveCabEgress(stage.scene,eye,stage.game,j,lease,own.model)
          return true
        }
        if(liveCabEgress.model!==own.model)return false
        const interact=partitionRequested&&!paused
        if(interact)partitionRequested=false
        if(!liveCabEgress.frame(paused?0:dt,{...egressInput,partition:interact}))return false
        if(passengerRequested&&!paused){
          passengerRequested=false
          const exact=manualStage.terminalFrame(lease,eye),car=own.model.leadCab?.car
          if(!exact||!car||!liveCabEgress.aisle)return true
          const stock=own.model.group,stockClear=m300SillBodySweep(car)
          const bound=bindManualFinalSill({seal:exact.seal,data,scene:stage.scene,outer:scene,camera:eye,
            session:stage.game,room:exact.receiver.room,stock,car,
            floor:exact.receiver.floor,bodyClear:exact.receiver.bodyClear,stockClear,
            ownsFrame:()=>!!manualStage?.terminalFrame(lease,eye),
            promote:(owner,walker,velocity)=>manualStage?.promotePlatform(owner,eye,
              ()=>j.adoptManualTerminalPlatform(stage.game,owner,walker,velocity))===true},j,exact.launch)
          const ready=bound?.startFromAisle(liveCabEgress.aisleReceipt(),lease)
          if(ready&&j.toggleDoors())liveSill=ready
        }
        return true
      }:undefined)
      return // Active Manual & terminal walk always use the original Stage.
    }
    if(nativeTapiolaH){
      const objects=[tunnels.group,crowd.group,displays.group,exchange.group,...[...cars.values()]
        .flatMap(car=>[car.model.group,...car.riders?[car.riders.group]:[]])]
      if(drawMetroInNativeStage(display,stage.scene,stageTapiola,objects,sharedFrame))camera.copy(stage.camera,false)
      return
    }
    if(nativePassengerTrip){
      // Both roles render with the original Stage camera and depth. Direct
      // station entry/exit is still owned by its individual physical door.
      const objects=[stations.group,tunnels.group,crowd.group,displays.group,exchange.group,...[...cars.values()]
        .flatMap(car=>[car.model.group,...car.riders?[car.riders.group]:[]])]
      const shared=()=>j.walking?sharedFrame():stage.frameSharedMetroRide(paused?0:dt,j.clock,camera)
      if(drawMetroInNativeStage(display,stage.scene,stageRider,objects,shared))camera.copy(stage.camera,false)
      return
    }
    if(nativeAaltoA||nativeAaltoB||nativeLauttaB||nativeKeilaSide){
      // The City renders both services together, with its original actors
      // and depth. Borrow existing rail/platform art and live occupants
      // for this one native frame, not a separate underground scene.
      const objects=[stations.group,tunnels.group,crowd.group,displays.group,exchange.group,...[...cars.values()]
        .flatMap(car=>[car.model.group,...car.riders?[car.riders.group]:[]])]
      const host=nativeLauttaB?stageLautta:stageMetro
      if(nativeKeilaSide||nativeAaltoB){
        if(drawMetroInNativeStage(display,stage.scene,nativeAaltoB?stageAaltoB:nativeKeilaSide==='F'?stageF:stageG,objects,sharedFrame))camera.copy(stage.camera,false)
        return
      }
      host.add(...objects)
      stage.scene.add(host)
      try{if(sharedFrame())camera.copy(stage.camera,false)}
      finally{host.removeFromParent();scene.add(...objects)}
      return
    }
    if(nativeHaka||nativeKamppi||nativeCentral||nativeUniversity||nativeSorn||nativeHarbour){
      const [room,host]=nativeHarbour?[harbourRoom!,harbourHost]:nativeSorn?[sornRoom!,stageMetro]:nativeUniversity?[universityRoom!,stageUniversity]:nativeHaka?[hakaRoom!,stageHaka]:nativeCentral?[centralRoom!,centralSelected?.label==='A'?stageCompass:stageCentral]:[kamppiRoom!,stageKamppi]
      const objects=[room,tunnels.group,crowd.group,displays.group,exchange.group,...[...cars.values()]
        .flatMap(car=>[car.model.group,...car.riders?[car.riders.group]:[]])]
      if(drawMetroInNativeStage(display,stage.scene,host,objects,sharedFrame))camera.copy(stage.camera,false)
      return // No fallback Metro scene inside these audited stations.
    }
    if(sharedStreet){
      // Insert only moving Metro actors in the Stage's native frame. In
      // High quality, optics composites its own depth target; subsequently
      // drawing a second scene to the screen would put trains through walls.
      // Keep the native REDI structure, lights, pavement and all road actors.
      const occupants=[crowd.group,displays.group,exchange.group,...[...cars.values()].flatMap(car=>
        [car.model.group,...car.riders?[car.riders.group]:[]])]
      surfaceMetroActors.add(...occupants)
      stage.scene.add(surfaceMetroActors)
      try{
        if(sharedFrame()){
          camera.copy(stage.camera,false)
          return
        }
      }finally{
        surfaceMetroActors.removeFromParent()
        scene.add(...occupants)
      }
      if(routeOwnsStage)return // Never turn this physical route into a fallback second scene.
      stage.surface(camera,j.clock,paused?0:dt,drawExterior)
    }
    if(routeOwnsStage)return
    // Keep street depth and draw the metro with its own station lighting.
    // Both passes share the eye, near/far planes and logarithmic depth.
    scene.background=drawExterior?null:dark
    const clear=display.autoClear,exposure=display.toneMappingExposure
    // Keep an earlier surface time or weather from tinting the next ride.
    display.toneMappingExposure=1
    display.autoClear=!drawExterior
    // The decorative stair bank occupies part of the walkable passage.
    // Draw only the platform side of the doorway behind the passage layer.
    const clip=display.clippingPlanes
    if(access&&!access.route.lift){
      const end=access.route.sample(access.route.length)
      const normal=landingPlane.normal.set(Math.sin(end.bearing),0,-Math.cos(end.bearing))
      landingPlane.constant=-(normal.x*end.x+normal.z*end.z)+.01
      display.clippingPlanes=landingClip
    }
    // The undrawn exterior still streams city and rail geometry above.
    // Share its exact proven rail and terminal lining ONLY while in the
    // covered eastern pass. Do not expose the surface, redraw a second
    // train, or replace its opacity witness with fog/dark background.
    const localClip=display.localClippingEnabled
    if(openings.size)display.localClippingEnabled=true
    const borrowed=!drawExterior?[...(central&&j.station.id===centralBankStation?[central.bank.group]:[]),
      ...doors.map(d=>d.group)]:[]
    for(const group of borrowed)scene.add(group)
    const hRoom=j.station.id===tapiolaId?stage.city.tapiolaRoom?.group:undefined
    const hParent=hRoom?.parent,hVisible=hRoom?.visible
    if(hRoom){hRoom.visible=true;scene.add(hRoom)}
    try{withEastRail(eastCoveredRail&&!outside,()=>display.render(scene,camera))}
    finally{
      if(hRoom){if(hParent)hParent.add(hRoom);else hRoom.removeFromParent();hRoom.visible=!!hVisible}
      for(const group of borrowed)stage.scene.add(group)
      display.clippingPlanes=clip
      display.localClippingEnabled=localClip
      display.toneMappingExposure=exposure
      display.autoClear=clear
    }
  }
  function updateStationTraffic(eye:T.Vector3,inside:boolean,audible=false){
    const j=journey
    street?.portals.updateInteriors(eye,j.clock)
    for(const west of westRooms)if('residency' in west)west.residency?.(eye,j.clock)
    tunnels.update(eye);stations.update(eye)
    displays.update(eye,j.clock,j.changes)
    const stops=[...cars.values()].flatMap(({frame,direction})=>{
      if(outOfService(frame))return []
      const r=j.routeFor(direction,frame.run)
      const i=frame.stop??frame.next,call=callAt(frame.run,i)
      if(!call)return []
      return [{station:r.stations[i].id,direction,doors:frame.doors,seconds:j.seconds(frame,i)}]
    })
    mix?.level(settings)
    crowd.update({clock:j.clock,eye,inside,stops,season:settings.season,weather:settings.weather,
      audio:audible&&settings.effects&&settings.voices?mix:undefined})
  }
  function silence(){
    crowd.silence()
    mix?.sound.silence()
    caption(null)
  }
  function dispose(){
    manualStage?.close();manualStage=undefined
    liveCabEgress=undefined;liveSill=undefined;seatRequested=partitionRequested=passengerRequested=false
    silence()
    if(!central)bank?.dispose()
    if(branch)stage.scene.add(branch.group)
    for(const west of westRooms){stage.scene.add(west.group);west.group.visible=true}
    east?.dispose();stations.dispose();tunnels.dispose();crowd.dispose();displays.dispose();exchange.dispose();mix?.dispose()
    floors?.dispose();fleet.dispose();layer.clear()
    if(network)network.surface=undefined
  }
  function attachAudio(ctx:AudioContext){mix??=audioMix(ctx,caption)}
  if(network)network.surface=(clock,eye,concourseAudio)=>{
    if(concourseAudio)attachAudio(concourseAudio)
    floors?.update(stage.display,0,reflectedActors)
    journey.clock=clock
    updateCars(eye)
    const near=[...cars.values()].filter(car=>car.near)
    for(const car of near)car.riders?.update(car.model,clock,car.frame.doors,false)
    exchange.update(clock,eye,near)
    updateStationTraffic(eye,false,!!concourseAudio)
  }
  return {journey,scene,camera,bank,render,look,reset,choose:eyes.choose,silence,dispose,east,prepareOrdinaryManual,advance,interactCabEgress,
    shared:!!network,
    attachAudio,
    stepOff:eyes.stepOff,reverse:eyes.reverse,
    get ordinaryManual(){return manualStage},
    get inputMode(){return liveCabEgress||liveSill||seatRequested||journey.changingEnds||journey.rider&&journey.mode==='ride'?'walk' as const:journey.mode},
    get cabEgress(){return liveSill?'sill':liveCabEgress?.aisle?'aisle':liveCabEgress?.standing?'standing':liveCabEgress?'supported':seatRequested?'requested':undefined},
    get view(){return eyes.view},zoom:eyes.zoom
  }
}
export type Underground=ReturnType<typeof underground>
