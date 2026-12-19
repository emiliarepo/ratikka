import {westRoomFit} from './access/native-west.js'
import {AALTO} from './aalto/layout.js'
import {tapiolaH} from './tapiola/h-route.js'
import {nativeRuoholahtiFrame} from './access/native-ruoholahti-area.js'
import {ruoholahtiStreetStation} from './west/ruoholahti-street.js'
import {mountedSourceSornainenA,sornainenAStation} from './access/source-sorn-a.js'
import {bindManualFinalSill,m300SillBodySweep} from './access/manual-final-sill-study.js'
import {nativeManualTerminalReceivers} from './access/native-manual-terminal-receiver.js'
import {nativeWalkEyeHeight} from './m300/cab-layout.js'
import {createLiveCabEgress} from './access/live-cab-egress.js'
import type {CabStudyInput} from './m300/cab-egress-study.js'
import type {JourneyInput} from '../core/session.js'
import {ordinaryManualStage,qualifyOrdinaryManual} from './access/ordinary-manual-stage.js'
import {resolveManualCommonRail} from './access/manual-span-inventory.js'
import type {MetroStart} from './journey.js'
import {cityRevision,metroSource} from '../core/city-url.js'
import type {LocalHertsiWalkLeaf} from './access/local-hertsi-walk.js'
import {tapiolaId} from './tapiola/layout.js'
import {startNativeDoorEye} from './access/native-door-eye.js'
import {M300_DOORS} from './m300/index.js'
import {isKeilaGNativePassageMouth} from './keilaniemi/g-native-source.js'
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
import {centralBankContains,centralBankCut,centralLiftCuts,centralBankStation,createMappedCentralBank} from './central/mapped-bank.js'
import {eastAccess} from './east-access/contract.js'
import {eastStation} from './east-access/geometry.js'
import * as T from 'three'
import {clamp} from '../core/route.js'
import {stationWalk} from './access/street-portal.js'
import type {Point} from './stations/frame.js'
import {HeadBob} from '../view/bob.js'
import {createBores} from './bore/index.js'
import {createCrowd} from './crowd/index.js'
import {createDisplays} from './displays/index.js'
import {createStations,exactCompiledIsland} from './stations/index.js'
import {exactNativeTapiolaRoom} from './tapiola/index.js'
import {createM300,type M300Pose} from './m300/index.js'
import {M300_PANEL_WIDTH} from './m300/desk.js'
import {createExchange} from './exchange/index.js'
import {createCarriage} from './passengers/index.js'
import {createMetroSound,type MetroSoundFrame} from './sound/index.js'
import {MetroJourney,type DirectionId,type MappedStationWalk} from './journey.js'
import type {MetroService,MetroFrame} from './service.js'
import type {MetroData} from './data.js'
import type {Stage} from '../view/stage.js'

type View=MetroSoundFrame['view']
interface Car {
  model:ReturnType<typeof createM300>
  direction:DirectionId
  frame:MetroFrame
  near:boolean
  riders?:ReturnType<typeof createCarriage>
}

export interface MetroSettings {
  fov:number
  quality:number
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
  // Unpublished loopback QA corridor. Mainline gameplay continues to use
  // its legacy entrances until the shared hall and surface fit is verified.
  const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)
  const flags=new URLSearchParams(location.search)
  const street=stage.streetAccess,central=stage.centralStreet
  const bank=central?.bank??(local&&flags.has('qa')&&flags.has('central-bank')?createMappedCentralBank(quality,true):undefined)
  if(bank&&!central)layer.add(bank.group)
  const mappedWalks=new Map<string,MappedStationWalk>(),openings=new Map<string,T.Plane[][]>()
  if(bank)openings.set(centralBankStation,[centralBankCut(),...bank.through?centralLiftCuts():[]])
  for(const station of data.stations){
    const eastRoom=stage.sourceEast?.room(station.id)
    if(eastRoom){
      mappedWalks.set(station.id,eastRoom)
      continue
    }
    // G's capability proves only the original pavement sill. Putting its
    // bounded contact in MappedWalk would intercept the existing passage's
    // last step (and strand the player just off the original island).
    const doors=street?.portals.componentsAt(station.id).filter(d=>!isKeilaGNativePassageMouth(d)&&(d.entrance!==tapiolaH||!!d.contact.advanceCarrier))??[]
    const core=station.id===centralBankStation?bank:undefined
    const walk=stationWalk(doors,core&&{contact:core.contact,contains:centralBankContains})
    if(walk)mappedWalks.set(station.id,walk)
    for(const door of [...doors].reverse()){
      const extra=door.additionalStationRoomCuts?.()??[]
      if(door.stationRoomCut||extra.length){
        const cuts=openings.get(station.id)??[]
        if(door.stationRoomCut)cuts.push(door.stationRoomCut())
        openings.set(station.id,[...cuts,...extra])
      }
    }
  }
  const atlas=eastAccess(data),sornA=mountedSourceSornainenA(street?.portals,stage.scene,data)
  const publicAalto=!!westRoomFit(street?.portals,stage.scene,data,AALTO)
  const stations=createStations(atlas?data.stations.filter(s=>!eastStation(s.id)):data.stations,
    quality,!!data.helmakuja,data.stations,openings,publicAalto||nativeAaltoARoom,stage.city.tapiolaRoom,publicAalto||nativeAaltoBRoom,sornA?.apron)
  const sornIsland=sornA&&data.stations.find(s=>s.id===sornainenAStation)
  const sornRoom=sornIsland&&exactCompiledIsland(stations,sornIsland)
  const harbourIsland=data.stations.find(s=>s.id===ruoholahtiStreetStation)
  const harbourRoom=harbourIsland&&exactCompiledIsland(stations,harbourIsland)
  const harbourHost=new T.Group()
  harbourHost.name='Ruoholahti original platform and live Metro actors in the city Stage'
  // This ownership grant has no detached copy to render or walk against.
  sourceEastWalk=sourceEastWalk||!!stage.sourceEast?.live()
  const east=hertsiWalk||sourceEastWalk||network?undefined:atlas?.scene(quality)
  if(east)layer.add(east.group)
  const easternObstacles=(hertsiWalk||sourceEastWalk?stage.city.east:east)?.obstacles
  if(easternObstacles)stations.obstacles.push(...easternObstacles)
  if(stage.city.kalasatama)stations.obstacles.push(...stage.city.kalasatama.obstacles)
  if(stage.city.kulosaari)stations.obstacles.push(...stage.city.kulosaari.obstacles)
  const tunnels=createBores(data.directions,data.stations,quality,data.tapiolaPocket)
  const crowd=createCrowd(data.stations,stations.obstacles,quality,seed)
  const journey=new MetroJourney(service,stations.obstacles,atlas&&{
    pack:atlas.pack,supports:(id,deck)=>atlas.routes.some(r=>r.id===id&&r.deck===deck),
    platform:(id,dir,foot,to)=>id==='1000111'&&(liveSill||manualStage?.platform)?
      !!stage.city.east?.platform(id,dir,foot,to):hertsiWalk&&id===hertsiWalk.route.station?
      dir===hertsiWalk.route.deck&&hertsiWalk.platform(foot,to):!!(sourceEastWalk&&stage.sourceEast?.live()?stage.city.east:east)?.platform(id,dir,foot,to),
  },mappedWalks)
  const exchange=createExchange(service,quality,seed)
  let mix=context?audioMix(context,caption):undefined
  const displays=createDisplays(journey.service,quality)
  if(!network)scene.add(fill,key)
  else if(openings.size)stage.display.localClippingEnabled=true
  layer.add(stations.group,tunnels.group,crowd.group,displays.group,exchange.group)
  const surfaceMetroActors=new T.Group()
  surfaceMetroActors.name='Metro actors in the shared city depth pass'
  let walking:MetroJourney['access']|MetroJourney['eastWalk']
  const cars=new Map<string,Car>()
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
  let selected:View='saloon',yaw=0,pitch=0,zoom=1
  let previousSpeed=0
  let nativeRiderLook:{door:NonNullable<MetroJourney['nativeRideDoor']>;yaw:number;pitch:number}|undefined
  let doorEyeTransfer:ReturnType<typeof startNativeDoorEye>
  let lastNativePassengerInCar=false
  const enteringEye=new T.Euler(0,0,0,'YXZ')
  const bob=new HeadBob()
  let wasWalking=false,lastWalkX=0,lastWalkZ=0,walkFov=0
  const screenSize=new T.Vector2()
  const landingPlane=new T.Plane()
  const landingClip=[landingPlane]
  function look(dx:number,dy:number){
    if(liveSill){liveSill.look(dx,dy);return}
    if(liveCabEgress){liveCabEgress.look(dx,dy);return}
    const p=journey.person
    if(journey.rider&&(journey.crossing||selected==='saloon')){
      const r=journey.rider
      r.bearing+=dx;r.pitch=clamp(r.pitch-dy,-1.34,1.34)
    }else if(journey.walking){
      p.bearing+=dx;p.pitch=clamp(p.pitch-dy,-1.34,1.34)
    }else{
      yaw+=dx;pitch=clamp(pitch-dy,-1.24,1.24)
    }
  }
  function choose(view:View){
    selected=view
    yaw=0;pitch=0;zoom=1
  }
  function reset(){
    choose(journey.mode==='drive'?'cab':'saloon')
    previousSpeed=journey.train?.speed??0
    wasWalking=false;walkFov=0;bob.reset()
    mix?.sound.reset()
  }
  function cabin(p:M300Pose,startYaw:number,startPitch:number){
    camera.position.set(p.x,p.y,p.z)
    camera.rotation.set(startPitch+pitch,Math.atan2(-p.tx,-p.tz)+startYaw-yaw,0,'YXZ')
  }
  function cab(model:Car['model'],retreat:number){
    const p=model.cab()
    cabin({...p,x:p.x-retreat*p.tx,z:p.z-retreat*p.tz},0,-.12)
  }
  function compose(retreat:number,own:Car|undefined,dt:number,paused:boolean):View{
    const eye=camera.position
    if(journey.walking){
      const p=journey.person
      const step=paused?0:dt
      let vx=0,vz=0
      const cut=!wasWalking||!(step>0&&step<=.4)||Math.hypot(p.x-lastWalkX,p.z-lastWalkZ)>10*step+.05
      if(!cut){
        vx=(p.x-lastWalkX)/step
        vz=(p.z-lastWalkZ)/step
      }
      wasWalking=true;lastWalkX=p.x;lastWalkZ=p.z
      const gait=bob.sample(step,vx,vz,p.bearing,!!settings.reduced,cut)
      walkFov=gait.fov
      eye.set(p.x+gait.side*Math.cos(p.bearing),p.y+(manualStage?.platform?nativeWalkEyeHeight:1.66)+gait.y,p.z+gait.side*Math.sin(p.bearing))
      camera.rotation.set(p.pitch+gait.pitch,-p.bearing,gait.roll,'YXZ')
      return 'platform'
    }
    wasWalking=false;walkFov=0
    if(own&&journey.train){
      const rider=journey.rider
      if(rider&&(journey.crossing||selected==='saloon')){
        const p=own.model.aisleEye(rider.x,rider.z,journey.crossing?.eye??nativeWalkEyeHeight)
        camera.position.set(p.x,p.y,p.z)
        camera.rotation.set(rider.pitch,Math.atan2(-p.tx,-p.tz)-rider.bearing,0,'YXZ')
        return 'saloon'
      }
      if(selected==='cab')cab(own.model,retreat)
      else if(selected==='saloon'){
        const door=journey.nativeRideDoor,slot=door?M300_DOORS.indexOf(door.door):-1
        if(door&&slot>=0){
          const p=own.model.passengerDoorEye(slot)
          if(nativeRiderLook?.door!==door){
            enteringEye.setFromQuaternion(stage.camera.quaternion,'YXZ')
            nativeRiderLook={door,yaw:enteringEye.y-Math.atan2(-p.tx,-p.tz),pitch:enteringEye.x}
          }
          cabin(p,nativeRiderLook.yaw,nativeRiderLook.pitch)
        }else cabin(own.model.seat('left'),.47,-.09)
      }
      else{
        const route=journey.route,f=journey.train
        // At a platform, look along the train from a point on the island.
        // Fall back to the cab in narrow tunnel bores.
        const stop=route.stops.find(stop=>Math.abs(stop.s-f.s)<46)
        if(!stop){
          cab(own.model,retreat)
          return 'cab'
        }
        else{
          const p=route.pose(stop.s+43),side=stop.side==='left'?1:-1
          const offset=side===1?5.25:-4.68
          eye.set(p.x+offset*p.tz,p.y+2.81,p.z-offset*p.tx)
          camera.rotation.set(pitch-.07,Math.atan2(p.tx+side*.38*p.tz,p.tz-side*.38*p.tx)-yaw,0,'YXZ')
        }
      }
    }
    return selected
  }
  // Private through-track tails keep their real destination and onboard
  // passengers. Tapiola sidings remain non-revenue movements. Neither
  // path type exposes a player boarding or teleport target.
  function deadhead(frame:MetroFrame){
    return !!frame.path&&!('fitTail' in frame&&frame.fitTail===true)
  }
  function updateCars(surfaceEye?:T.Vector3){
    const visible=new Set<string>()
    const {service,train}=journey
    const viewpoint=surfaceEye??(train?(train.path??journey.route).pose(train.s):journey.person)
    let nearest:Car|undefined,own:Car|undefined,distance=Infinity
    for(const direction of [0,1] as const){
      const route=service.routes[direction]
      for(const row of journey.frames(direction)){
        const track=row.path??route
        const p=track.pose(row.s)
        const span=Math.hypot(viewpoint.x-p.x,viewpoint.z-p.z)
        const player=!!train&&journey.direction===direction&&row.run===train.run&&row.offset===train.offset
        if(!player&&span>310)continue
        const {trip}=row.run
        const nonRevenue=deadhead(row)
        const id=service.tapiola?.id(row.run)??row.run.id
        const prior=cars.get(id)
        const near=player||span<(prior?.near?96:86)
        if(prior&&prior.near!==near){
          prior.riders?.dispose()
          prior.model.dispose()
          cars.delete(id)
        }
        let car=cars.get(id)
        if(!car){
          const model=createM300({detail:near?'near':'far',line:trip.line,fi:nonRevenue?'Ei liikenteessä':trip.fi,sv:nonRevenue?'Ej i trafik':trip.sv})
          layer.add(model.group)
          const riders=near&&!nonRevenue?createCarriage(quality,seed+row.run.calls[0].depart+direction):undefined
          if(riders)layer.add(riders.group)
          car={model,direction,frame:row,near,riders}
          cars.set(id,car)
        }
        visible.add(id)
        if(car.frame.run!==row.run||deadhead(car.frame)!==nonRevenue){
          if(car.riders&&nonRevenue){car.riders.dispose();car.riders=undefined}
          if(!car.riders&&near&&!nonRevenue){
            car.riders=createCarriage(quality,seed+row.run.calls[0].depart+direction)
            layer.add(car.riders.group)
          }
          car.model.setDestination(trip.line,nonRevenue?'Ei liikenteessä':trip.fi,nonRevenue?'Ej i trafik':trip.sv)
          car.direction=direction
        }
        car.frame=row
        car.model.update(track,row.s,row.doors,route.stops[row.stop??row.next]?.side??'left')
        if(player){
          own=car
          car.model.leadCab?.partition.setAngle(journey.crossing?.angle??0)
        }
        if(span<distance){nearest=car;distance=span}
      }
    }
    for(const [id,car] of cars)if(!visible.has(id)){
      car.riders?.dispose()
      car.model.dispose()
      cars.delete(id)
    }
    return {own,nearest}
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
        yaw=rider.bearing;pitch=rider.pitch+.12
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
    if(!signed||!seal||signed.metro!==data||seal.revision!==cityRevision||seal.appSource!==metroSource)return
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
      if(manualStage)choose('cab')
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
    const nativeSorn=wantsSorn&&keepStreetSession&&!!sornRoom&&!!sornA&&mountedSourceSornainenA(street?.portals,stage.scene,data)===sornA
    if(wantsSorn&&!nativeSorn)return
    const wantsHarbour=keepStreetSession&&stage.restrictedNativeMetro&&j.walking&&j.station.id===ruoholahtiStreetStation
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
    const sharedFrame=()=>stage.frameSharedWalk(paused?0:dt,j.clock,p,j.walkVelocity,animateDoorEye?camera:undefined)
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
    // The four-bay desk sits about one metre ahead of the eye. Fit its
    // real width plus a small margin for grades, first retreating above
    // the seat, then widening the lens only on narrower viewports.
    const halfPanel=M300_PANEL_WIDTH*.53
    const retreat=manualStage||network?0:clamp(halfPanel/(aspect*Math.tan(38*Math.PI/180))-1,0,.4)
    const view=liveSill?(camera.copy(stage.camera,false),'saloon' as const):compose(retreat,own,dt,paused)
    const inCar=!!(!network&&nativePassengerTrip&&j.nativeRideDoor&&own&&!j.walking)
    if(inCar!==lastNativePassengerInCar){
      // Both poses are in the one original world. The standing camera is
      // on the same real carriage slot; preserve the player's head angle.
      doorEyeTransfer=startNativeDoorEye(stage.camera,camera)
      lastNativePassengerInCar=inCar
      if(!inCar)nativeRiderLook=undefined
    }
    if(doorEyeTransfer){
      animateDoorEye=true
      if(doorEyeTransfer.step(camera,paused?0:dt))doorEyeTransfer=undefined
    }
    const eye=camera.position
    const near=[...cars.values()].filter(car=>car.near)
    for(const car of near)car.riders?.update(car.model,j.clock,car.frame.doors,car===own&&view==='saloon')
    exchange.update(j.clock,eye,near)
    const minFov=view==='cab'?2*Math.atan(halfPanel/((1+retreat)*aspect))*180/Math.PI:0
    const fov=clamp(Math.max(minFov,settings.fov+(aspect<.82?10:0)+walkFov)/zoom,32,view==='cab'?114:105)
    if(!sharedStreet&&(camera.aspect!==aspect||camera.fov!==fov)){
      camera.aspect=aspect;camera.fov=fov;camera.updateProjectionMatrix()
    }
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
    let light=1
    if(own){
      const f=own.frame,index=f.stop??f.next
      const eyeS=f.s+(view==='cab'?42:26)
      const stop=j.route.stops[index]
      const acceleration=dt?(f.speed-previousSpeed)/dt:0
      const auto={power:clamp(acceleration/1.2,0,1),brake:clamp(-acceleration/1.2,0,1)}
      if(stop)own.model.desk({speed:f.speed,limit:j.route.limit(f.s),distance:Math.max(0,stop.s-f.s),
        clock:j.clock,stop:j.route.stations[index].fi,doors:f.doors,...(j.mode==='drive'?j.handle:auto),
        ready:!f.doors&&(f.stop===undefined||index<j.route.stops.length-1&&j.seconds(f,index)<=0)})
      else if(j.turning)own.model.desk({speed:f.speed,limit:14,distance:0,clock:j.clock,stop:'Tapiola',
        doors:0,power:auto.power,brake:auto.brake,ready:false})
      const delta=j.turning?Infinity:Math.min(...j.route.stops.map(stop=>Math.abs(stop.s-eyeS)))
      light=clamp((80-delta)/31,0,1)
    }
    // Warm the same city tiles used by trams while the train is still
    // in the bore. Use the actual eye when it passes the portal.
    const {surface,underpass,corridorSections}=data.directions[j.direction]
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
      const outside=nearStreet||aboveStreet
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
    const audible=!connector&&!paused&&!settings.muted&&!!settings.volume
    updateStationTraffic(eye,!!own&&view!=='exterior',audible)
    if(mix){
      mix.level(settings)
      const car=own??nearest
      if(car&&!paused){
        const {direction,frame:f}=car
        const r=j.service.routes[direction]
        const path=f.path??r
        const a=path.pose(f.s-5),b=path.pose(f.s+5),p=path.pose(f.s)
        const dx=p.x-eye.x,dz=p.z-eye.z
        const u=clamp(dx*p.tx+dz*p.tz,-44,44)
        const dist=Math.hypot(dx-u*p.tx,dz-u*p.tz)
        const pan=clamp(((dx-u*p.tx)*Math.cos(camera.rotation.y)-(dz-u*p.tz)*Math.sin(camera.rotation.y))/Math.max(dist,1),-1,1)
        mix.sound.update({clock:j.clock,dt,view,speed:f.speed,doors:f.doors,muted:!audible,
          acceleration:dt>0?clamp((f.speed-previousSpeed)/dt,-1.6,1.6):0,curvature:Math.hypot(a.tx-b.tx,a.tz-b.tz)/10,
          station:light,distance:own?0:Math.max(0,dist-1.6),pan:own?0:pan,manualDoors:j.mode==='drive',
          calls:!!own&&settings.calls&&settings.speech>0,next:own&&f.stop===undefined?r.stops[f.next]?.code:undefined})
      }else mix.sound.silence()
    }
    previousSpeed=(own??nearest)?.frame.speed??0
    if(network){
      const step=paused?0:dt
      const presented=j.walking?stage.frameSharedWalk(step,j.clock,j.person,j.walkVelocity,camera)
        :stage.frameSharedMetroRide(step,j.clock,camera)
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
    tunnels.update(eye);stations.update(eye)
    displays.update(eye,j.clock,j.changes)
    const stops=[...cars.values()].flatMap(({frame,direction})=>{
      if(frame.path)return []
      const r=j.service.routes[direction]
      const i=frame.stop??frame.next,call=frame.run.calls[i]
      if(!call)return []
      return [{station:r.stations[i].id,direction,doors:frame.doors,seconds:j.seconds(frame,i)}]
    })
    crowd.update({clock:j.clock,eye,inside,stops,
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
    east?.dispose();stations.dispose();tunnels.dispose();crowd.dispose();displays.dispose();exchange.dispose();mix?.dispose()
    for(const car of cars.values()){car.riders?.dispose();car.model.dispose()}
    cars.clear();layer.clear()
    if(network)network.surface=undefined
  }
  if(network)network.surface=(clock,eye)=>{
    journey.clock=clock
    updateCars(eye)
    const near=[...cars.values()].filter(car=>car.near)
    for(const car of near)car.riders?.update(car.model,clock,car.frame.doors,false)
    exchange.update(clock,eye,near)
    updateStationTraffic(eye,false)
  }
  return {journey,scene,camera,bank,render,look,reset,choose,silence,dispose,east,prepareOrdinaryManual,advance,interactCabEgress,
    shared:!!network,
    attachAudio(ctx:AudioContext){mix??=audioMix(ctx,caption)},
    stepOff:()=>journey.alight(yaw,pitch-.12),
    get ordinaryManual(){return manualStage},
    get inputMode(){return liveCabEgress||liveSill||seatRequested||journey.rider&&journey.mode==='ride'?'walk' as const:journey.mode},
    get cabEgress(){return liveSill?'sill':liveCabEgress?.aisle?'aisle':liveCabEgress?.standing?'standing':liveCabEgress?'supported':seatRequested?'requested':undefined},
    get view():View{return journey.walking?'platform':selected},
    zoom(delta:number){zoom=clamp(zoom*Math.exp(-delta*.001),.75,2)}
  }
}
export type Underground=ReturnType<typeof underground>
