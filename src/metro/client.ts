import {sourceTapiolaHInward,sourceTapiolaHOrigin,tapiolaHDepthRole} from './tapiola/h-native-factory.js'
import {mountedSourceSornainenA,sornainenAStation} from './access/source-sorn-a.js'
import {kulosaariNativeA as kuloPassengerOrigin} from './kulosaari/native-a.js'
import {hApproachPavement,hApproachThreshold,hApproachCell} from './tapiola/h-approach.js'
import {tapiolaH} from './tapiola/h-route.js'
import {tapiolaId} from './tapiola/layout.js'
import {localM1ReturnStudy} from './access/native-m1-return-selection.js'
import {bindKulosaariWestPassengerStudy,bindNativePassengerRoomStudy,checkNativePassengerArrival,checkNativePassengerBoard,nativePassengerLockedRate,
  type NativePassengerRoomStudy,type NativePassengerRideStudy} from './access/native-passenger-receiver.js'
import {stockGeometry} from './stock.js'
import {aaltoBCrossed,aaltoBPavement} from './aalto/b-approach.js'
import {atNarinkka,kamppiStation} from './kamppi/east-fit.js'
import {deferKamppiNarinkka} from './kamppi/west-policy.js'
import {AALTO_SOUTHEAST,aaltoSouthCrossed,aaltoSouthPaving,aaltoSouthThreshold,allowAaltoSouth,fitAaltoSouthPassage} from './aalto/south-approach.js'
import {aaltoSouthWallOpening,drawAaltoSouthBranch} from './aalto/south-render.js'
import {aaltoACrossed,aaltoAFits,aaltoAPavement,aaltoATestedCity,localAaltoAApproach} from './aalto/a-approach.js'
import {AALTO,AALTO_CAMPUS,AALTO_TIETOTIE} from './aalto/layout.js'
import {createAaltoPassage} from './aalto/passage.js'
import {keilaACrossed,keilaAFits,keilaAPavement,keilaATestedCity,localKeilaAApproach} from './keilaniemi/a-approach.js'
import {keilaGCrossed,keilaGFits,keilaGPavement,localKeilaGApproach} from './keilaniemi/g-approach.js'
import {sourceKeilaGMounted,sourceKeilaGInward} from './keilaniemi/g-native-source.js'
import {keilaFCrossed,keilaFPavement} from './keilaniemi/f-approach.js'
import {drawKeilaPassage} from './keilaniemi/interior.js'
import {KEILA_A,KEILA_F,KEILA_G,KEILANIEMI} from './keilaniemi/geometry.js'
import {hakaniemiAccess} from './east/hakaniemi-access.js'
import {lauttaBStation,lauttaBNativeOrigin,lauttisJointNativeOrigin,lauttisMallNativeOrigin,localLauttisMallNative} from './west/lauttasaari-b-admission.js'
import {lauttisCheckpointAnchor,makeLauttisSnapshot,readLauttisSnapshot} from './west/lauttasaari-b-checkpoint.js'
import {kalaAnchor,kalaGroundMatches,kalaOrigin,makeKalaSnapshot,readKalaSnapshot} from './kalasatama/checkpoint.js'
import {kalaNorthA,kalaSouthA,kalaStreetStation} from './kalasatama/street-a.js'
import {crossedStreetPortal,nearStreetPortal,type StreetMapApproach} from './access/street-portal.js'
import {siiliAReviewed,fitsSiiliAStageLeg,siiliAThreshold,siiliAMountedMouth,siiliAExitGate,siiliARouteDecision,validateSiiliAOwnership} from './siilitie/a-dispatch.js'
import {isSiiliARoute,makeSiiliASnapshot,readSiiliASnapshot} from './siilitie/a-preview.js'
import {SIILI_A,SIILI_B,SIILITIE} from './siilitie/survey.js'
import {cityRevision} from '../core/city-url.js'
import {activeSiiliB,admitsSiiliB,fitsSiiliBStageLeg,isSiiliBRoute,siiliBExitGate,siiliBMountedMouth,
  siiliBNativeRoute,siiliBThreshold,validateSiiliBOwnership,type SiiliBMount} from './siilitie/b-dispatch.js'
import {siiliASignedRoute} from './siilitie/a-belts.js'
import {siiliJointAdmission,siiliJointMounted,siiliJointReturn,type SiiliJointDoors,type SiiliJointOwner} from './siilitie/joint-admission.js'
import {itisAReviewed} from './itakeskus/a-approach-study.js'
import {itisAExitGate,itisARouteDecision,fitsItisWestLeg,fitsItisCLeg,itisOwnerKind,observedItisADeck,validateItisAOwnership} from './itakeskus/a-dispatch.js'
import {isItisARoute,isItisBRoute,isItisCRoute,makeItisASnapshot,readItisASnapshot} from './itakeskus/a-preview.js'
import {fitsItisDLeg,itisDLeaves,stepItisDInner} from './itakeskus/d-native.js'
import {itisWestConnection} from './itakeskus/west-shared.js'
import {doors,ITAKESKUS} from './itakeskus/layout.js'
import {kompassStation} from './central/kompass-walk.js'
import {centralCompassNativeOrigin,centralQNativeOrigin,centralRailwayNativeOrigin,localCentralCompassNativeDepth,localCentralQNativeDepth,localCentralRailwayNativeDepth} from './central/railway-native-depth.js'
import {ownsNativeStreetRenderer} from './access/native-renderer.js'
import {mountedNativeStreetEntry,sourceCentralOrigin,sourceKalaOrigin,sourceLauttisWestOrigin} from './access/native-room-owners.js'
import {centralStreetStation} from './central/street-runtime.js'
import type {StationCue} from './access/walk-surface.js'
import type {StreetPortal} from './access/street-portal.js'
import type {LocalHertsiWalkLeaf} from './access/local-hertsi-walk.js'
import {eastAccess,eastPortal} from './east-access/contract.js'
import {legacyEastCabPreview,releasedEast} from './menu-mode.js'
import {approachCrossed,eastStation,HERTSI,type AccessRoute} from './east-access/geometry.js'
import {EastWalk,fitsEastLeg,readEastCheckpoint,type EastLift} from './east-access/walk.js'
import {siiliLiftMotion} from './siilitie/lift.js'
import {siiliStudyLevels} from './siilitie/survey.js'
import type {Point as XYZ} from './stations/frame.js'
import {passageView} from './passage/view.js'
import {passage} from './passage/layout.js'
import {PassageWalk} from './passage/walk.js'
import {clock} from '../core/route.js'
import {button,icon,requireNode as get,write} from '../ui/art.js'
import {pauseNavigation} from '../ui/pause-rows.js'
import {tell} from '../ui/title.js'
import type {MetroData} from './data.js'
import {createEntrances,accessPoints} from './entrances/index.js'
import {underground,type Underground} from './world.js'
import {dropOffOnly,metroEastCabPractice,metroService} from './service.js'
import type {Player} from '../main.js'
import {isSessionSave,type JourneyInput} from '../core/session.js'
import {metroResumeIssue,type MetroSave,type MetroStart} from './journey.js'

type Point=StreetMapApproach
const action=(a:string,label:string,key='')=>'<button data-do="'+a+'">'+label+(key?'<kbd>'+key+'</kbd>':'')+'</button>'
const top=(title:string)=>'<header><div class="over">Helsinki Metro</div>'+button('back','Back','close')+
  '<h2 tabindex="-1" id="heading">'+title+'</h2></header>'
const safe=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export function connectMetro(app:Player){
  const data=app.stage.metro
  if(!data)throw Error('Missing metro pack')
  if(data.stations.some(s=>eastStation(s.id))&&!eastAccess(data))throw Error('Unreviewed east access pack')
  if(data.stations.some(s=>s.id==='2000103')&&
     (data.experimental!=='tapiola-local-v1'&&!eastAccess(data)))throw Error('Tapiola is preview-only')
  return new MetroClient(app,data)
}

export class MetroClient {
  readonly entrances
  readonly points:Point[]
  private readonly fitKeilaA:boolean
  private readonly fitAaltoA:boolean
  private readonly fitAaltoB:boolean
  private readonly aaltoBArt?:ReturnType<typeof createAaltoPassage>
  private nativeAaltoB=false
  private readonly fitKeilaG:boolean
  private readonly sourceKeilaG?:StreetPortal
  private readonly keilaGArt?:ReturnType<typeof drawKeilaPassage>
  private nativeKeilaG=false
  private readonly fitKeilaF:boolean
  private readonly keilaFArt?:ReturnType<typeof drawKeilaPassage>
  private nativeKeilaF=false
  private get nativeKeilaSide(){return this.nativeKeilaF?'F' as const:this.nativeKeilaG?'G' as const:undefined}
  private get nativeKeilaDoor(){return this.nativeKeilaF?KEILA_F:this.nativeKeilaG?KEILA_G:undefined}
  private readonly aaltoAArt?:ReturnType<typeof createAaltoPassage>
  private readonly aaltoSouthArt?:ReturnType<typeof drawAaltoSouthBranch>
  private nativeAaltoSouth=false
  private nativeAaltoA=false
  private nativeLauttaB=false
  private sourceNativeWalk?:'lauttis-west'|'kala-a'|'kulosaari-a'|'sornainen-a'
  private get kulosaariSharedWalk(){
    const j=this.world?.journey
    return this.sourceNativeWalk==='kulosaari-a'&&!!j?.walking&&!!j.mappedWalk&&j.station.id==='1000108'
  }
  private nativePassengerTrip?:{readonly origin:StreetPortal;readonly destination:StreetPortal}
  private nativeWestboundRoom?:NativePassengerRoomStudy
  private nativeWestboundRide?:NativePassengerRideStudy
  // Only the exact local Kulosaari arrival can offer this one real train
  // again. A disabled/expired grant cannot become generic boarding.
  private kalaReboardScope=false
  private westboundBoarding(){
    const j=this.world?.journey,room=this.nativeWestboundRoom
    if(!j?.walking||!room||j.nearerTrack()!==1||j.access||j.eastWalk||j.aboveMappedPlatform)return
    const {x,y,z}=j.person, stop=j.index(1)
    const frame=j.frames(1).find(f=>f.stop===stop&&f.speed===0&&f.doors>.94&&
      (f.run.trip.line==='M1'||room.origin===kuloPassengerOrigin&&f.run.trip.line==='M2'))
    if(!frame)return
    const doors=stockGeometry(j.stockFor(frame)).doors
    for(const i of doors.keys()){
      const ride=checkNativePassengerBoard(room,frame,i,[x,y,z],
        (foot,p)=>p.entrance===room.origin&&j.nativePlatformFoot(1,stop,foot),{clock:j.clock,changes:j.changes})
      if(ride)return {ride,frame,door:doors[i]}
    }
  }
  private westboundArrival(){
    const j=this.world?.journey,ride=this.nativeWestboundRide,frame=j?.train
    if(!j||!ride||!frame||j.direction!==1||frame.stop===undefined)return
    const foot=j.nativeAlightFoot()?.foot
    if(!foot)return
    const stop=frame.stop
    return checkNativePassengerArrival(ride,frame,[foot.x,foot.y,foot.z],
      (p,portal)=>portal.entrance===ride.link.receiver&&j.nativePlatformFoot(1,stop,p),{clock:j.clock,changes:j.changes})
  }
  private nativePassengerOwners(from:StreetPortal|undefined){
    const stage=this.app.stage,reg=stage.streetAccess?.portals
    if(from?.entrance!=='n189437356'||!ownsNativeStreetRenderer(reg,stage.scene,this.data,from,'central-west-depth'))return
    const destination=sourceKalaOrigin(reg,stage.scene,this.data,kalaSouthA,true)
    return destination&&{origin:from,destination}
  }
  private kalaContinueDoor?:StreetPortal
  private lauttisMallDoor?:StreetPortal
  private nativeKamppiFromD=false
  private nativeCentralStreet?:StreetPortal
  private previousPhysical?:XYZ
  private readonly marketHallOnly:readonly Point[]
  private readonly defaultService:ReturnType<typeof metroService>
  private practiceService?:ReturnType<typeof metroEastCabPractice>
  readonly separateCabPractice:boolean
  resumeIssue?:ReturnType<typeof metroResumeIssue>
  // Each underground world holds its own dispatch and its immutable routing
  // service. The browser address and a planner repaint cannot change it.
  get service(){return this.world?.journey.service??this.defaultService}
  get restrictedNativeMetro(){return this.app.stage.restrictedNativeMetro}
  get inPublicCabPractice(){return this.separateCabPractice&&this.world?.journey.service.eastCabPractice===true}
  plannerService(mode:MetroStart['mode']){
    return this.separateCabPractice&&mode==='drive'?this.cabService():this.defaultService
  }
  private cabService(){return this.practiceService??=metroEastCabPractice(this.data)}
  world?:Underground
  private readonly network?:Underground
  private pickup?:Point
  private readonly hall=passageView()
  private path?:{point:Point;deck:0|1;route:ReturnType<typeof passage>}
  private preparing?:PassageWalk
  private preparingEntrance?:string
  private ready?:PassageWalk
  private refresh=0
  private buttons=''
  private streetApproach?:XYZ
  private streetSession=false
  private nativeHertsi?:LocalHertsiWalkLeaf
  private nativeItis?:NonNullable<ReturnType<typeof validateItisAOwnership>>
  private itisWestShared?:ReturnType<typeof itisWestConnection>
  private itisDInHall=false
  private nativeSiiliA?:NonNullable<ReturnType<typeof validateSiiliAOwnership>>
  private nativeSiiliB?:SiiliBMount
  private siiliJointOwner?:SiiliJointOwner
  get siiliJointContinueBlocked(){return this.siiliJointOwner?.kind==='B'}
  private get nativeSiiliStage(){return !!(this.nativeSiiliA||this.nativeSiiliB)}
  private streetExit?:{entrance:string;ready:boolean;crossed:boolean}
  private eastApproach?:XYZ
  private eastLift?:EastLift
  private eastPrepare?:{walk:EastWalk;ready:boolean}
  private eastRoutes=()=>eastAccess(this.data)?.routes??[]
  private readonly sign=get('enter-metro',HTMLButtonElement)
  private readonly hud=get('underground')
  constructor(private readonly app:Player,readonly data:MetroData){
    const atlas=eastAccess(data)
    this.separateCabPractice=!data.easternBranch&&releasedEast(data)&&!app.stage.metroNetwork&&data.stations[0].id===tapiolaId
    this.defaultService=!this.separateCabPractice&&legacyEastCabPreview(data)?this.cabService():metroService(data)
    const old=data.stations.filter(s=>!(atlas&&eastStation(s.id))&&!app.stage.eastScenery?.walks.has(s.id)&&
      !app.stage.westRooms.some(room=>room.station===s.id))
    this.fitKeilaA=localKeilaAApproach(location)&&data.releaseWorld?.manifestSha256===keilaATestedCity&&keilaAFits(data.stations)
    this.fitAaltoA=localAaltoAApproach(location)&&data.releaseWorld?.manifestSha256===aaltoATestedCity&&aaltoAFits(data.stations)
    const portals=app.stage.streetAccess?.portals
    this.sourceKeilaG=app.stage.localCorridor?.keilaG.mounted(portals,app.stage.scene,data)??
      sourceKeilaGMounted(portals,app.stage.scene,data)?.portal
    this.fitKeilaG=!!this.sourceKeilaG||localKeilaGApproach(location)&&keilaGFits(data.stations,data.releaseWorld?.manifestSha256)
    this.fitKeilaF=!!app.stage.keilaFStation&&data.stations.includes(app.stage.keilaFStation)
    this.fitAaltoB=!!app.stage.localCorridor?.aaltoB.mounted(app.stage.scene,data)
    const points:Point[]=accessPoints(old,this.fitKeilaA,this.fitAaltoA,this.fitKeilaG,this.fitKeilaF,this.fitAaltoB)
    for(const room of app.stage.westRooms)if('points' in room)points.push(...room.points)
    const south=this.fitAaltoA&&allowAaltoSouth(data.stations,data.releaseWorld?.manifestSha256,location)
    if(south){
      const [x,y,z]=aaltoSouthThreshold.point
      points.push({station:AALTO,entrance:AALTO_SOUTHEAST,label:'A (southeast)',x,y,z,bearing:aaltoSouthThreshold.outward,key:'15-0',
        physicalPortal:{streetName:'Otaniementie / Otnäsvägen'}})
    }
    if(atlas)for(const route of atlas.routes){
      if(points.some(p=>p.entrance===route.id))continue
      const gate=app.stage.sourceEast?.gates.find(g=>g.entrance===route.id)
      const [x,y,z]=gate?.threshold.point??route.street
      points.push({station:route.station,entrance:route.id,label:gate?.label??route.door,x,y,z,
        bearing:gate?.threshold.outward??route.outward,key:'12-0'})
    }
    this.marketHallOnly=points.filter(p=>hakaniemiAccess(data.week,p.station,p.entrance,p.label)==='market-hall-only')
    // A public Narinkka pin requires its separately fitted physical east bank.
    const unsupportedD=(station:string,id:string)=>deferKamppiNarinkka(station,id,portals)
    const platformPoints=points.filter(p=>!unsupportedD(p.station,p.entrance)&&
      hakaniemiAccess(data.week,p.station,p.entrance,p.label)==='platform')
    const registered=this.restrictedNativeMetro||!!app.stage.metroNetwork
    const west=new Set(app.stage.westRooms.map(room=>room.station))
    const approaches=registered?platformPoints.filter(p=>west.has(p.station)||app.stage.sourceEast?.canEnter(p.entrance)):platformPoints
    this.points=portals?.mapPoints(approaches)??approaches
    const visible=registered?this.points.filter(p=>west.has(p.station)||app.stage.eastScenery?.walks.has(p.station)||
      app.stage.sourceEast?.canEnter(p.entrance)||app.stage.sourceTapiolaHDoor?.entrance===p.entrance||
      mountedNativeStreetEntry(portals,app.stage.scene,data,p.entrance)):this.points
    app.pages.installMetro(this,app.pages.map.setMetro(data,visible))
    this.entrances=createEntrances(old,app.settings.quality?'high':'light',(station,entrance)=>
      registered||unsupportedD(station,entrance)||portals?.ownsArtwork(station,entrance)===true||
      !!portals?.streetConcourse&&this.marketHallOnly.some(p=>p.entrance===entrance),(station,entrance,label)=>
      hakaniemiAccess(data.week,station,entrance,label)==='market-hall-only',this.fitKeilaA,this.fitAaltoA,this.fitKeilaG,this.fitKeilaF,this.fitAaltoB)
    app.stage.scene.add(this.entrances.group)
    if(app.stage.metroNetwork&&this.defaultService.throughService){
      this.network=underground(data,this.defaultService,app.settings,undefined,this.caption,Math.floor(Math.random()*0x1000000),app.stage)
      return
    }
    const g=points.find(p=>!this.sourceKeilaG&&this.fitKeilaG&&p.entrance===KEILA_G)
    const gs=g&&data.stations.find(s=>s.id===KEILANIEMI)
    if(g&&gs){
      const route=passage(gs,g,0,this.fitKeilaA,true)
      if(!route.keila)throw Error('Keilaniemi G needs its reviewed side stair')
      this.keilaGArt=drawKeilaPassage(route.keila,gs,app.settings.quality?'high':'light')
      this.keilaGArt.group.name='Keilaniemi G permanent public passage'
      app.stage.scene.add(this.keilaGArt.group)
    }
    const f=points.find(p=>this.fitKeilaF&&p.entrance===KEILA_F)
    const fs=f&&data.stations.find(s=>s.id===KEILANIEMI)
    if(f&&fs){
      const route=passage(fs,f,0,this.fitKeilaA,false,true)
      if(!route.keila)throw Error('Keilaniemi F needs its reviewed side stair')
      this.keilaFArt=drawKeilaPassage(route.keila,fs,app.settings.quality?'high':'light',true)
      this.keilaFArt.group.name='Keilaniemi F permanent public passage'
      app.stage.scene.add(this.keilaFArt.group)
    }
    const b=points.find(p=>this.fitAaltoB&&p.entrance===AALTO_TIETOTIE)
    const bs=b&&data.stations.find(s=>s.id===AALTO)
    if(b&&bs){
      const route=passage(bs,b,0)
      if(!route.aalto||route.aalto.door!=='B')throw Error('Aalto B requires its separate public passage')
      this.aaltoBArt=createAaltoPassage(route,route.aalto,app.settings.quality?'high':'light',true)
      this.aaltoBArt.group.name='Aalto Tietotie B permanent public passage'
      app.stage.scene.add(this.aaltoBArt.group)
    }
    const a=points.find(p=>this.fitAaltoA&&p.entrance===AALTO_CAMPUS)
    const station=a&&data.stations.find(s=>s.id===AALTO)
    if(a&&station){
      const route=passage(station,a,0)
      if(!route.aalto)throw Error('Aalto A needs its reviewed passage')
      const alt=south?fitAaltoSouthPassage(route):undefined
      this.aaltoAArt=createAaltoPassage(route,route.aalto,app.settings.quality?'high':'light',true,
        alt?aaltoSouthWallOpening(route,alt):undefined)
      this.aaltoAArt.group.name='Aalto A permanent public passage'
      app.stage.scene.add(this.aaltoAArt.group)
      if(alt){
        this.aaltoSouthArt=drawAaltoSouthBranch(route,alt)
        app.stage.scene.add(this.aaltoSouthArt.group)
      }
    }
  }
  private get sourceEast(){
    const owner=this.app.stage.sourceEast
    return owner?.live()?owner:undefined
  }
  private mountedHertsi(){
    const stage=this.app.stage,{city,scene}=stage
    return this.sourceEast?.hertsi??(city.east&&stage.localCorridor?.hertsiWalk.mounted(this.data,city.east,city.ground,scene,city.layers.landmarks))
  }
  private enterHertsi(from:XYZ,to:XYZ,p:NonNullable<Player['game']['walker']>){
    const owner=this.mountedHertsi()?.crossed(from,to)
    if(!owner||this.world)return false
    const {route}=owner,index=this.defaultService.routes[route.deck].stations.findIndex(s=>s.id===route.station)
    if(index<0)return false
    this.begin({mode:'walk',time:this.app.game.clock,direction:route.deck,index,entrance:route.id},
      p,route,false,false,undefined,undefined,undefined,undefined,undefined,owner)
    return this.nativeHertsi===owner
  }
  private itisMouth(door:'A'|'B'|'C'){
    const stage=this.app.stage,atlas=stage.city.east,route=eastPortal(this.data,doors[door].id)
    const enabled=door==='A'?stage.itisAPilot||this.sourceEast?.selected.itisA:door==='B'?stage.itisBPilot||this.sourceEast?.selected.itisB:stage.itisCPilot||this.sourceEast?.selected.itisC
    if(!enabled||!atlas||!route||!(door==='A'?isItisARoute(route):door==='B'?isItisBRoute(route):isItisCRoute(route))||
       eastAccess(this.data)?.pack!==itisAReviewed.metro)return
    const contact=atlas.walker(ITAKESKUS,route,stage.city.ground)
    if(!contact)return
    return {station:ITAKESKUS,entrance:route.id,group:atlas.itisArtwork,contact,
      threshold:{point:route.street,outward:route.outward,halfWidth:.97}}
  }
  itisAMouth(){return this.itisMouth('A')}
  itisBMouth(){return this.itisMouth('B')}
  itisCMouth(){return this.itisMouth('C')}
  private itisDMouths(route=eastPortal(this.data,doors.D.id,0)){
    const stage=this.app.stage,atlas=stage.city.east
    const leaves=itisDLeaves(route)
    if(!(stage.itisDPilot||this.sourceEast?.selected.itisD)||!atlas||!route||!leaves||eastAccess(this.data)?.pack!==itisAReviewed.metro)return
    const contact=atlas.walker(ITAKESKUS,route,stage.city.ground)
    if(!contact)return
    const mouth=(leaf:typeof leaves.outer)=>({station:ITAKESKUS,entrance:leaf.id,group:atlas.itisArtwork,contact,threshold:leaf.threshold})
    return {route,outer:mouth(leaves.outer),inner:mouth(leaves.inner)}
  }
  itisDOuterMouth(){return this.itisDMouths()?.outer}
  itisDInnerMouth(){return this.itisDMouths()?.inner}
  private enterItisD(from:XYZ,to:XYZ,p:NonNullable<Player['game']['walker']>){
    const route=eastPortal(this.data,doors.D.id,0)
    if(!route||Math.hypot(to[0]-route.street[0],to[2]-route.street[2])>1.3||
       Math.abs(to[1]-route.street[1])>.20)return false
    const stage=this.app.stage,pair=this.itisDMouths(route),original=stage.city.east?.itisArtwork
    if(!pair||!original||!crossedStreetPortal(pair.outer.threshold,from,to,true))return false
    const mount=validateItisAOwnership(itisAReviewed,stage.scene,original,pair.outer,'D',pair.inner)
    const owner=itisARouteDecision({mount,target:{station:ITAKESKUS,entrance:pair.route.id},motion:[from,to]})
    if(owner.kind!=='normal-itis-d'||owner.phase!=='enter')return false
    const index=this.service.routes[0].stations.findIndex(s=>s.id===ITAKESKUS)
    if(index<0)return false
    this.begin({mode:'walk',time:this.app.game.clock,direction:0,index,entrance:pair.route.id},p,pair.route,false,false,owner.mount)
    return this.nativeItis===owner.mount
  }
  private claimItis(door:'A'|'B'|'C'){
    const stage=this.app.stage,portal=this.itisMouth(door),original=stage.city.east?.itisArtwork
    return portal&&original&&validateItisAOwnership(itisAReviewed,stage.scene,original,portal,door)
  }
  private enterItisC(from:XYZ,to:XYZ,p:NonNullable<Player['game']['walker']>){
    const route=eastPortal(this.data,doors.C.id,1)
    if(!isItisCRoute(route)||!crossedStreetPortal({point:route.street,outward:route.outward,halfWidth:.97},from,to,true))return false
    const owner=itisARouteDecision({mount:this.claimItis('C'),target:{station:route.station,entrance:route.id},motion:[from,to]})
    if(owner.kind!=='normal-itis-c'||owner.phase!=='enter')return false
    const index=this.service.routes[1].stations.findIndex(s=>s.id===ITAKESKUS)
    if(index<0)return false
    this.begin({mode:'walk',time:this.app.game.clock,direction:1,index,entrance:route.id},p,route,false,false,owner.mount)
    return this.nativeItis===owner.mount
  }
  private enterOwnedItisWest(from:XYZ,to:XYZ,p:NonNullable<Player['game']['walker']>){
    if(!this.sourceEast?.selected.itisA||this.world)return false
    for(const door of ['A','B'] as const){
      const deck=door==='A'?1:0,route=eastPortal(this.data,doors[door].id,deck)
      if(!route||!crossedStreetPortal({point:route.street,outward:route.outward,halfWidth:.97},from,to,true))continue
      const choice=itisARouteDecision({mount:this.claimItis(door),target:{station:route.station,entrance:route.id},motion:[from,to]})
      if((choice.kind!=='normal-itis-a'&&choice.kind!=='normal-itis-b')||choice.phase!=='enter')continue
      const index=this.service.routes[deck].stations.findIndex(s=>s.id===ITAKESKUS)
      if(index<0)return false
      this.begin({mode:'walk',time:this.app.game.clock,direction:deck,index,entrance:route.id},p,route,false,false,choice.mount)
      return this.nativeItis===choice.mount
    }
    return false
  }
  private itisASaveRead(s:MetroSave){
    const stage=this.app.stage, atlas=stage.city.east
    return readItisASnapshot(s,stage.routes,eastPortal(this.data,doors.A.id,s.direction),stage.itisAPilot,
      (dir,p)=>!!atlas?.platform(ITAKESKUS,dir,p))
  }
  private nativeTapiolaH=false
  private sourceTapiolaH(id:string|undefined){
    const {stage}=this.app,{scene,sourceTapiolaHDoor}=stage,portals=stage.streetAccess?.portals
    if(!sourceTapiolaHDoor||id!==sourceTapiolaHDoor.entrance)return
    return sourceTapiolaHOrigin(portals,scene,this.data,id,true,
      door=>door===sourceTapiolaHDoor&&ownsNativeStreetRenderer(portals,scene,this.data,door,tapiolaHDepthRole))
  }
  private mountedTapiolaH(){
    const {stage}=this.app,{city}=stage,deck=city.tapiola,approach=deck?.approach,room=city.tapiolaRoom
    if(approach&&room&&city.ground.tapiola===deck&&approach.group.parent===deck.group&&deck.group.parent===city.layers.bridges&&
       room.group.parent===city.layers.landmarks&&city.ground.tiles.has(hApproachCell))return approach
  }
  // Shared HUD/keyboard gate: an original Stage journey never uses the
  // legacy invisible 'skip walk' shortcut, regardless of station profile.
  private canSkipAccessWalk(entrance:string){
    return !this.streetSession||!this.restrictedNativeMetro&&!this.physicalDoor(entrance)
  }
  private physicalDoor(id:string){return id===tapiolaH&&!!this.mountedTapiolaH()||this.fitKeilaA&&id===KEILA_A||this.fitAaltoA&&id===AALTO_CAMPUS||
    id===KEILA_G&&(this.keilaGArt?.group.parent===this.app.stage.scene||this.mountedKeilaG()!==undefined)||
    this.keilaFArt?.group.parent===this.app.stage.scene&&id===KEILA_F||
    id===AALTO_SOUTHEAST&&this.aaltoSouthArt?.group.parent===this.app.stage.scene||
    id===AALTO_TIETOTIE&&this.aaltoBArt?.group.parent===this.app.stage.scene}
  private mountedKeilaG(){
    if(!this.sourceKeilaG)return
    const stage=this.app.stage
    const origin=stage.localCorridor?.keilaG.mounted(stage.streetAccess?.portals,stage.scene,this.data)??
      sourceKeilaGMounted(stage.streetAccess?.portals,stage.scene,this.data)?.portal
    return origin===this.sourceKeilaG?origin:undefined
  }
  siiliAMouth(){
    const stage=this.app.stage,atlas=stage.city.east,route=eastPortal(this.data,SIILI_A)
    if(!(stage.siiliAPilot||this.sourceEast?.selected.siili)||!atlas||!isSiiliARoute(route)||eastAccess(this.data)?.pack!==siiliAReviewed.metro)return
    const contact=atlas.walker(SIILITIE,route,stage.city.ground)
    if(!contact)return
    return siiliAMountedMouth(atlas.siiliArtwork,contact,route)
  }
  private claimSiiliA(){
    const stage=this.app.stage,portal=this.siiliAMouth()
    return portal&&validateSiiliAOwnership(siiliAReviewed,stage.scene,stage.city.east!.siiliArtwork,portal)
  }
  siiliBMouth(){
    const stage=this.app.stage,atlas=stage.city.east,route=eastPortal(this.data,SIILI_B)
    if(!(stage.siiliBPilot||this.sourceEast?.selected.siili)||!atlas||!isSiiliBRoute(route)||eastAccess(this.data)?.pack!==siiliAReviewed.metro)return
    const contact=atlas.walker(SIILITIE,route,stage.city.ground)
    return contact&&siiliBMountedMouth(atlas.siiliArtwork,contact,route)
  }
  private claimSiiliB(){
    const stage=this.app.stage,portal=this.siiliBMouth()
    return portal&&validateSiiliBOwnership(cityRevision,eastAccess(this.data)?.pack,stage.scene,stage.city.east!.siiliArtwork,portal,this.sourceEast?.hasSiiliOwner)
  }
  private get siiliJointAtlas(){
    const s=this.app.stage,atlas=s.city.east
    return (s.siiliJointPilot||this.sourceEast?.selected.siili)&&atlas?{scene:s.scene,original:atlas.siiliArtwork}:undefined
  }
  private enterSiiliJoint(from:XYZ,to:XYZ,p:NonNullable<Player['game']['walker']>){
    const atlas=this.siiliJointAtlas
    if(!atlas)return false
    // Only build a contact permit for a real crossing, not per frame or
    // because a nearby map pin happens to be the selected journey start.
    const doors:{A?:SiiliJointDoors['A'];B?:SiiliJointDoors['B']}={}
    if(crossedStreetPortal(siiliAThreshold(),from,to,true)){
      const route=eastPortal(this.data,SIILI_A),mount=this.claimSiiliA()
      if(mount&&isSiiliARoute(route))doors.A={kind:'A',route,mount}
    }
    if(crossedStreetPortal(siiliBThreshold(),from,to,true)){
      const route=eastPortal(this.data,SIILI_B),mount=this.claimSiiliB()
      if(mount&&isSiiliBRoute(route))doors.B={kind:'B',route,mount}
    }
    if(!doors.A&&!doors.B)return false
    const result=siiliJointAdmission(atlas,doors,from,to)
    if(result.kind!=='owned')return false
    const {owner}=result,{route}=owner
    const index=this.service.routes[route.deck].stations.findIndex(s=>s.id===route.station)
    if(index<0)return false
    this.begin({mode:'walk',time:this.app.game.clock,direction:route.deck,index,entrance:route.id},
      p,route,false,false,undefined,owner.kind==='A'?owner.mount:undefined,owner.kind==='B'?owner.mount:undefined,owner)
    // Mark the active B checkpoint unavailable immediately, even if the
    // page closes before the next periodic checkpoint or Pause.
    if(this.siiliJointOwner===owner)this.app.save()
    return true
  }
  private siiliASaveRead(s:MetroSave){
    const stage=this.app.stage, atlas=stage.city.east
    return readSiiliASnapshot(s,stage.routes,eastPortal(this.data,SIILI_A,s.direction),stage.siiliAPilot,
      (dir,p)=>!!atlas?.platform(SIILITIE,dir,p))
  }
  private mapLink(id:string){
    return this.app.pages.map.entrances().find(m=>m.entrance===id)
  }
  private exitName(id:string,label:string){
    return (this.mapLink(id)?.towards?'Via ':'Exit ')+label
  }
  private caption=(line:string|null)=>{
    const c=get('speech-caption')
    c.textContent=line??''
    c.hidden=!line||!this.app.settings.captions
  }
  private occupy(w:Underground,fromStreet:boolean,surface?:MetroSave['surface']){
    const a=this.app,j=w.journey,ctx=a.stage.sound.context()
    if(ctx){w.attachAudio(ctx);a.score.attach(ctx)}
    this.sign.hidden=true
    this.streetApproach=undefined
    this.world=w
    w.reset()
    if(fromStreet)a.transition()
    else{
      a.game.startOnFoot(j.clock,j.person,surface)
      a.play()
    }
  }
  private enterStation(w:Underground,from:XYZ,p:NonNullable<Player['game']['walker']>){
    const {stage}=this.app,portals=stage.streetAccess?.portals
    const door=portals?.crossing(from,p,true)
    const east=door?undefined:this.sourceEast?.crossing(from,[p.x,p.y,p.z],true)
    if(door&&!stage.eastScenery?.doors.includes(door)){
      if(door.entrance===tapiolaH){
        if(this.sourceTapiolaH(tapiolaH)!==door||!sourceTapiolaHInward(door,from,p))return
      }else if(mountedNativeStreetEntry(portals,stage.scene,this.data,door.entrance)?.portal!==door)return
    }
    const entrance=door?.entrance??east?.id,station=door?.station??east?.station
    if(!station||!entrance||!w.journey.hasRoom(station))return
    this.enterRoom(w,p,station,entrance,east?.deck??0)
  }
  private enterRoom(w:Underground,p:NonNullable<Player['game']['walker']>,station:string,entrance:string,direction:0|1){
    const {game}=this.app
    const index=w.journey.service.corridors.map(pair=>pair[direction].stations.findIndex(s=>s.id===station)).find(i=>i>=0)
    if(index===undefined)return
    w.journey.start({mode:'walk',time:game.clock,index,direction,entrance},{person:p,velocity:game.velocity})
    this.occupy(w,true)
  }
  private leaveStation(from:XYZ,w:Underground){
    const {stage,game}=this.app,j=w.journey,p=j.person,station=j.station.id
    if(!stage.westRooms.some(room=>room.station===station&&room.crossing(from,p,false))&&
       !stage.streetAccess?.portals.crossing(from,p,false,station)&&
       !this.sourceEast?.crossing(from,[p.x,p.y,p.z],false,station))return false
    if(!game.shareWalk(j.clock,p,j.walkVelocity))return false
    w.silence()
    this.world=undefined
    this.streetApproach=[p.x,p.y,p.z]
    this.app.transition()
    stage.frame(0,{})
    return true
  }
  private streetPrompt(cue?:StationCue|null){
    const sign=this.sign
    if(!cue&&sign.dataset?.do!=='street-lift')return
    const other=get('street-lift-alternate',HTMLButtonElement)
    write('street-lift-hint',cue?.label?cue.hint??'':'')
    const prefix=(key:string)=>this.app.settings.touch?'':key+' · '
    sign.dataset.do=cue?'street-lift':'enter-metro'
    sign.disabled=!!cue&&!cue.label
    if(cue)sign.textContent=cue.label?prefix('E')+cue.label:cue.hint??''
    other.hidden=!cue?.alternate
    if(cue?.alternate)other.textContent=prefix('L')+cue.alternate.label
  }
  surface(){
    const {app,sign}=this
    const {stage,game:g}=app
    this.entrances.update(stage.camera.position,stage.ctx.night)
    const p=g.walker
    if(this.aaltoAArt&&p&&Math.hypot(p.x-aaltoAPavement.x,p.z-aaltoAPavement.z)<90)this.aaltoAArt.update(g.clock)
    if(this.aaltoBArt&&p&&Math.hypot(p.x-aaltoBPavement.x,p.z-aaltoBPavement.z)<90)this.aaltoBArt.update(g.clock)
    if(this.keilaFArt&&p&&Math.hypot(p.x-keilaFPavement.x,p.z-keilaFPavement.z)<70)this.keilaFArt.update(g.clock)
    const portals=stage.streetAccess?.portals
    const previousStreet=this.streetApproach
    this.streetApproach=(portals||stage.westRooms.length)&&p&&app.playing&&g.walking&&!stage.lens.bird&&!stage.lens.free?[p.x,p.y,p.z]:undefined
    if(previousStreet&&this.streetApproach&&p)for(const room of stage.westRooms){
      const door=room.crossing(previousStreet,p,true)
      if(door){
        if(this.network)return this.enterRoom(this.network,p,room.station,door.id,0)
        const index=this.defaultService.routes[0].stations.findIndex(s=>s.id===room.station)
        if(index>=0)this.begin({mode:'walk',time:g.clock,direction:0,index,entrance:door.id},p,undefined,false,true)
        return
      }
    }
    if(this.network){
      const cue=p&&this.streetApproach&&portals?.streetLift(p)
      this.streetPrompt(cue)
      sign.hidden=!cue||app.hidden
      if(previousStreet&&this.streetApproach&&p)this.enterStation(this.network,previousStreet,p)
      return
    }
    const previousPhysical=this.previousPhysical
    // Record ordinary walking once. Each owned doorway below decides
    // whether that physical step is a valid threshold crossing, so adding
    // a reviewed mouth cannot silently omit it from movement tracking.
    const atPhysical=p&&app.playing&&g.walking&&!stage.lens.bird&&!stage.lens.free?[p.x,p.y,p.z] as XYZ:undefined
    this.previousPhysical=atPhysical
    const last=this.eastApproach
    const now=this.eastRoutes().length&&p&&app.playing&&g.walking&&!stage.lens.bird&&!stage.lens.free?[p.x,p.y,p.z] as XYZ:undefined
    this.eastApproach=now
    if(p&&last&&now&&g.pace>.1){
      const source=this.sourceEast?.selected
      if(((stage.localCorridor||source?.hertsi)&&this.enterHertsi(last,now,p))||
         ((stage.siiliJointPilot||source?.siili)&&this.enterSiiliJoint(last,now,p))||
         ((stage.itisCPilot||source?.itisC)&&this.enterItisC(last,now,p))||
         ((stage.itisDPilot||source?.itisD)&&this.enterItisD(last,now,p))||
         (source?.itisA&&this.enterOwnedItisWest(last,now,p))){this.hall.clear();return}
    }
    const entry=p&&app.playing&&g.walking&&!stage.lens.bird&&!stage.lens.free?
      this.points.find(q=>!stage.westRooms.some(room=>room.station===q.station)&&(!this.restrictedNativeMetro||this.sourceEast?.canEnter(q.entrance)||this.sourceTapiolaH(q.entrance)||mountedNativeStreetEntry(portals,stage.scene,this.data,q.entrance))&&Math.abs(p.y-q.y)<((q.entrance==='n6901808975'||eastStation(q.station))?.18:2.1)&&Math.hypot(p.x-q.x,p.z-q.z)<4.5):undefined
    if(entry){
      const station=this.data.stations.find(s=>s.id===entry.station)!
      const arrow=this.mapLink(entry.entrance)?.towards?' ↑ ':' '
      sign.textContent=station.fi+arrow+entry.label+(entry.entrance==='n6901808975'||this.fitKeilaF&&entry.entrance===KEILA_F||this.fitAaltoB&&entry.entrance===AALTO_TIETOTIE||this.physicalDoor(entry.entrance)||eastStation(entry.station)||portals?.ownsArtwork(entry.station,entry.entrance)?' · Walk into the entrance':' · Walk in or '+(app.settings.touch?'tap to skip':'press E to skip'))
    }
    const hallOnly=!this.restrictedNativeMetro&&!entry&&p&&app.playing&&g.walking&&!stage.lens.bird&&!stage.lens.free&&
      this.marketHallOnly.find(q=>Math.abs(p.y-q.y)<2.1&&Math.hypot(p.x-q.x,p.z-q.z)<4.5)
    if(hallOnly)sign.textContent='Hakaniemi '+hallOnly.label+' · Shops only. Metro via A/B.'
    const lift=p&&atPhysical&&portals?.streetLift(p)
    this.streetPrompt(lift)
    if(!lift&&sign.disabled!==!!hallOnly)sign.disabled=!!hallOnly
    sign.hidden=(!entry&&!hallOnly&&!lift)||app.hidden
    this.pickup=entry
    if(portals&&p&&this.streetApproach&&portals.nearby(p).length){
      this.hall.clear()
      const door=previousStreet&&portals.crossing(previousStreet,p,true)
      if(door){
        if(this.restrictedNativeMetro&&door.entrance===tapiolaH){
          const index=this.service.corridors.map(pair=>pair[0].stations.findIndex(s=>s.id===door.station)).find(i=>i>=0)??-1
          if(index>=0&&previousStreet&&this.sourceTapiolaH(tapiolaH)===door&&sourceTapiolaHInward(door,previousStreet,p))
            this.begin({mode:'walk',time:g.clock,direction:0,index,entrance:tapiolaH},p,undefined,false,false,
              undefined,undefined,undefined,undefined,undefined,undefined,door)
          return
        }
        const mounted=this.restrictedNativeMetro?mountedNativeStreetEntry(portals,stage.scene,this.data,door.entrance):undefined
        if(this.restrictedNativeMetro&&mounted?.portal!==door)return
        const index=this.service.corridors.map(pair=>pair[0].stations.findIndex(s=>s.id===door.station)).find(i=>i>=0)??-1
        if(door.entrance===KEILA_G){
          // The genuine G fitted PassageWalk is not the generic mapped room.
          // Only the current measured threshold may start it in this city.
          const owned=this.mountedKeilaG(),foot=stage.city.ground.surface(p.x,p.z,p.y)
          if(index>=0&&previousStreet&&owned===door&&sourceKeilaGInward(owned,previousStreet,p,foot))
            this.begin({mode:'walk',time:g.clock,direction:0,index,entrance:KEILA_G},p,undefined,false,false,
              undefined,undefined,undefined,undefined,owned)
        }else if(index>=0)this.begin({mode:'walk',time:g.clock,direction:0,index,entrance:door.entrance},
          p,undefined,false,true)
      }
      return
    }
    if(this.restrictedNativeMetro||!entry||!p||portals?.ownsArtwork(entry.station,entry.entrance)){this.hall.clear();return}
    if(eastStation(entry.station)){
      this.hall.clear()
      // The joint doors may only admit a finite physical crossing, never
      // the stock nearest-pin approach when a specific claim is rejected.
      if(stage.localCorridor&&entry.station===HERTSI||stage.siiliJointPilot&&entry.station===SIILITIE||stage.itisCPilot&&entry.entrance===doors.C.id||stage.itisDPilot&&entry.entrance===doors.D.id)return
      if(last&&now&&g.pace>.1){
        // Exercise B's real eastbound bank first; the existing shared
        // concourse still permits choosing westbound without moving the player.
        const choices=this.eastRoutes().filter(r=>r.id===entry.entrance)
        const preferred=stage.itisBPilot&&entry.entrance===doors.B.id?0:1
        const route=choices.find(r=>r.deck===preferred&&r.station===ITAKESKUS)??choices[0]
        if(route){
          const door=isItisARoute(route)&&stage.itisAPilot?'A':isItisBRoute(route)&&stage.itisBPilot?'B':undefined
          const itis=door&&crossedStreetPortal({point:route.street,outward:route.outward,halfWidth:.97},last,now,true)?
            itisARouteDecision({
            mount:this.claimItis(door),target:{station:route.station,entrance:route.id},motion:[last,now]
          }):undefined
          const owned=itis?.kind==='normal-itis-a'||itis?.kind==='normal-itis-b'?itis.mount:undefined
          if(door&&!owned)return
          const physical=isSiiliARoute(route)&&stage.siiliAPilot
          const native=physical&&crossedStreetPortal(siiliAThreshold(),last,now,true)?siiliARouteDecision({
            mount:this.claimSiiliA(),target:{station:route.station,entrance:route.id},motion:[last,now]
          }):undefined
          const lift=isSiiliBRoute(route)&&stage.siiliBPilot
          const b=lift&&crossedStreetPortal(siiliBThreshold(),last,now,true)?this.claimSiiliB():undefined
          const liftCrossing=b&&admitsSiiliB(b,route,last,now)?b:undefined
          if(!owned&&native?.kind!=='native-siili-a'&&!liftCrossing&&(physical||lift||!approachCrossed(route,last,now)))return
          const shape=stage.city.east?.walker(route.station,route,stage.city.ground)
          if(shape&&shape.floor(owned||native?.kind==='native-siili-a'||liftCrossing?last:now,p.x,p.z)!==undefined){
            const index=this.service.routes[route.deck].stations.findIndex(s=>s.id===route.station)
            if(index>=0){
              this.begin({mode:'walk',time:g.clock,direction:route.deck,index,entrance:route.id},
                p,route,false,false,owned,
                native?.kind==='native-siili-a'?native.mount:undefined,liftCrossing)
            }
          }
        }
      }
      return
    }
    const i=this.data.stations.findIndex(s=>s.id===entry.station)
    const direction=i===this.data.stations.length-1?1:0
    if(Math.cos(p.bearing-entry.bearing)<0&&g.view==='walk')
      if(entry.entrance!=='n6901808975'&&!(this.aaltoAArt&&entry.entrance===AALTO_CAMPUS)&&!(this.keilaGArt&&entry.entrance===KEILA_G)&&!(this.fitKeilaF&&entry.entrance===KEILA_F)&&!(this.fitAaltoB&&entry.entrance===AALTO_TIETOTIE)&&entry.entrance!==AALTO_SOUTHEAST)this.hall.draw(stage.display,stage.camera,this.layout(entry,direction),!!app.settings.quality,g.clock,true,'street',this.physicalDoor(entry.entrance))
    if(entry.entrance===tapiolaH&&stage.city.tapiolaRoom){
      if(previousPhysical&&atPhysical&&g.pace>.1&&this.mountedTapiolaH()&&
         crossedStreetPortal(hApproachThreshold,previousPhysical,atPhysical,true)){
        const footing=stage.city.ground.surface(p.x,p.z,p.y)
        if(!footing.missing&&!footing.blocked&&footing.kind==='helmakuja'&&Math.abs(footing.y-p.y)<.06)
          this.begin({mode:'walk',time:g.clock,direction:0,index:i,entrance:entry.entrance},p)
      }
      return
    }
    if(this.physicalDoor(entry.entrance)){
      const crossed=entry.entrance===KEILA_A?keilaACrossed:entry.entrance===KEILA_G?keilaGCrossed:entry.entrance===KEILA_F?keilaFCrossed:entry.entrance===AALTO_SOUTHEAST?aaltoSouthCrossed:entry.entrance===AALTO_TIETOTIE?aaltoBCrossed:aaltoACrossed
      if(previousPhysical&&atPhysical&&g.pace>.1&&crossed(previousPhysical,atPhysical)){
        const footing=stage.city.ground.surface(p.x,p.z,p.y)
        if(!footing.missing&&!footing.blocked&&footing.kind!=='water'&&Math.abs(footing.y-p.y)<.06)
          this.begin({mode:'walk',time:g.clock,direction,index:i,entrance:entry.entrance},p)
      }
      return
    }
    if(entry.entrance===AALTO_SOUTHEAST||this.fitKeilaF&&entry.entrance===KEILA_F||this.fitAaltoB&&entry.entrance===AALTO_TIETOTIE||g.pace<.1)return // Detached alternate artwork cannot trigger the legacy room.
    const dx=p.x-entry.x,dz=p.z-entry.z
    const forward=-(g.velocity.x*Math.sin(entry.bearing)-g.velocity.z*Math.cos(entry.bearing))
    const outward=dx*Math.sin(entry.bearing)-dz*Math.cos(entry.bearing)
    const lateral=dx*Math.cos(entry.bearing)+dz*Math.sin(entry.bearing)
    // At Central the player can sidestep or back through the doorway.
    // Motion already establishes the crossing direction; view does not.
    const facingDoor=entry.station===kompassStation||Math.cos(p.bearing-entry.bearing)<-.4
    if(forward>.6*g.pace&&outward<=.11&&outward>-.5&&Math.abs(lateral)<.95&&facingDoor){
      this.begin({mode:'walk',time:g.clock,direction,index:direction?0:i,entrance:entry.entrance},p)
    }
  }
  private page(html:string,diagram?:Parameters<Player['pages']['metro']>[1]){
    const a=this.app
    a.input.clear()
    a.playing=false
    a.game.paused=true
    a.hud.refresh()
    this.hud.hidden=this.sign.hidden=true
    this.world?.silence()
    a.pages.metro(html,diagram)
  }
  approachStreetStart(id:string){
    if(id===tapiolaH&&this.app.stage.city.tapiola?.approach){
      const [x,y,z]=hApproachPavement
      return {x,y,z,bearing:1.32}
    }
    if(this.fitKeilaA&&id===KEILA_A)return keilaAPavement
    if(this.fitAaltoA&&id===AALTO_CAMPUS)return aaltoAPavement
    if(this.fitAaltoB&&id===AALTO_TIETOTIE)return aaltoBPavement
    if(id===AALTO_SOUTHEAST&&this.physicalDoor(id))return aaltoSouthPaving
    if(this.fitKeilaG&&id===KEILA_G)return keilaGPavement
    if(this.fitKeilaF&&id===KEILA_F)return keilaFPavement
    const r=eastPortal(this.data,id)
    if(!r)return
    const [x,y,z]=r.outside
    return {x,y,z,bearing:r.outward+Math.PI}
  }
  private claimKalaDoor(id:unknown){
    const stage=this.app.stage
    if(stage.kalaContinuePilot)return kalaOrigin(stage.scene,stage.streetAccess?.portals.atStation(kalaStreetStation)??[],id)
  }
  private kalaSaveRead(save:MetroSave){
    const stage=this.app.stage,door=this.claimKalaDoor(save.kalaA?.entrance)
    if(!door)return
    const snapshot=readKalaSnapshot(save,stage.routes,door,stage.kalaContinuePilot)
    if(snapshot)return {door,snapshot}
  }
  private claimLauttisMall(id:string|undefined,viaStreet:boolean){
    const stage=this.app.stage,doors=stage.streetAccess?.portals.atStation(lauttaBStation)??[]
    return localLauttisMallNative(cityRevision,location.hostname,location.search)&&
      lauttisMallNativeOrigin(stage.scene,doors,id,viaStreet)?doors.find(d=>d.entrance===id):undefined
  }
  private lauttisSaveRead(s:MetroSave){
    const stage=this.app.stage
    if(!stage.lauttisContinuePilot||s.kalaA!==undefined)return
    const door=this.claimLauttisMall(s.lauttis?.entrance,true)
    if(!door)return
    const snapshot=readLauttisSnapshot(s,stage.routes,door,stage.lauttisContinuePilot)
    if(snapshot)return {door,snapshot}
  }
  get cityJourney(){return this.network?.journey}
  save():MetroSave|null{
    if(this.world?.shared)return this.world.journey.checkpoint(this.app.game)
    if(this.world?.ordinaryManual)return null // No cold restore without an independently qualified lease.
    if(this.restrictedNativeMetro&&this.streetSession)return null // Preserve the last genuine street checkpoint.
    // The narrow B canary is intentionally runtime-only; never let a
    // native shaft progress save be restored in legacy isolated mode.
    // A source-selected native pilot has not yet qualified normal cold
    // Continue. Keep the last genuine outdoor save rather than store a
    // mapped legacy checkpoint which could re-enter a separate scene.
    if(this.nativeHertsi||this.nativeSiiliB||this.nativeKeilaSide||this.nativeAaltoSouth||this.nativeAaltoB||this.sourceNativeWalk||this.nativePassengerTrip||this.nativeWestboundRide)return null
    // Waiting on the original Central platform belongs to the same
    // non-restorable physical trip as riding and the destination lift.
    // Do not replace the last outdoor checkpoint with a detached room.
    if(this.nativePassengerOwners(this.nativeCentralStreet))return null
    const s=this.world?.journey.save()??null
    if(!s)return s
    if(this.app.stage.kalaContinuePilot&&s.mode==='walk'&&s.station===kalaStreetStation&&!this.kalaContinueDoor)return null
    if(this.kalaContinueDoor){
      const stage=this.app.stage,door=this.claimKalaDoor(this.kalaContinueDoor.entrance),anchor=door&&kalaAnchor(door)
      if(!door||!anchor||!this.streetSession||!this.world?.journey.kalaCheckpointFits(door))return null
      const h=stage.city.ground.surface(anchor.x,anchor.z,anchor.y)
      const kalaA=makeKalaSnapshot(s,this.app.game.save(),door,h)
      if(!kalaA)return null
      const result={...s,kalaA}
      return readKalaSnapshot(result,stage.routes,door,stage.kalaContinuePilot)?result:null
    }
    const stage=this.app.stage,door=this.lauttisMallDoor
    if(door&&stage.lauttisContinuePilot){
      const anchor=lauttisCheckpointAnchor(door)
      if(!this.streetSession||!anchor||!this.world?.journey.lauttisCheckpointFits(door))return null
      const surface=this.app.game.save()
      const ground=stage.city.ground.surface(anchor.x,anchor.z,anchor.y)
      const lauttis=makeLauttisSnapshot(s,surface,door,ground)
      if(!lauttis)return null
      const result={...s,lauttis}
      return readLauttisSnapshot(result,stage.routes,door,stage.lauttisContinuePilot)?result:null
    }
    if(this.nativeSiiliA){
      const route=eastPortal(this.data,SIILI_A,s.direction)
      if(!route||!this.streetSession)return null
      const surface=this.app.game.save(), siiliA=makeSiiliASnapshot(s,surface,route)
      if(!siiliA)return null
      const result={...s,siiliA}
      return this.siiliASaveRead(result)?result:null
    }
    if(!s||!this.nativeItis)return s
    // Do not write a B, C or D local proof as a legacy or A checkpoint.
    if(this.nativeItis.door!=='A')return null
    const route=eastPortal(this.data,doors.A.id,s.direction)
    if(!route||!this.streetSession)return null
    const surface=this.app.game.save(), itisA=makeItisASnapshot(s,surface,route)
    if(!itisA)return null
    const result={...s,itisA}
    return this.itisASaveRead(result)?result:null
  }
  private eastRestore(save:MetroSave){
    const snap=readEastCheckpoint(save.eastAccess),atlas=eastAccess(this.data)
    const route=snap&&eastPortal(this.data,snap.entrance,snap.deck)
    const p=save.person
    if(!snap||!atlas||snap.asset!==atlas.pack||!route||route.station!==save.station||
       snap.deck!==save.direction||save.mode!=='walk'||!!snap.liftAt!==!!route.lift||
       !fitsEastLeg(route,[p.x,p.y,p.z],snap.leg))return
    return {snap,route}
  }
  private preparePosition(w:Underground){
    const j=w.journey,t=j.train
    if(t)return this.app.stage.prepareEmergence((t.path??j.route).pose(t.s))
    const {x,z,bearing}=j.person
    return this.app.stage.prepareEmergence({x,z,tx:Math.sin(bearing),tz:-Math.cos(bearing)})
  }
  async continueJourney(save:MetroSave,practice=false){
    if(this.network){
      if(practice||this.world||!this.network.journey.hasRoom(save.station))return false
      if(save.eastAccess||save.itisA||save.siiliA||save.kalaA||save.lauttis)return false
      if(save.surface&&(!isSessionSave(save.surface,this.app.stage.routes)||save.surface.mode!=='walk'||save.surface.time!==save.time))return false
      if(!this.network.journey.restore(save,true))return false
      try{
        await this.preparePosition(this.network)
      }catch(error){
        this.network.journey.leaveControl()
        throw error
      }
      this.occupy(this.network,false,save.surface)
      return true
    }
    const preview=save.eastAccess||save.itisA||save.siiliA||save.kalaA||save.lauttis
    return (!preview||await this.prepareEastRestore(save))&&this.restore(save,practice)
  }
  async prepareEastRestore(save:MetroSave){
    if((this.app.stage.localCorridor||this.sourceEast?.selected.hertsi)&&save.mode==='walk'&&save.station===HERTSI)return false
    if(save.kalaA!==undefined&&save.lauttis!==undefined)return false
    if(save.kalaA){
      const native=this.kalaSaveRead(save)
      if(!native)return false
      const {x,z,bearing}=native.snapshot.surface.point
      await this.app.stage.prepareEmergence({x,z,tx:Math.sin(bearing),tz:-Math.cos(bearing)})
      return true
    }
    if(save.lauttis){
      const native=this.lauttisSaveRead(save)
      if(!native)return false
      const {x,z,bearing}=native.snapshot.surface.point
      await this.app.stage.prepareEmergence({x,z,tx:Math.sin(bearing),tz:-Math.cos(bearing)})
      return true
    }
    if(save.itisA||save.siiliA){
      const native=save.itisA?this.itisASaveRead(save):this.siiliASaveRead(save)
      if(!native||save.eastAccess&&!this.eastRestore(save))return false
      const {x,z,bearing}=native.surface.point
      await this.app.stage.prepareEmergence({x,z,tx:Math.sin(bearing),tz:-Math.cos(bearing)})
      return true
    }
    if(!this.eastRestore(save))return false
    const {x,z,bearing}=save.person
    // A cold title view streams the bridge, not the saved hall's apron.
    // Load the genuine city footing first; restore still checks the exact
    // level/floor and never substitutes the nearest walkable point.
    await this.app.stage.city.prepare({x,z,tx:Math.sin(bearing),tz:-Math.cos(bearing)})
    return true
  }
  restartPlan(save:MetroSave){
    if(!this.separateCabPractice)return
    const direction=save.direction,route=this.defaultService.routes[direction]
    const index=route.stations.findIndex(s=>s.id===save.station)
    if(index<0)return
    const kind=route.runs.find(r=>r.id===save.train?.runId)?.trip.line
    const choices=this.app.pages.finder.directions.flatMap(d=>d.metro?.id===direction?[d.metro]:[])
    const line=choices.find(l=>l.line===kind)??choices[0]
    if(!line)return
    const station=route.stations[index]
    return {line,index,time:save.time,name:station.fi}
  }
  restore(save:MetroSave,practice=false){
    if(this.network)return false
    if(this.restrictedNativeMetro&&!practice&&save.mode==='walk')return false
    if((this.app.stage.localCorridor||this.sourceEast?.selected.hertsi)&&save.mode==='walk'&&save.station===HERTSI)return false
    this.resumeIssue=undefined
    if(practice&&!this.separateCabPractice)return false
    const service=practice?this.cabService():this.defaultService
    if(this.world&&(this.separateCabPractice||this.world.journey.service!==service))return false
    // Check the timetable/dispatch before creating or showing a world.
    if(this.separateCabPractice&&(this.resumeIssue=metroResumeIssue(save,service)))return false
    const a=this.app
    const east=save.eastAccess?this.eastRestore(save):undefined
    if(save.eastAccess&&!east)return false
    const siili=save.siiliA?this.siiliASaveRead(save):undefined
    const itis=save.itisA?this.itisASaveRead(save):undefined
    if(save.siiliA&&save.itisA||save.siiliA&&!siili||save.itisA&&!itis)return false
    const native=siili??itis
    if(save.kalaA!==undefined&&save.lauttis!==undefined)return false
    const fresh=!this.world,kala=save.kalaA?this.kalaSaveRead(save):undefined
    if(save.kalaA&&(!fresh||!kala||practice))return false
    const lauttis=save.lauttis?this.lauttisSaveRead(save):undefined
    if(save.lauttis&&(!fresh||!lauttis||practice))return false
    this.rate=1
    const stage=a.stage
    a.input.clear()
    stage.sound.resetSpeech()
    stage.sound.menu()?.catch(()=>{})
    const ctx=stage.sound.context()??undefined
    if(ctx)a.score.attach(ctx)
    a.score.scene(false)
    this.world??=underground(this.data,service,a.settings,ctx,this.caption,Math.floor(Math.random()*0x1000000),stage)
    const j=this.world.journey
    if(!j.restore(save,this.separateCabPractice||!!this.data.easternBranch)){if(fresh)this.end();return false}
    if(east){
      const {snap}=east,route=siili?siiliASignedRoute(east.route,snap.inbound):east.route
      const shape=(native?stage.city.east:this.world.east)?.walker(route.station,route,stage.city.ground,!!siili)
      const siiliMouth=siili?this.siiliAMouth():undefined,itisMouth=itis?this.itisAMouth():undefined
      if(siili&&!siiliMouth||itis&&!itisMouth){if(fresh)this.end();return false}
      const walk=shape&&EastWalk.restore(route,shape,snap,j.person,siiliMouth?siiliAExitGate(siiliMouth.threshold):itisMouth&&itisAExitGate(itisMouth.threshold),siili?fitsSiiliAStageLeg:undefined)
      if(!walk){if(fresh)this.end();return false}
      j.eastWalk=walk
      if(walk.lift)this.eastLift=walk.lift
    }
    if(native){
      const {x,y,z}=native.surface.point, atlas=stage.city.east
      // Only a cold restore reconstructs the normal session, under the
      // ordinary loading UI, from its exact measured exterior anchor.
      atlas?.visible({x,y,z})
      const itisOwner=itis?this.claimItis('A'):undefined,siiliOwner=siili?this.claimSiiliA():undefined
      const h=stage.city.ground.surface(x,z,y)
      if(!itisOwner&&!siiliOwner||h.kind!=='metro-access'||h.blocked||h.missing||Math.abs(h.y-y)>.025){
        if(fresh)this.end()
        return false
      }
      stage.emerge(native.surface)
      if(!a.game.shareWalk(save.time,j.person,j.walkVelocity)){if(fresh)this.end();return false}
      this.nativeItis=itisOwner
      this.nativeSiiliA=siiliOwner
      if(stage.siiliJointPilot&&siiliOwner){
        const route=eastPortal(this.data,SIILI_A,save.direction)
        if(!isSiiliARoute(route)){if(fresh)this.end();return false}
        this.siiliJointOwner={kind:'A',route,mount:siiliOwner}
      }
      this.streetSession=true
    }
    if(kala){
      const {x,y,z}=kala.snapshot.surface.point,p=save.person,q=j.person
      if(!j.kalaCheckpointFits(kala.door)||!kalaGroundMatches(y,stage.city.ground.surface(x,z,y))||
        q.x!==p.x||q.y!==p.y||q.z!==p.z||q.bearing!==p.bearing||q.pitch!==p.pitch){
        this.end();return false
      }
      stage.emerge(kala.snapshot.surface)
      if(!a.game.shareWalk(save.time,j.person,j.walkVelocity)){this.end();return false}
      this.kalaContinueDoor=kala.door
      this.streetSession=true
    }
    if(lauttis){
      const {x,y,z}=lauttis.snapshot.surface.point,p=save.person
      const h=stage.city.ground.surface(x,z,y)
      if(!j.lauttisCheckpointFits(lauttis.door)||h.blocked||h.missing||h.kind==='water'||Math.abs(h.y-y)>.025||
        j.person.x!==p.x||j.person.y!==p.y||j.person.z!==p.z||j.person.bearing!==p.bearing||j.person.pitch!==p.pitch){
        this.end();return false
      }
      stage.emerge(lauttis.snapshot.surface)
      if(!a.game.shareWalk(save.time,j.person,j.walkVelocity)){this.end();return false}
      this.lauttisMallDoor=lauttis.door
      this.nativeLauttaB=this.streetSession=true
    }
    this.world.reset()
    this.resume(false)
    return true
  }
  launch(start:MetroStart){
    if(this.restrictedNativeMetro&&start.mode==='walk'){
      tell('Start Explore on a street or choose an open Metro entrance on the map.')
      return
    }
    const a=this.app
    if(a.loading)return
    if(!this.world)a.save()
    void a.loadJourney('Preparing your Metro journey',async()=>{
      if(this.network){
        this.network.journey.start(start)
        await this.preparePosition(this.network)
        this.occupy(this.network,false)
        this.frame(performance.now(),0)
        return
      }
      const fresh=!this.world&&a.game.mode==='menu'
      this.begin(start,undefined,undefined,this.separateCabPractice&&start.mode==='drive')
      if(fresh&&start.mode==='drive')this.world?.prepareOrdinaryManual(start)
      this.frame(performance.now(),0)
    })
  }
  begin(start:MetroStart,walker?:{x:number;y:number;z:number;bearing:number;pitch:number},east?:AccessRoute,practice=false,viaStreet=false,nativeItis?:MetroClient['nativeItis'],nativeSiiliA?:MetroClient['nativeSiiliA'],nativeSiiliB?:SiiliBMount,siiliJointOwner?:SiiliJointOwner,keilaGOrigin?:StreetPortal,hertsi?:LocalHertsiWalkLeaf,tapiolaOrigin?:StreetPortal){
    // Only the G threshold dispatcher may supply the live mounted origin.
    // Standalone platform/menu, private QA and other doors retain old behavior.
    const fromOwnedKeilaG=!!this.sourceKeilaG&&start.entrance===KEILA_G
    const fromSourceHelma=this.restrictedNativeMetro&&start.entrance===tapiolaH
    if(fromSourceHelma&&(!walker||!tapiolaOrigin||tapiolaOrigin!==this.sourceTapiolaH(start.entrance)||
       viaStreet||east||practice||start.mode!=='walk'||start.direction!==0))return
    if(fromOwnedKeilaG&&(!keilaGOrigin||keilaGOrigin!==this.mountedKeilaG()||!walker||viaStreet||east||practice||start.mode!=='walk'||start.direction!==0))return
    const fromSouth=start.entrance===AALTO_SOUTHEAST,fromF=this.fitKeilaF&&start.entrance===KEILA_F
    const fromB=this.fitAaltoB&&start.entrance===AALTO_TIETOTIE
    if((fromSouth||fromF||fromB)&&(start.mode!=='walk'||!walker||viaStreet||east||!this.physicalDoor(start.entrance!)))return
    const station=start.entrance&&this.data.vuosaariDirections?
      this.data.stations.find(s=>s.entrances.some(e=>e.id===start.entrance)):
      this.defaultService.forLine(start.line)[start.direction].stations[start.index]
    // Native scope only admits the real signed street crossing. Do not
    // manufacture a Herttoniemi walk from a planner pin or a legacy save.
    if(hertsi?(!walker||this.world||!hertsi.active()||!this.mountedHertsi()?.leaves.includes(hertsi)||
       start.mode!=='walk'||viaStreet||practice||nativeItis||nativeSiiliA||nativeSiiliB||siiliJointOwner||keilaGOrigin||
       station?.id!==HERTSI||east!==hertsi.route||
       start.entrance!==hertsi.route.id||start.direction!==hertsi.route.deck):
       (this.app.stage.localCorridor||this.sourceEast?.selected.hertsi)&&start.mode==='walk'&&station?.id===HERTSI)return
    const door=station&&start.entrance&&this.data.stations.find(s=>s.id===station.id)?.entrances.find(e=>e.id===start.entrance)
    if(station&&start.entrance&&hakaniemiAccess(this.data.week,station.id,start.entrance,door?door.label:undefined)!=='platform'){
      tell('No Metro access from the market-side hall. Use A or B.')
      return
    }
    if(practice&&(!this.separateCabPractice||start.mode!=='drive')||
       this.separateCabPractice&&start.mode==='drive'&&!practice){
      tell('Choose Drive from the main menu to start Metro Cab Practice.')
      return
    }
    const service=practice?this.cabService():this.defaultService
    if(this.world&&this.world.journey.service!==service){
      tell('Return to the main menu before changing Metro journeys.')
      return
    }
    const a=this.app
    if(!this.world)a.save()
    this.rate=1
    const stage=a.stage
    if(!walker)a.input.clear()
    stage.sound.resetSpeech()
    stage.sound.menu()?.catch(()=>{})
    const ctx=stage.sound.context()??undefined
    if(ctx)a.score.attach(ctx)
    a.score.scene(false)
    const openNativeB=!!walker&&fromB&&this.physicalDoor(AALTO_TIETOTIE)
    const openNativeA=!!walker&&!!this.aaltoAArt&&(start.entrance===AALTO_CAMPUS||fromSouth)
    this.world??=underground(this.data,service,a.settings,ctx,this.caption,Math.floor(Math.random()*0x1000000),stage,openNativeA,openNativeB,hertsi,!!this.sourceEast&&!!(nativeItis||nativeSiiliA||nativeSiiliB))
    const j=this.world.journey
    j.start(fromSouth?{...start,entrance:AALTO_CAMPUS}:start,
      walker&&viaStreet?{person:walker,velocity:stage.game.velocity}:undefined)
    this.nativeHertsi=hertsi
    this.nativeItis=nativeItis
    const peer=(stage.itisWestSharedPilot||this.sourceEast?.itisWest())&&(nativeItis?.door==='A'||nativeItis?.door==='B')&&
      this.claimItis(nativeItis.door==='A'?'B':'A')
    this.itisWestShared=nativeItis&&peer?itisWestConnection(nativeItis,peer):undefined
    this.itisDInHall=false
    this.nativeSiiliA=nativeSiiliA
    this.nativeSiiliB=nativeSiiliB
    this.siiliJointOwner=siiliJointOwner
    const retainPhysical=!!walker&&!!start.entrance&&this.physicalDoor(start.entrance)
    this.kalaContinueDoor=walker&&viaStreet?this.claimKalaDoor(start.entrance):undefined
    // The local extension returns the walker to the through timetable.
    // It has no public native passenger receiver or shared Stage renderer.
    const localThrough=viaStreet&&stage.westRooms.some(room=>room.station===station?.id&&j.mappedWalk===room.walk)
    this.streetSession=viaStreet&&!localThrough||!!nativeItis||!!hertsi||this.nativeSiiliStage||retainPhysical
    this.nativeKamppiFromD=viaStreet&&atNarinkka(start.entrance)&&stage.kamppiEastNativeDepth
    this.nativeAaltoB=openNativeB&&retainPhysical
    this.nativeAaltoA=openNativeA&&retainPhysical
    this.nativeAaltoSouth=this.nativeAaltoA&&fromSouth
    const centralDoors=stage.centralStreet?.doors??[]
    const railwayOrigin=walker&&centralRailwayNativeOrigin(stage.scene,centralDoors,start.entrance,viaStreet)
    const railwayPublic=railwayOrigin&&centralDoors.filter(d=>d.label==='J').every(d=>
      ownsNativeStreetRenderer(stage.centralStreet?.portals,stage.scene,this.data,d,'central-railway-depth'))
    const compassOrigin=walker&&centralCompassNativeOrigin(stage.scene,centralDoors,start.entrance,viaStreet)
    // The only currently proved Compass origin is the actual A approach.
    // B remains a separate real exit; walking in through B never claims A.
    const compassPublic=compassOrigin&&ownsNativeStreetRenderer(stage.centralStreet?.portals,stage.scene,this.data,
      compassOrigin,'central-west-depth')
    // Q is the exact archived local approach only. It has no source-selected
    // public renderer grant; A and J retain their separate ownership checks.
    const qOrigin=walker&&localCentralQNativeDepth(cityRevision,location)?
      centralQNativeOrigin(stage.scene,centralDoors,start.entrance,viaStreet):undefined
    const localCentral=walker?stage.localCorridor?.central(start.entrance,viaStreet):undefined
    const publicCentral=walker&&sourceCentralOrigin(stage.centralStreet?.portals,stage.scene,this.data,start.entrance,viaStreet)
    this.nativeCentralStreet=localCentral??publicCentral??qOrigin??(compassOrigin&&(compassPublic||localCentralCompassNativeDepth(cityRevision,location))
      ?compassOrigin:undefined)??(railwayOrigin&&(railwayPublic||localCentralRailwayNativeDepth(cityRevision,location))
      ?railwayOrigin:undefined)
    this.nativeKeilaG=retainPhysical&&start.entrance===KEILA_G
    this.nativeKeilaF=retainPhysical&&start.entrance===KEILA_F
    this.nativeTapiolaH=retainPhysical&&start.entrance===tapiolaH&&!!this.mountedTapiolaH()
    const lauttaDoors=stage.streetAccess?.portals.atStation(lauttaBStation)??[]
    const registry=stage.streetAccess?.portals
    const sourceLauttis=walker&&sourceLauttisWestOrigin(registry,stage.scene,this.data,start.entrance,viaStreet)
    const sourceKala=walker&&(stage.localCorridor?.kala(start.entrance,viaStreet)??sourceKalaOrigin(registry,stage.scene,this.data,start.entrance,viaStreet))
    const nativeKulo=walker&&viaStreet&&start.entrance===stage.kulosaariNative?.entrance&&
      stage.kulosaariNative?.group.parent===stage.scene&&registry?.atStation("1000108").includes(stage.kulosaariNative)
    const sornA=walker&&viaStreet&&mountedSourceSornainenA(registry,stage.scene,this.data)?.doors.some(d=>d.entrance===start.entrance)
    this.sourceNativeWalk=sornA?'sornainen-a':sourceLauttis?'lauttis-west':sourceKala?'kala-a':nativeKulo?'kulosaari-a':undefined
    this.nativeWestboundRoom=registry&&stage.localCorridor&&nativeKulo&&stage.kulosaariNative?
      bindKulosaariWestPassengerStudy({registry,scene:stage.scene,data:this.data},service,stage.kulosaariNative):
      localM1ReturnStudy&&location.hostname==='127.0.0.1'&&!location.search&&registry&&
      sourceKala?.entrance===kalaNorthA?bindNativePassengerRoomStudy({registry,scene:stage.scene,data:this.data},service,1,sourceKala):undefined
    this.nativeWestboundRide=undefined;this.kalaReboardScope=false
    this.lauttisMallDoor=walker?this.claimLauttisMall(start.entrance,viaStreet):undefined
    // The both-shafts fixture is not a second authority for ordinary
    // West or for the one certified cold mall checkpoint. Its three
    // leaves must independently retain the old shared mount contract.
    this.nativeLauttaB=!!walker&&(stage.lauttisJointPilot
      ?lauttisJointNativeOrigin(stage.scene,lauttaDoors,start.entrance,viaStreet)
      :!!sourceLauttis||!!this.lauttisMallDoor||lauttaBNativeOrigin(stage.scene,
        lauttaDoors.find(d=>d.entrance===start.entrance),viaStreet))
    this.streetExit=undefined
    this.nativePassengerTrip=undefined
    if(walker&&east&&!viaStreet){
      const path=nativeSiiliA?siiliASignedRoute(east,true):nativeSiiliB?siiliBNativeRoute(east):east
      const nativeEast=this.nativeSiiliStage||nativeItis||hertsi
      const shape=hertsi?.shape??(nativeEast?stage.city.east:this.world.east)?.walker(path.station,path,stage.city.ground,!!nativeSiiliA)
      if(nativeEast)j.setWalkVelocity(stage.game.velocity)
      if(!shape)throw Error('Missing reviewed east walk geometry')
      if(east.lift)this.eastLift??=siiliLiftMotion(siiliStudyLevels)
      Object.assign(j.person,walker)
      j.eastWalk=new EastWalk(path,true,shape,path.lift?this.eastLift:undefined,undefined,
        nativeSiiliA?siiliAExitGate(nativeSiiliA.portal.threshold):nativeSiiliB?siiliBExitGate(nativeSiiliB.portal.threshold):
        hertsi?.exitGate??(nativeItis&&itisAExitGate(nativeItis.portal.threshold)),
        nativeSiiliA?fitsSiiliAStageLeg:nativeSiiliB?fitsSiiliBStageLeg:
          this.itisWestShared?.fit??(nativeItis?.door==='B'?fitsItisWestLeg:nativeItis?.door==='C'?fitsItisCLeg:nativeItis?.door==='D'?fitsItisDLeg:undefined))
      if(nativeEast)j.eastWalk.adoptWalkVelocity(stage.game.velocity)
      this.eastPrepare=undefined
    }else if(walker&&!viaStreet&&(fromOwnedKeilaG||fromSourceHelma||this.pickup)){
      Object.assign(j.person,walker)
      if(fromOwnedKeilaG||this.nativeTapiolaH)j.setWalkVelocity(stage.game.velocity)
      this.passageAt(fromOwnedKeilaG||fromSourceHelma?this.points.find(p=>p.entrance===start.entrance)!:this.pickup!,true)
    }
    this.world.reset()
    this.resume(!!walker)
  }
  private layout(point:Point,deck:0|1){
    if(this.path?.point===point&&this.path.deck===deck)return this.path.route
    const station=this.data.stations.find(s=>s.id===point.station)!
    const route=point.entrance===AALTO_SOUTHEAST?
      fitAaltoSouthPassage(passage(station,this.points.find(p=>p.entrance===AALTO_CAMPUS)!,deck,this.fitKeilaA,this.fitKeilaG,this.fitKeilaF)).route:
      passage(station,point,deck,this.fitKeilaA,this.fitKeilaG,this.fitKeilaF)
    this.path={point,deck,route}
    return route
  }
  private passageAt(point:Point,inbound:boolean){
    const j=this.world!.journey
    const path=this.layout(point,j.direction)
    const branch=point.station===kompassStation?(id:string)=>{
      const door=this.points.find(e=>e.entrance===id&&e.station===point.station)
      return door&&this.layout(door,j.direction)
    }:undefined
    j.access=new PassageWalk(path,point.entrance,inbound,j.person,branch,
      this.streetSession&&this.physicalDoor(point.entrance),this.nativeKeilaF?KEILA_F:undefined)
    this.preparing=this.ready=inbound?j.access:undefined
    this.preparingEntrance=inbound?point.entrance:undefined
    this.refresh=0
  }
  private stepAccess(x:number,z:number,y?:number){
    const j=this.world!.journey,p=j.person,walk=j.access
    // Even if a separately authored sibling later shares the station,
    // the source-owned G passage never delegates to generic hall contacts.
    if(j.mappedWalk&&!this.nativeKeilaG){
      this.stepStreet([x,y??p.y,z])
      return
    }
    if(j.eastWalk){
      this.stepEast(j.eastWalk,[x,y??p.y,z])
      return
    }
    if(!walk){
      if(this.nativeHertsi){
        if(Math.hypot(p.x-x,p.z-z)>.00001)this.eastExit(this.nativeHertsi.route,x,z)
        return
      }
      if(this.siiliJointOwner){
        const s=this.app.stage,atlas=this.siiliJointAtlas,owner=this.siiliJointOwner
        const origin=atlas&&siiliJointReturn(atlas,owner,[x,y??p.y,z],[p.x,p.y,p.z],j.direction,
          (dir,foot)=>s.city.east?.platform(SIILITIE,dir,foot)===true)
        if(origin)this.eastExit(origin,x,z)
        return
      }
      if(this.nativeItis){
        // The bank has a shared landing but the active pilot may never
        // fall through to a legacy exit (separate world) on that account.
        const origin=eastPortal(this.data,doors[this.nativeItis.door].id,j.direction)
        if(origin&&Math.hypot(p.x-x,p.z-z)>.00001)this.eastExit(origin,x,z)
        return
      }
      if(this.nativeSiiliStage){
        // The lift and escalators share the original island. Each pilot
        // still owns only its own physical return corridor.
        const origin=eastPortal(this.data,this.nativeSiiliA?SIILI_A:SIILI_B,j.direction)
        if(origin&&Math.hypot(p.x-x,p.z-z)>.00001)this.eastExit(origin,x,z)
        return
      }
      const nativeDoor=this.nativeAaltoB?AALTO_TIETOTIE:this.nativeKeilaDoor
      const gate=nativeDoor?j.station.entrances.find(e=>e.id===nativeDoor):j.nearestExit()
      const physicalDistance=gate&&nativeDoor?Math.hypot(p.x-gate.landing[0],p.z-gate.landing[2]):j.exitDistance()
      if(!gate||physicalDistance>1.1||this.nativeAaltoA&&gate.id!==AALTO_CAMPUS)return
      const [ex,,ez]=gate.landing
      if(Math.hypot(p.x-x,p.z-z)<.00001)return
      const point=this.points.find(e=>e.entrance===(this.nativeAaltoSouth?AALTO_SOUTHEAST:gate.id))!
      if(eastStation(point.station)){
        const route=eastPortal(this.data,point.entrance,j.direction)
        if(route&&Math.hypot(p.x-route.landing[0],p.z-route.landing[2])<.20)
          this.eastExit(route,x,z)
        return
      }
      const layout=this.layout(point,j.direction)
      const facing=layout.sample(layout.length).bearing+Math.PI
      const outward=(p.x-ex)*Math.sin(facing)-(p.z-ez)*Math.cos(facing)
      const cross=(p.x-ex)*Math.cos(facing)+(p.z-ez)*Math.sin(facing)
      const along=(p.x-x)*Math.sin(facing)-(p.z-z)*Math.cos(facing)
      if((point.station===kompassStation||Math.cos(p.bearing-facing)>.55)&&
         along>0&&outward>=-.12&&outward<.5&&Math.abs(cross)<.95)
        this.passageAt(point,false)
      return
    }
    if(walk.reached==='platform'){
      j.access=undefined
      this.preparing=this.ready=undefined
      this.refresh=0
      return
    }
    // The unqualified north/sibling exits stay outside the F pilot without
    // committing a terminal walk state or starting a background street load.
    if(this.nativeKeilaF&&walk.exitEntrance!==KEILA_F)return
    const a=this.app,e=this.points.find(e=>e.entrance===walk.exitEntrance)!
    if(this.nativeTapiolaH){
      if(e.entrance!==tapiolaH||walk.reached!=='street'||!this.mountedTapiolaH())return
      const footing=a.stage.city.ground.surface(p.x,p.z,p.y)
      if(footing.missing||footing.blocked||footing.kind!=='helmakuja'||Math.abs(footing.y-p.y)>.12||
         !a.game.shareWalk(j.clock,p,j.walkVelocity))return
      this.end(true);a.play(true);a.save()
      return
    }
    if((walk.s<28||walk.reached==='street')&&(this.preparing!==walk||this.preparingEntrance!==e.entrance)){
      this.preparing=walk
      this.preparingEntrance=e.entrance
      this.ready=undefined
      void a.stage.prepareEmergence(e).then(()=>{
        if(j.access===walk&&this.preparingEntrance===e.entrance&&walk.exitEntrance===e.entrance)this.ready=walk
      },()=>{
        if(j.access!==walk||this.preparingEntrance!==e.entrance||walk.exitEntrance!==e.entrance)return
        this.preparing=undefined
        tell('Waiting for the street to load.')
      })
    }
    if(walk.reached==='street'&&this.ready===walk&&this.preparingEntrance===e.entrance){
      if(this.nativeKeilaDoor&&(e.entrance!==this.nativeKeilaDoor||this.nativeKeilaG&&this.sourceKeilaG&&!this.mountedKeilaG()))return // Only the audited G mouth can hand back the native city.
      if(this.nativeAaltoSouth&&e.entrance!==AALTO_SOUTHEAST||this.nativeAaltoB&&e.entrance!==AALTO_TIETOTIE)return
      const time=j.clock
      // Prefer the actual footprint if it is supported by the loaded street.
      // An unreviewed route can still have a synthetic street endpoint; don't
      // place a player inside a wall merely to preserve a projected offset.
      const retainPhysical=this.streetSession&&this.physicalDoor(e.entrance)
      const ground=(e.station===kompassStation||retainPhysical)?a.stage.city.ground.surface(p.x,p.z,p.y):undefined
      const exact=ground&&!ground.blocked&&!ground.missing&&ground.kind!=='water'&&Math.abs(ground.y-p.y)<=.12
      if(retainPhysical){
        // No emerge/start fallback: that would restart the live world and
        // could place the walker inside the original packed wall.
        if(!exact||!a.game.shareWalk(time,p,j.walkVelocity))return
        this.end(true)
      }else{
        const point=exact?{x:p.x,y:ground.y,z:p.z}:e
        this.end(true)
        a.stage.emerge({mode:'walk',key:e.key,time,point:{...point,bearing:p.bearing,pitch:p.pitch}})
      }
      a.play(true)
      a.save()
    }
  }
  private stepStreet(from:XYZ){
    const a=this.app,portals=a.stage.streetAccess?.portals,j=this.world?.journey
    const west=a.stage.westRooms.find(room=>room.station===j?.station.id)
    if(j&&west&&west.crossing(from,j.person,false)){
      const p=j.person,ground=a.stage.city.ground.surface(p.x,p.z,p.y)
      if(ground.blocked||ground.missing||Math.abs(ground.y-p.y)>.15)return
      if(!a.game.shareWalk(j.clock,p,j.walkVelocity)){
        a.stage.emerge({mode:'walk',key:a.game.key,time:j.clock,point:{...p}})
        a.game.shareWalk(j.clock,p,j.walkVelocity)
      }
      this.end(true)
      a.play(true)
      return
    }
    if(!portals||!j)return
    const p=j.person,near=portals.nearby(p).filter(d=>d.station===j.station.id)
    if(!near.length){this.streetExit=undefined;return}
    const outward=portals.crossing(from,p,false,j.station.id),inward=portals.crossing(from,p,true,j.station.id)
    const door=outward??near.find(d=>d.entrance===this.streetExit?.entrance)??(near.length===1?near[0]:undefined)
    if(!door||!nearStreetPortal(door.threshold,p))return
    const e=this.points.find(q=>q.entrance===door.entrance&&q.station===j.station.id)
    if(!e)return
    if(this.streetExit?.entrance!==door.entrance){
      const claim=this.streetExit={entrance:door.entrance,ready:this.streetSession,crossed:false}
      if(!claim.ready)void a.stage.prepareEmergence({...e,tx:Math.sin(e.bearing),tz:-Math.cos(e.bearing)}).then(()=>{
        if(this.streetExit===claim&&this.world?.journey===j)claim.ready=true
      },()=>{if(this.streetExit===claim)this.streetExit=undefined})
    }
    const claim=this.streetExit
    if(outward===door)claim.crossed=true
    if(inward===door)claim.crossed=false
    if(!claim.ready||!claim.crossed)return
    const ground=a.stage.city.ground.surface(p.x,p.z,p.y)
    if(ground.missing||ground.blocked||ground.kind==='water'||Math.abs(ground.y-p.y)>.15)return
    const keep=this.streetSession
    const carried=keep&&a.game.shareWalk(j.clock,p,j.walkVelocity)
    if(this.restrictedNativeMetro&&!carried)return
    if((this.nativeLauttaB||this.kalaContinueDoor||this.sourceNativeWalk||this.nativePassengerTrip)&&!carried)return
    this.end(true)
    if(!carried)a.stage.emerge({mode:'walk',key:e.key,time:j.clock,point:{...p,y:ground.y}})
    a.play(true)
    a.save()
  }
  private eastExit(route:AccessRoute,prevX?:number,prevZ?:number){
    const w=this.world!,j=w.journey,stage=this.app.stage
    const nativeSiili=!!this.nativeSiiliA&&isSiiliARoute(route), lift=this.nativeSiiliB
    const hertsi=this.nativeHertsi
    if(hertsi&&(!hertsi.active()||route!==hertsi.route||prevX===undefined||prevZ===undefined))return false
    const owner=this.nativeItis
    const nativeItis=!!owner&&route.station===ITAKESKUS&&route.id===doors[owner.door].id
    if(owner&&!nativeItis)return false
    const qualifyingB=lift&&activeSiiliB(lift)&&isSiiliBRoute(route)?lift:undefined
    if(this.nativeSiiliStage&&!nativeSiili&&!qualifyingB)return false
    const path=nativeSiili?siiliASignedRoute(route,false):qualifyingB?siiliBNativeRoute(route):route
    const s=hertsi?.shape??(nativeItis||nativeSiili||qualifyingB?stage.city.east:w.east)?.walker(path.station,path,stage.city.ground,nativeSiili)
    const p=j.person,leg=path.legs.at(-1)!
    const [x,,z]=leg.at(-2)!,[tx,,tz]=route.landing
    const ux=x-tx,uz=z-tz
    if(!s||Math.hypot(p.x-tx,p.z-tz)>.23||Math.abs(p.y-route.landing[1])>.10||
       prevX!==undefined&&prevZ!==undefined&&(p.x-prevX)*ux+(p.z-prevZ)*uz<=0)return false
    if(s.floor([p.x,p.y,p.z],p.x,p.z)===undefined)return false
    if(route.lift)this.eastLift??=siiliLiftMotion(siiliStudyLevels)
    // Keep this exact person and view. No teleport to a disconnected island.
    j.eastWalk=new EastWalk(path,false,s,path.lift?this.eastLift:undefined,undefined,
      nativeSiili&&this.nativeSiiliA?siiliAExitGate(this.nativeSiiliA.portal.threshold):qualifyingB?siiliBExitGate(qualifyingB.portal.threshold):
      hertsi?.exitGate??(nativeItis&&this.nativeItis?itisAExitGate(this.nativeItis.portal.threshold):undefined),
      nativeSiili?fitsSiiliAStageLeg:qualifyingB?fitsSiiliBStageLeg:
      this.itisWestShared?.fit??(owner?.door==='B'?fitsItisWestLeg:owner?.door==='C'?fitsItisCLeg:owner?.door==='D'?fitsItisDLeg:undefined))
    if(hertsi||nativeItis||nativeSiili||qualifyingB)j.eastWalk.adoptWalkVelocity(j.walkVelocity)
    this.eastPrepare=undefined;this.refresh=0
    return true
  }
  private stepEast(walk:EastWalk,previous:XYZ){
    const j=this.world!.journey,p=j.person,a=this.app
    const hertsi=this.nativeHertsi
    if(hertsi){
      if(!this.streetSession||!hertsi.active()||walk.route!==hertsi.route||j.station.id!==HERTSI){
        walk.finished=undefined
        return
      }
      if(walk.finished==='platform'&&!hertsi.platform([p.x,p.y,p.z])){walk.finished=undefined;return}
      if(walk.finished==='street'){
        if(!hertsi.returns(previous,[p.x,p.y,p.z])||!a.game.shareWalk(j.clock,p,j.walkVelocity)){
          walk.finished=undefined;return
        }
        this.end(true);a.play(true);a.save()
        return
      }
    }
    if(this.nativeItis?.door==='D'){
      const inside=this.nativeItis.inner
      if(!inside||walk.route.id!==doors.D.id||walk.route.deck!==0){
        walk.finished=undefined;return
      }
      this.itisDInHall=stepItisDInner(inside.threshold,walk.shape,previous,[p.x,p.y,p.z],this.itisDInHall)
      // Inner completion can only follow the second physical leaf. Early
      // return to the street from the vestibule remains allowed.
      if(walk.finished==='platform'&&!this.itisDInHall||walk.finished==='street'&&this.itisDInHall){
        walk.finished=undefined;return
      }
    }
    const joint=this.siiliJointOwner
    if(joint){
      const atlas=this.siiliJointAtlas
      if(!atlas||!siiliJointMounted(atlas,joint)||walk.route.id!==joint.route.id||walk.route.deck!==joint.route.deck){
        walk.finished=undefined
        return
      }
    }
    if(walk.finished==='platform'){
      if(this.nativeItis){
        const atlas=a.stage.city.east, at:XYZ=[p.x,p.y,p.z]
        const deck=observedItisADeck(at,(dir,q)=>!!atlas?.platform(ITAKESKUS,dir,q))
        if(deck===undefined||deck!==walk.route.deck){walk.finished=undefined;return}
        j.direction=deck
      }
      if(this.nativeSiiliStage){
        const atlas=a.stage.city.east, at:XYZ=[p.x,p.y,p.z]
        // It is one real shared island, not the Itis split platforms.
        // Actual compatible support must exist on the selected direction.
        if(!atlas?.platform(SIILITIE,walk.route.deck,at)){walk.finished=undefined;return}
      }
      if(!j.move(p,0,0)){walk.finished=undefined;return}
      j.eastWalk=undefined;this.eastPrepare=undefined;this.refresh=0
      a.save()
    }else{
      // The two genuine west leaves share this contact; crossing the peer
      // sill returns to the same city session instead of selecting a room.
      const atlas=a.stage.city.east
      const peerExit=this.itisWestShared?.exit(walk.route,walk.leg,previous,[p.x,p.y,p.z],a.stage.city.ground,atlas?.street)
      if(walk.finished!=='street'&&!peerExit)return
      if(this.nativeItis){
        const mount=this.nativeItis
        if(walk.route.station!==ITAKESKUS||walk.route.id!==doors[mount.door].id){walk.finished=undefined;return}
        const h=a.stage.city.ground.surface(p.x,p.z,p.y)
        const kind=itisOwnerKind(mount.door)
        const owner=itisARouteDecision({active:{kind,mount},
          target:{station:walk.route.station,entrance:walk.route.id}})
        // EastWalk reached the actual directional exterior side; confirm
        // that the ordinary Ground owns the same foot before giving it back.
        if(owner.kind!==kind||!this.streetSession||h.kind!=='metro-access'||h.blocked||h.missing||
           Math.abs(h.y-p.y)>.025||!a.game.shareWalk(j.clock,p,j.walkVelocity)){
          walk.finished=undefined
          return
        }
        this.end(true)
        a.play(true);a.save()
        return
      }
      if(this.nativeSiiliA&&isSiiliARoute(walk.route)){
        const h=a.stage.city.ground.surface(p.x,p.z,p.y)
        const owner=siiliARouteDecision({active:{kind:'native-siili-a',mount:this.nativeSiiliA},
          target:{station:walk.route.station,entrance:walk.route.id}})
        // EastWalk reached the actual directional exterior side; confirm
        // that the ordinary Ground owns the same foot before giving it back.
        if(owner.kind!=='native-siili-a'||h.kind!=='metro-access'||h.blocked||h.missing||
           Math.abs(h.y-p.y)>.025||!a.game.shareWalk(j.clock,p,j.walkVelocity)){
          walk.finished=undefined
          return
        }
        this.end(true)
        a.play(true);a.save()
        return
      }
      if(this.nativeSiiliB&&isSiiliBRoute(walk.route)){
        const foot=a.stage.city.ground.surface(p.x,p.z,p.y)
        if(!activeSiiliB(this.nativeSiiliB)||foot.kind!=='metro-access'||foot.blocked||foot.missing||
          Math.abs(foot.y-p.y)>.025||!a.game.shareWalk(j.clock,p,j.walkVelocity)){
          walk.finished=undefined
          return
        }
        this.end(true)
        a.play(true);a.save()
        return
      }
      const point=this.points.find(e=>e.entrance===walk.route.id)!
      if(this.eastPrepare?.walk!==walk){
        const claim={walk,ready:false};this.eastPrepare=claim
        void a.stage.prepareEmergence(point).then(()=>{claim.ready=true},()=>{
          if(this.eastPrepare===claim)this.eastPrepare=undefined
        })
      }else if(this.eastPrepare.ready){
        const h=a.stage.city.ground.surface(p.x,p.z,p.y)
        if(h.blocked||(h.kind!=='metro-access'&&(walk.route.station!==HERTSI||h.kind==='water'||h.missing))||Math.abs(h.y-p.y)>.15){
          tell('The exact exit pavement is not loaded.')
          walk.finished=undefined
          return
        }
        const time=j.clock
        this.end(true)
        a.stage.emerge({mode:'walk',key:point.key,time,point:{x:p.x,y:h.y,z:p.z,bearing:p.bearing,pitch:p.pitch}})
        a.play(true);a.save()
      }
    }
  }
  private resume(keepWalking=false){
    if(this.world?.ordinaryManual?.closed)return
    if(this.world?.shared){this.app.play(keepWalking);return}
    const a=this.app
    get('menu').hidden=true
    get('wash').style.opacity='0'
    a.pages.hide()
    if(!keepWalking)a.input.clear()
    a.game.paused=true
    a.hidden=false
    a.playing=true
    a.last=0
    a.stage.sound.menu()?.catch(()=>{})
    this.refresh=0
    this.sign.hidden=true
    this.hud.innerHTML='<div class="metro-here"><strong class="line-no" id="metro-chip">M</strong><span class="next-stop"><small id="metro-route"></small><b id="metro-station" lang="fi"></b></span></div>'+
      '<div class="metro-tools"><time id="metro-clock"></time><button id="metro-rate" data-do="rate"></button>'+button('camera','Change view (C)','lens')+
      button('map','Line diagram (M)','map')+button('pause','Pause (Esc)','pause')+'</div>'+
      '<div class="metro-prompts"><div id="metro-hint"></div><nav id="metro-actions" aria-label="Journey controls"></nav></div>'
    this.buttons=''
    a.hud.refresh()
    get('hud').hidden=true
    get('world').focus({preventScroll:true})
    this.update()
  }
  pause(){
    const j=this.world?.journey
    if(!j)return
    this.app.save()
    const practice=this.inPublicCabPractice
    this.page(top(practice?'Cab Practice paused':'Paused')+
      pauseNavigation({display:{kind:'labeled'},planRide:!practice,map:'diagram',help:'metro-help',home:'plain'}))
    this.app.pages.page.querySelector<HTMLButtonElement>('.options button')?.focus({preventScroll:true})
  }
  back(){
    if(!this.world||this.world.shared)return false
    const a=this.app
    if(a.pages.type!=='metro'||a.pages.page.querySelector('.metro-help'))this.pause()
    else this.resume()
    return true
  }
  end(keepWalking=false){
    if(keepWalking&&this.world)this.app.keepRegularCheckpoint(this.inPublicCabPractice)
    this.preparing=this.ready=undefined
    this.eastPrepare=undefined;this.eastApproach=undefined
    this.nativeHertsi=undefined
    this.nativeItis=undefined;this.itisWestShared=undefined;this.itisDInHall=false;this.nativeSiiliA=this.nativeSiiliB=undefined
    this.siiliJointOwner=undefined
    this.nativeKamppiFromD=false
    this.nativePassengerTrip=undefined
    this.nativeWestboundRoom=this.nativeWestboundRide=undefined;this.kalaReboardScope=false
    this.nativeCentralStreet=undefined
    this.nativeLauttaB=false;this.kalaContinueDoor=undefined;this.lauttisMallDoor=undefined;this.sourceNativeWalk=undefined
    this.streetSession=false;this.nativeAaltoA=false;this.nativeAaltoB=false;this.nativeAaltoSouth=false;this.nativeKeilaG=false;this.nativeKeilaF=false;this.nativeTapiolaH=false;this.streetExit=undefined;this.streetApproach=undefined;this.previousPhysical=undefined
    if(this.world?.shared){
      this.world.silence()
      this.world.journey.leaveControl()
    }else this.world?.dispose()
    this.world=undefined
    this.hall.clear()
    this.buttons=''
    this.hud.hidden=true
    this.hud.replaceChildren()
    const a=this.app
    a.playing=false
    a.hidden=false
    a.pages.hide()
    if(!keepWalking){a.input.clear();a.input.draw()}
    get('menu').inert=false
  }
  private role(){
    const j=this.world!.journey
    if(this.nativeSiiliStage&&!j.walking){this.nativeSiiliA=this.nativeSiiliB=undefined;this.siiliJointOwner=undefined;this.streetSession=false}
    if(this.nativeItis&&!j.walking){this.nativeItis=undefined;this.itisWestShared=undefined;this.streetSession=false}
    if(!j.walking||j.station.id!==AALTO){this.nativeAaltoA=false;this.nativeAaltoB=false;this.nativeAaltoSouth=false}
    if(!j.walking||j.station.id!==KEILANIEMI){this.nativeKeilaG=false;this.nativeKeilaF=false}
    if(!j.walking||j.station.id!==tapiolaId)this.nativeTapiolaH=false
    if(!j.walking||j.station.id!==kamppiStation)this.nativeKamppiFromD=false
    if(!j.walking||j.station.id!==centralStreetStation)this.nativeCentralStreet=undefined
    if(!j.walking||j.station.id!==lauttaBStation)this.nativeLauttaB=false
    if(!j.walking||j.station.id!==kalaStreetStation){this.kalaContinueDoor=undefined;this.kalaReboardScope=false}
    if(!j.walking||this.sourceNativeWalk==='kala-a'&&j.station.id!==kalaStreetStation||
      this.sourceNativeWalk==='lauttis-west'&&j.station.id!==lauttaBStation||
      this.sourceNativeWalk==='kulosaari-a'&&j.station.id!=='1000108'||
      this.sourceNativeWalk==='sornainen-a'&&j.station.id!==sornainenAStation)this.sourceNativeWalk=undefined;this.lauttisMallDoor=undefined
    const trip=this.nativePassengerTrip
    if(trip&&j.walking&&j.station.id===kalaStreetStation&&j.direction===0&&j.kalaCheckpointFits(trip.destination)&&
       this.nativePassengerOwners(trip.origin)?.destination===trip.destination){
      // The real directional deck supplied the actual opening and still
      // owns its lift and pavement. Do not simulate a new street entry.
      this.sourceNativeWalk='kala-a'
      this.nativePassengerTrip=undefined
    }
    if(j.mode!=='ride')this.rate=1
    this.world!.reset()
    this.app.input.clear()
    this.app.save()
    this.update()
    if(j.arrived)tell(j.station.fi+' · End of the playable section')
  }
  // Shared by the rendered controls and dispatch. Denials are still
  // consumed here, so a keyboard shortcut can't fall through to the tram.
  private actionBlock(name:string):string|undefined{
    if(this.world?.shared)return
    if(this.restrictedNativeMetro&&this.streetSession&&
       ['metro-stop','wait','reverse','take','exits','metro-exit','hall-exit','hall-choices'].includes(name))
      return 'Walk through the station or follow the exit signs.'
    if(this.world?.ordinaryManual&&['metro-stop','camera','wait','reverse','take','exits','metro-exit'].includes(name))
      return ''
    if(this.nativeAaltoB&&['exits','reverse','take','metro-exit','metro-stop','hall-exit','hall-choices'].includes(name))
      return 'Follow the signs to the Tietotie entrance B.'
    if(this.nativeAaltoSouth&&['transfer','board','wait','exits','reverse','take','metro-exit','metro-stop','hall-exit','hall-choices'].includes(name))
      return 'Walk back through the A southeast entrance.'
    if(!this.app.playing)return
    const j=this.world?.journey
    if(this.nativeHertsi&&['station-lift','lift-alternate','east-lift','transfer','board','wait','doors','exits','reverse','take','metro-exit'].includes(name))
      return ''
    if(j?.mappedWalk&&j.station.id==='1000107'&&['reverse','exits','metro-exit','wait'].includes(name))return ''
    if(j?.aboveMappedPlatform&&['board','wait','doors','exits','reverse','take','metro-exit'].includes(name))return ''
    if(this.kulosaariSharedWalk&&name==='wait')return ''
    if(this.siiliJointOwner&&name==='wait'||this.nativeKeilaSide&&['wait','reverse'].includes(name))
      return 'Wait here, then walk to an open train door.'
    if(name==='exits'){
      if(this.itisWestShared)return 'Walk out through A or B.'
      if(this.siiliJointOwner||this.nativeItis||this.nativeKeilaSide)return 'Walk back through the entrance you used.'
      if(j?.mappedWalk&&j.station.id===kamppiStation)return 'Follow the signed street exits from this platform.'
    }
  }
  private passengerAction(){
    const w=this.world!,j=w.journey
    const blocked=(hint='')=>({kind:'blocked',hint} as const)
    const denial=this.actionBlock('transfer')
    if(denial!==undefined)return blocked(denial)
    if(w.ordinaryManual||j.access||j.eastWalk||j.aboveMappedPlatform)return blocked()
    if((this.app.stage.localCorridor&&this.kulosaariSharedWalk||this.kalaReboardScope)&&!this.nativeWestboundRoom)return blocked()
    if(j.walking&&this.nativeWestboundRoom){
      const at=this.westboundBoarding()
      if(at)return {kind:'west-board',at,label:this.kalaReboardScope?'Reboard M1':'Board train'} as const
      return blocked(this.kulosaariSharedWalk?'Walk to an open westbound doorway.':this.kalaReboardScope?
        'Reboard at the same open doorway, or take the north lift to the street.':'Walk to a real open M1 doorway.')
    }
    if(this.nativeWestboundRide){
      const arrival=this.westboundArrival()
      if(!arrival)return blocked((this.nativeWestboundRide.link.origin===kuloPassengerOrigin?
        'Kalasatama':'Central Railway Station')+' · stay aboard')
      if(w.view!=='saloon')return blocked('Switch to the door view to step off.')
      return {kind:'west-alight',arrival,label:'Step off'} as const
    }
    if(j.walking){
      const trip=j.nearerTrack()===0&&this.streetSession&&this.nativePassengerOwners(this.nativeCentralStreet)||undefined
      if(!this.inPublicCabPractice&&j.canBoard(!!trip)&&
        (trip||!(this.restrictedNativeMetro&&this.streetSession)))return {kind:'board',trip,label:'Board train'} as const
      if(trip||this.restrictedNativeMetro&&this.streetSession)return blocked(trip?'Walk to an open eastbound train door, or follow the exit signs.':
        'Follow the exit signs. Choose Ride along from the main menu for other Metro journeys.')
      if(j.mappedWalk&&j.station.id==='1000107')return blocked()
      if(this.app.stage.westRooms.some(room=>room.walk===j.mappedWalk))
        return blocked('Follow the signs to street level.')
      if(j.exitDistance()<=3)return {kind:'legacy-exit'} as const
      return blocked('Move closer to an open door or exit.')
    }
    const trip=this.nativePassengerTrip
    if(trip){
      if(!this.streetSession||this.nativePassengerOwners(trip.origin)?.destination!==trip.destination||
        !j.nativeKalaArrival(trip.destination)){
        if(this.restrictedNativeMetro&&j.station===j.route.stations.at(-1))
          return blocked('End of the line · Pause, return to the main menu, then Continue from your last street save.')
        return blocked('Kalasatama · stay aboard until you can step off.')
      }
      if(w.view!=='saloon')return blocked('Switch to the door view to step off.')
    }else if(this.restrictedNativeMetro&&this.streetSession)return blocked()
    return j.canAlight()?{kind:'alight',label:'Step off'} as const:blocked('Wait for the doors to open.')
  }
  action(name:string,b?:HTMLButtonElement){
    const a=this.app
    const alternate=name==='lift-alternate'
    // Re-read the live contact on input. A button can still show the last frame's floor.
    const matchesFloor=(cue?:StationCue)=>{
      const label=alternate?cue?.alternate?.label:cue?.label
      return !!label&&(!b||b.isConnected&&!b.hidden&&b.textContent?.includes(label))
    }
    if(!this.world){
      if(alternate||name==='street-lift'){
        const {stage,game}=a
        if(a.playing&&game.walking&&game.walker&&!stage.lens.bird&&!stage.lens.free){
          const portals=stage.streetAccess?.portals
          const cue=portals?.streetLift(game.walker)
          if(!matchesFloor(cue))return true
          if(alternate)cue?.alternate?.action()
          else portals?.streetLift(game.walker,true)
        }
        return true
      }
      if(name!=='transfer'&&name!=='enter-metro')return false
      const street=a.stage.streetAccess
      if(street&&a.playing&&a.game.walking&&a.game.walker&&!a.stage.lens.bird&&!a.stage.lens.free&&street.portals.streetLift(a.game.walker,true))return true
      const e=this.pickup
      if(this.restrictedNativeMetro||!e||!a.playing||!a.game.walking||eastStation(e.station)||
         this.fitKeilaF&&e.entrance===KEILA_F||this.fitAaltoB&&e.entrance===AALTO_TIETOTIE||this.physicalDoor(e.entrance)||a.stage.streetAccess?.portals.ownsArtwork(e.station,e.entrance))return false
      const i=this.data.stations.findIndex(s=>s.id===e.station),d=i===this.data.stations.length-1?1:0
      if(e.entrance==='n6901808975'){
        const p=a.game.walker
        if(!p||Math.hypot(p.x-e.x,p.z-e.z)>.65||Math.abs(p.y-e.y)>.18)return false
        this.begin({mode:'walk',time:a.game.clock,direction:d,index:d?0:i,entrance:e.entrance},p)
      }else this.begin({mode:'walk',time:a.game.clock,direction:d,index:d?0:i,entrance:e.entrance})
      return true
    }
    const w=this.world,j=w.journey
    const blocked=this.actionBlock(name)
    if(blocked!==undefined){
      if(blocked)tell(blocked)
      return true
    }
    if(alternate||name==='station-lift'){
      if(a.playing&&j.walking&&!j.crossing){
        const cue=j.lift()
        if(!matchesFloor(cue))return true
        if(alternate)cue?.alternate?.action()
        else j.lift(true)
        this.refresh=0
        this.update()
      }
      return true
    }
    if(w.shared){
      if(name==='map'){this.diagram();return true}
      if(name==='metro-stop'&&b){
        const index=Number(b.dataset.index),stop=j.route.stops[index]
        if(stop)this.locate({...j.route.pose(stop.s),index},true)
        return true
      }
      if(name==='ride'&&a.pages.type==='pause'){
        const active=this.data.vuosaariDirections?(j.routes===j.service.routes?'M2':'M1'):j.train?.run.trip.line
        const line=a.pages.finder.directions.find(d=>d.metro?.id===j.direction&&(!active||active===d.line))?.metro
        if(line)a.pages.planMetro(line,j.index(),j.clock)
        return true
      }
      if(name==='exits'||name==='metro-exit'||name==='inspect'||name==='bird')return true
      if(!a.playing||name!=='camera'&&!name.startsWith('cam')&&name!=='reset')return false
    }
    if(name==='back'||name==='escape'||name==='pause'){
      if(a.playing)this.pause()
      else this.back()
      return true
    }
    if(!a.playing){
      if(name==='home'){
        void a.start({mode:'menu'})
      }else if(name==='hall-exit'&&a.pages.page.querySelector('.hall-exits')){
        const point=this.points.find(e=>e.station===j.station.id&&e.entrance===b?.dataset.exit)
        if(point&&j.chooseHallExit(this.layout(point,j.direction),point.entrance)){
          this.preparing=this.ready=undefined
          this.resume()
        }
      }else if(name==='metro-exit'&&a.pages.page.querySelector('.metro-exits')){
        this.resume()
        this.exit(b?.dataset.exit)
      }else if(a.pages.type==='drive'||a.pages.type==='ride'||a.pages.type==='walk')return false
      else if(name==='ride'&&!this.inPublicCabPractice){
        const active=this.data.vuosaariDirections?(j.routes===j.service.routes?'M2':'M1'):j.train?.run.trip.line
        const line=a.pages.finder.directions.find(d=>d.metro?.id===j.direction&&(!active||active===d.line))?.metro
        if(line)a.pages.planMetro(line,j.index(),j.clock)
      }else if(name==='map')this.diagram()
      else if(name==='metro-stop'&&b){
        const index=Number(b.dataset.index)
        const stop=j.route.stops[index]
        if(stop)this.locate({...j.route.pose(stop.s),index},true)
      }else if(name==='settings')a.pages.show('settings')
      else if(name==='metro-help')this.help()
      else if(a.pages.type==='settings')return false
      return true
    }
    if(w.ordinaryManual&&(name==='transfer'||name==='board')){
      if(w.ordinaryManual.platform)return true
      if(w.ordinaryManual.closed){this.pause();tell('The original rail could not take over. Return to the main menu.')}
      else if(!w.interactCabEgress())tell('Stop at the terminal and close the passenger doors before leaving the seat.')
      return true
    }
    if(w.ordinaryManual&&w.cabEgress&&name==='doors'){
      if(w.cabEgress==='aisle')w.interactCabEgress()
      else tell('Passenger doors stay secured while you leave the cab.')
      return true
    }
    if(j.walking&&name==='transfer'&&j.lift(true)){
      this.refresh=0;this.update();return true
    }
    // E still belongs to the actual mapped lift when there is a cue.
    // With no cue, a mezzanine isn't a train boarding or exit surface.
    if(j.aboveMappedPlatform&&name==='transfer')return true
    if(j.eastWalk&&['east-lift','transfer','board','wait','doors','exits','reverse','take','metro-exit'].includes(name)){
      if(name==='reverse'){
        const walk=j.eastWalk,other=eastPortal(this.data,walk.route.id,walk.route.deck===0?1:0)
        if(other){
          const station=this.service.routes[other.deck].stations.find(s=>s.id===other.station)
          if(station&&walk.otherBank(other,j.person,true)){
            // Preserve the same player object, clock and gait in a common room.
            j.station=station;j.direction=other.deck
            a.save();this.refresh=0;this.update()
          }
        }
      }else if((name==='east-lift'||name==='transfer')&&j.eastWalk.useLift(j.person)){
        this.refresh=0
        this.update()
      }
      return true
    }
    if(j.access&&(name==='hall-choices'||name==='reverse')){
      this.hallChoices(j.access)
      return true
    }
    if(j.access&&(name==='tapiola-lift'||name==='transfer')&&j.access.route.lift){
      if(j.access.useLift()){this.refresh=0;this.update()}
      return true
    }
    if(j.access&&['transfer','board','wait','doors','exits','take'].includes(name)){
      if(name==='transfer'){
        const walk=j.access
        if(!this.canSkipAccessWalk(walk.entrance))return true
        if(walk.inbound){
          const q=walk.route.sample(walk.route.length)
          Object.assign(j.person,{x:q.x,y:q.y,z:q.z,bearing:q.bearing,pitch:-.07})
          j.access=undefined
        }else walk.skipToStreet()
        this.refresh=0
      }
      return true
    }
    if(name==='camera'||name.startsWith('cam')){
      if(j.walking)tell('Drag to look around the station.')
      else w.choose(name==='cam0'?'cab':name==='cam1'?'saloon':name==='cam2'?'exterior':w.view==='cab'?'saloon':w.view==='saloon'?'exterior':'cab')
    }else if(name==='reset'){
      if(j.walking)j.person.pitch=-.07
      else w.choose(w.view)
    }else if(name==='wait'){
      if(!this.inPublicCabPractice&&j.wait())this.role()
    }else if(name==='reverse'){
      if(j.changePlatform())this.role()
    }else if(name==='transfer'||name==='board'){
      const choice=this.passengerAction()
      if(choice.kind==='blocked'){
        if(choice.hint)tell(choice.hint)
        return true
      }
      if(choice.kind==='west-board'){
        const {frame,door,ride}=choice.at
        if(j.board(true,{run:frame.run,offset:frame.offset,s:frame.s,door})){
          this.nativeWestboundRide=ride
          w.choose('saloon')
          this.role()
        }
        return true
      }
      if(choice.kind==='west-alight'){
        const fromKulo=this.nativeWestboundRide?.link.origin===kuloPassengerOrigin
        const eye=a.stage.camera,frame=j.train,foot=j.nativeAlightFoot()?.foot,stop=frame?.stop
        const localKala=fromKulo&&this.streetSession&&a.stage.localCorridor
        const reboard=localKala&&frame&&foot&&stop!==undefined&&this.nativeWestboundRide?
          localKala.reboardAtKala(j.service,this.nativeWestboundRide,frame,
            [foot.x,foot.y,foot.z],(p,k)=>k===choice.arrival.portal&&j.nativePlatformFoot(1,stop,p),
            {clock:j.clock,changes:j.changes}):undefined
        if(j.alight()){
          j.person.bearing=-eye.rotation.y
          j.person.pitch=eye.rotation.x
          if(fromKulo){this.sourceNativeWalk='kala-a';this.kalaReboardScope=!!localKala}
          else this.nativeCentralStreet=choice.arrival.portal
          this.nativeWestboundRoom=reboard
          this.nativeWestboundRide=undefined
          this.role()
        }
        return true
      }
      if(choice.kind==='board'){
        if(j.board(!!choice.trip)){
          if(choice.trip){this.nativePassengerTrip=choice.trip;w.choose('saloon')}
          this.role()
        }
      }else if(choice.kind==='legacy-exit')this.exit(j.nearestExit()?.id)
      else{
        const keepLook=!!j.nativeRideDoor,eye=a.stage.camera
        if(j.alight()){
          if(keepLook){
            j.person.bearing=-eye.rotation.y
            j.person.pitch=eye.rotation.x
          }
          this.role()
        }
      }
    }else if(name==='exits')this.exits()
    else if(name==='metro-exit')this.exit(b?.dataset.exit)
    else if(name==='doors'){
      if(!j.toggleDoors())tell('Stop at a platform to operate the doors.')
    }else if(name==='take'){
      if(this.separateCabPractice)tell('Metro Cab Practice is available from Drive in the main menu.')
      else if(j.takeOver())this.role()
      else tell(this.service.tapiola?'This private Metro preview uses the timetable. Manual driving is not enabled.':'Take the controls at a stop with the doors open.')
    }else if(name==='hud'){
      a.hidden=!a.hidden;a.input.draw()
    }else if(name==='map')this.diagram()
    else if(name==='rate'&&j.mode==='ride'&&!nativePassengerLockedRate(this.nativeWestboundRide))this.rate=this.rate===1?2:this.rate===2?4:1
    this.update()
    return true
  }
  private rate=1
  private hallChoices(walk:PassageWalk){
    if(!walk.atExitChoice)return
    const j=this.world!.journey
    const buttons=this.points.filter(p=>p.station===j.station.id&&p.entrance!==walk.entrance&&
      walk.branch(this.layout(p,j.direction),p.entrance)).map(p=>{
        const street=this.mapLink(p.entrance)?.street??''
        return '<button data-do="hall-exit" data-exit="'+safe(p.entrance)+'">'+icon('walk')+
          '<span>'+safe(this.exitName(p.entrance,p.label))+'<small>'+safe(street)+'</small></span></button>'
      }).join('')
    if(!buttons)return
    this.page(top('Change exit')+'<div class="scroll"><p>Current exit: '+safe(walk.route.label)+
      '. Choose a different exit and walk towards the street. Turn around if you’re facing the platform.</p><nav class="options metro-exits hall-exits">'+buttons+'</nav></div>')
    this.app.pages.page.querySelector<HTMLButtonElement>('.hall-exits button')?.focus({preventScroll:true})
  }
  private exits(){
    const j=this.world!.journey,e=j.nearestExit()
    if(!j.walking||!e||j.exitDistance()>3)return
    const choices=this.points.filter(p=>p.station===j.station.id&&j.station.entrances.some(entry=>
      p.entrance===entry.id&&(!eastStation(p.station)||!!eastPortal(this.data,p.entrance,j.direction))&&Math.hypot(entry.landing[0]-e.landing[0],entry.landing[2]-e.landing[2])<.1))
    const buttons=choices.map(p=>{
      const twin=choices.find(q=>q!==p&&q.label===p.label)
      const side=twin?(p.z<twin.z?' north':' south'):''
      const street=this.mapLink(p.entrance)?.street??''
      return '<button data-do="metro-exit" data-exit="'+safe(p.entrance)+'">'+icon('walk')+
        '<span>'+safe(this.exitName(p.entrance,p.label))+side+'<small>'+safe(street)+'</small></span></button>'
    }).join('')
    this.page(top('Street exits')+'<div class="scroll"><nav class="options metro-exits">'+buttons+'</nav></div>')
  }
  private exit(id?:string){
    if(this.nativeAaltoSouth){tell('Walk back through the A southeast entrance.');return}
    const j=this.world!.journey
    if(this.nativeHertsi||this.siiliJointOwner||this.nativeKeilaSide)return tell('Walk back through the entrance you used.')
    const e=this.points.find(e=>e.entrance===id&&e.station===j.station.id)
    if(!j.walking||!e)return
    if(this.nativeAaltoA&&e.entrance!==AALTO_CAMPUS)return tell('Return to the campus entrance A.')
    if(j.exitDistance()>3||this.app.stage.westRooms.some(room=>room.station===e.station)||this.physicalDoor(e.entrance)||this.app.stage.streetAccess?.portals.ownsArtwork(e.station,e.entrance))
      return tell('Follow the exit signs to street level.')
    if(eastStation(e.station)){
      const route=eastPortal(this.data,e.entrance,j.direction)
      if(!route||!this.eastExit(route))tell('Walk to the signed doorway on this platform.')
      return
    }
    if(e.entrance==='n6901808975'){
      if(j.exitDistance()>.33)return tell('Walk to the escalator marked Helmakuja.')
      this.passageAt(e,false)
      return
    }
    const time=j.clock
    void this.app.start({mode:'walk',key:e.key,point:e,time})
  }
  private help(){
    const stations=this.service.stations
    let transfer=''
    const eastern=!!eastAccess(this.data)
    const kalaSameWorld=this.world?.journey.station.id==='1000107'&&!!this.world.journey.mappedWalk
    if(kalaSameWorld){
      transfer=' At Kalasatama, change sides by walking down to the Hermannin rantatie street hall and up the signed stairs. The upper link is closed.'
    }else if(eastern){
      transfer=' At Itäkeskus, A and B share a hall with signs to both platforms. C serves westbound; D serves eastbound.'
    }else if(stations.at(-1)?.platforms){
      transfer=' At Kalasatama, choose Change platforms or press T for the return train.'
    }else if(stations.some(s=>s.platforms)){
      transfer=' At Kalasatama, choose Other platform or press R to cross by the concourse. Then press T to wait for a train.'
    }
    const driving=this.inPublicCabPractice?
      'Space operates the doors. Hold W / Up for power, S / Down to brake, or F for emergency brake. Cab Practice ends at the passenger platform. No depot movements.':
      this.separateCabPractice?'Ride along follows the timetable. To drive, choose Metro Cab Practice from Drive in the main menu.':
      this.service.tapiola?' This private preview uses the timetable. Manual driving is not enabled.':
      ' Press Q at an open door to take the controls. Space opens or closes the doors. Hold W / Up for power, S / Down to brake into platforms manually, F for emergency brake. Automatic protection keeps a gap to the train ahead and stops at the end of the playable section.'+(this.service.eastCabPractice?' Cab practice ends on the passenger platform. To head the other way, step off and plan the other direction. No reversing or depot duty.':'')
    const walking=this.restrictedNativeMetro?
      'Use the open entrances marked in Explore. Follow the signs indoors; other entrances are temporarily unavailable.':
      kalaSameWorld||this.kulosaariSharedWalk?'Follow the signs for your platform or Exit A.':
      eastern?'Walk through the signed doorway. In Siilitie B, E calls the lift or rides it when you are inside. R can change the boarding side in Itäkeskus’s shared A/B hall.':
      'Keep right to ride. When Change exit appears inside a shared hall, press R or tap it to choose another way out. Use E for a quick transfer.'
    const boarding=this.inPublicCabPractice?' Follow the exit signs, or return to the main menu to plan a scheduled ride.':
      this.actionBlock('wait')!==undefined?' Board only when an open doorway is marked. Otherwise, follow the signed exits or choose Ride along from the main menu.':
      kalaSameWorld||this.kulosaariSharedWalk?' Wait on the platform and use E to board at an open door.':' Use E to board at an open door. T waits for the next train on your side of the platform.'
    this.page(top('Metro controls')+'<div class="scroll metro-help"><h3>On the platform</h3><p>Walk with WASD or the joystick. Look around by dragging. '+walking+boarding+'</p><h3>In a lift</h3><p>Press E to call the lift. Walk inside and tap a floor or use the key beside it. E selects the first floor shown and L selects the second.</p><h3>On the train</h3><p>Press C or 1–3 to change views, H to toggle the HUD, M for the line diagram.'+driving+'</p><h3>At the last stop</h3><p>Follow the exit signs to street level or wait for a train back.'+transfer+'</p></div>')
  }
  locate(p:{x:number;z:number;index?:number},focus=false){
    if(this.nativeAaltoSouth){tell('Walk back through the A southeast entrance.');return false}
    const j=this.world?.journey
    if(!j)return
    const {pages}=this.app
    const index=p.index??j.route.stops.reduce((best,s,i)=>{
      const distance=(s:number)=>{
        const q=j.route.pose(s)
        return Math.hypot(p.x-q.x,p.z-q.z)
      }
      return distance(s.s)<distance(j.route.stops[best].s)?i:best
    },0)
    const stop=j.route.stops[index]
    const row=pages.page.querySelector<HTMLElement>('.metro-schedule [data-index="'+index+'"]')
    if(!row||!stop)return
    pages.page.querySelector('.metro-schedule [aria-pressed=true]')?.setAttribute('aria-pressed','false')
    row.setAttribute('aria-pressed','true')
    row.scrollIntoView({block:'nearest'})
    const {x,z}=j.route.pose(stop.s)
    pages.map.show({frame:'keep',selection:{x,z,index}})
    if(focus)pages.map.focus(x,z,850)
  }
  private diagram(){
    const j=this.world!.journey,f=j.train
    const line=f?.run.trip.line??j.next()?.trip.line??'M1'
    const corridor=this.data.vuosaariDirections&&j.routes===j.service.routes?'M2':line
    const key=corridor+'-'+j.direction
    const {x,z,bearing}=j.person
    const player=f?(f.path??j.route).pose(f.s):{x,z,tx:Math.sin(bearing),tz:-Math.cos(bearing)}
    const current=j.turning?j.index():f?.stop??f?.next??j.index()
    const stops=j.route.stations.map((station,i)=>{
      if(f&&(i<f.run.first||i>f.run.last))return ''
      const time=f?'<time>'+clock(j.clock+j.seconds(f,i))+'</time>':''
      const state=i===current?' aria-current="step"':''
      return '<button data-do="metro-stop" data-index="'+i+'" aria-pressed="false"'+state+'><span><strong lang="fi">'+safe(station.fi)+
        '</strong><small lang="sv">'+safe(station.sv)+'</small></span>'+time+'</button>'
    }).join('')
    const to=f?.run.trip??j.route.stations.at(-1)!
    this.page(top(line+' → '+safe(to.fi))+'<div class="scroll metro-schedule">'+stops+
      '</div><footer><button class="confirm" data-do="back">Resume'+icon('play')+'</button></footer>',{key,player})
    this.app.pages.page.querySelector('[aria-current=step]')?.scrollIntoView({block:'nearest'})
  }
  private update(){
    if(this.world?.shared){this.app.hud.refresh();return}
    if(!this.world||!this.app.playing)return
    const a=this.app,j=this.world.journey,f=j.train
    const {touch}=a.settings
    const btn=(name:string,text:string,key:string)=>this.actionBlock(name)===undefined?action(name,text,touch?'':key):''
    const here=f?.stop,stop=here??f?.next??0
    const available=f&&here!==undefined&&f.doors>.94
    const station=f?j.route.stations[stop]??j.station:j.station
    const line=f?.run.trip.line??'M'
    const distance=f?Math.max(0,Math.round((j.route.stops[stop]?.s??f.s)-f.s)):0
    const to=f?.run.trip.fi
    this.hud.hidden=a.hidden
    this.hud.dataset.mode=j.mode
    this.hud.classList.toggle('touch',touch)
    this.hud.classList.toggle('contrast',a.settings.contrast)
    this.hud.querySelector<HTMLButtonElement>('[data-do=camera]')!.hidden=j.walking
    a.input.draw()
    document.body.dataset.mode=j.mode
    write('metro-chip',line)
    write('metro-station',station.fi)
    write('metro-route',!f?station.sv:here===undefined?'Next · '+distance+' m':(to??'')+' · '+clock(j.clock+j.seconds(f,stop)))
    write('metro-clock',clock(j.clock))
    const rate=get('metro-rate')
    rate.hidden=j.mode!=='ride'||nativePassengerLockedRate(this.nativeWestboundRide)
    if(j.mode==='ride'){
      write('metro-rate',this.rate+'×')
      rate.title='Playback speed · '+this.rate+'× (X)'
      rate.setAttribute('aria-label',rate.title)
      rate.classList.toggle('fast',this.rate>1)
    }
    let hint='',buttons=''
    const kalaSameWorld=j.mappedWalk&&station.id==='1000107'
    if(j.eastWalk){
      const walk=j.eastWalk
      const end=walk.inbound?'Platform':this.exitName(walk.route.id,walk.route.door)
      write('metro-route',end)
      const cue=walk.prompt(j.person)
      if(cue)buttons=btn('east-lift',cue,'E')
      const other=eastPortal(this.data,walk.route.id,walk.route.deck===0?1:0)
      if(other&&walk.otherBank(other,j.person))buttons+=btn('reverse',other.deck===0?'Eastbound platform':'Westbound platform','R')
      hint=walk.finished==='street'?(this.nativeItis||this.nativeHertsi?'Street exit':'Loading street'):walk.lift?.state().phase==='moving'?'Lift moving':'Follow the signs'
    }else if(j.access){
      const walk=j.access
      const end=walk.inbound?'Platform':this.exitName(walk.exitEntrance,walk.exitLabel)
      write('metro-route',end+' · '+Math.ceil(walk.remaining)+' m')
      if(walk.atExitChoice)buttons=btn('hall-choices','Change exit','R')
      if(walk.route.lift){
        if(walk.liftPrompt)buttons=btn('tapiola-lift',walk.liftPrompt,'E')
        else hint=walk.liftGoing?'Lift moving':walk.inbound?'To ticket hall and platform':'To Helmakuja'
      }else if(!this.canSkipAccessWalk(walk.entrance))hint=walk.inbound?'Follow the signs to the platform':walk.entrance===KEILA_A?'Follow the signs to Keilaniementori':walk.entrance===KEILA_G?'Follow the signs to Keilaranta':walk.entrance===KEILA_F?'Follow the signs to Keilasatama':walk.entrance===AALTO_TIETOTIE?'Follow the signs to Tietotie':walk.entrance===AALTO_SOUTHEAST?'Follow the signs to Otaniementie':'Follow the signs to the street'
      else buttons+=btn('transfer','Skip walk','E')
    }else if(j.aboveMappedPlatform){
      const registry=a.stage.streetAccess?.portals
      const doors=registry?.roomExits(j.station.id,[j.person.x,j.person.y,j.person.z])??[]
      const place=(id:string)=>this.mapLink(id)?.street.split(' / ')[0]??j.station.fi
      const labels=[...new Set(doors.map(d=>d.label))]
      hint=doors.length===1?this.exitName(doors[0].entrance,doors[0].label)+' · '+place(doors[0].entrance):
        doors.length>1?(labels.length===1?'Exit ':'Exits ')+labels.join(' / ')+' · '+(doors[0].roomName&&doors.every(d=>d.roomName===doors[0].roomName)?doors[0].roomName:j.station.fi):
        registry?.atStation(j.station.id).length?(j.station.id===kompassStation?'Kompassitaso':j.station.fi)+' · Follow exit signs':
        'Central · platform stair and hall test'
    }else if(!f&&this.nativeHertsi){
      hint='Follow the signs back to Exit '+this.nativeHertsi.route.door
    }else if(!f&&this.nativeAaltoSouth){
      hint='Walk back through the A southeast entrance'
    }else if(!f&&this.inPublicCabPractice){
      if(j.exitDistance()<=3)buttons=btn('exits','Street exits','')
      hint='Cab Practice · Follow the exit signs or return to the main menu'
    }else if(!f){
      const dir=j.nearerTrack(),next=j.next(dir)??(eastStation(station.id)||kalaSameWorld?undefined:j.next(dir?0:1))
      const passenger=this.passengerAction()
      if(passenger.kind==='board'||passenger.kind==='west-board')buttons=btn('transfer',passenger.label,'E')
      else if(j.exitDistance()<=3)buttons=btn('exits','Street exits','')
      if(next){
        if(passenger.kind!=='board'&&passenger.kind!=='west-board')buttons+=btn('wait',station.platforms&&!j.next(dir)?'Change platforms':'Wait for train','T')
        if(station.platforms&&!eastStation(station.id)&&j.next(dir)&&j.next(dir?0:1)&&j.exitDistance()>3)buttons+=btn('reverse','Other platform','R')
        hint=next.trip.line+' · '+next.trip.fi+' · '+clock(next.depart)
      }
    }else{
      if(j.mode==='drive'){
        const readout=j.manualReadout
        const wait=Math.ceil(j.seconds(f,stop))
        const last=here===j.route.stops.length-1
        const destination=dropOffOnly(f.run,here)?'Service ends here':'End of playable line'
        const guidance=here===undefined||f.doors>0?'':last?this.service.eastCabPractice?destination+' · Open doors to step off':'End of section':wait>0?`Depart in ${wait} s`:''
        // Minimal HUD matching the trams: cab instruments carry speed/status; show compact readout only outside cab.
        hint=this.world.view==='cab'?(a.settings.hints?guidance:''):`${readout.speed} / ${readout.limit} km/h`+(guidance?' · '+guidance:'')
        if(here!==undefined)buttons+=btn('doors',readout.label,'Space')
      }else{
        if(!this.separateCabPractice&&!this.service.tapiola&&available&&stop<j.route.stops.length-1)buttons+=btn('take','Drive','Q')
        hint=''
      }
      const passenger=this.passengerAction()
      if(passenger.kind==='alight'||passenger.kind==='west-alight')buttons+=btn('transfer',passenger.label,'E')
      else if(passenger.kind==='blocked'&&(this.nativePassengerTrip||this.nativeWestboundRide)){
        hint=passenger.hint||'Follow the signed exit or return to the main menu.'
      }
    }
    if(j.walking){
      const cue=j.lift()
      if(cue){
        buttons=cue.label?btn('station-lift',safe(cue.label),'E'):''
        if(cue.alternate)buttons+=btn('lift-alternate',safe(cue.alternate.label),'L')
        hint=cue.hint??hint
      }
    }
    if(this.world.ordinaryManual&&j.stoppedCabEgressReady()){
      const state=this.world.cabEgress
      if(state==='supported'||state==='requested'){
        hint='Step sideways to stand clear of the driver’s seat.'
        buttons=''
      }else if(state){
        hint=state==='sill'?'Walk through the open platform-side passenger door.':state==='aisle'?'Open the passenger doors at the terminal.':'Walk to the cab door.'
        buttons=state==='sill'?'':btn('transfer',state==='aisle'?'Open passenger doors':'Cab door','E')
      }else{
        buttons+=btn('transfer','Leave the driver’s seat','E')
      }
    }
    write('metro-hint',this.inPublicCabPractice&&f?
      'Cab Practice · no depot movements'+(hint?' · '+hint:''):
      hint||(((this.service.tapiolaCabPractice||this.service.eastCabPractice)&&j.mode==='drive')?'Cab practice · no depot movements':''))
    if(this.buttons!==buttons){
      get('metro-actions').innerHTML=buttons
      this.buttons=buttons
    }
  }
  frame(now:number,dt:number,input?:JourneyInput){
    const w=this.world
    if(!w)return
    const a=this.app
    if(w.shared){
      const j=w.journey,mode=j.mode,crossing=j.crossing,{x,y,z}=j.person
      if(a.playing){
        w.advance(dt,input??{})
        if(mode==='walk'&&j.walking&&this.leaveStation([x,y,z],w))return
        if(mode!==j.mode)a.transition()
        else if(crossing&&!j.crossing){
          a.input.draw()
          a.save()
        }
      }
      w.render(a.stage.display,dt,!a.playing)
      return
    }
    if(w.ordinaryManual?.closed)return
    if(a.playing){
      const {x,y,z}=w.journey.person
      const mode=w.journey.mode
      w.advance(dt*(mode==='ride'?this.rate:1),a.input.sample(dt))
      if((this.nativeHertsi||this.nativeItis||this.nativeSiiliStage)&&w.journey.eastWalk)w.journey.setWalkVelocity(w.journey.eastWalk.walkVelocity)
      if(mode==='walk'&&w.journey.walking&&!w.ordinaryManual?.platform)this.stepAccess(x,z,y)
      if(!this.world)return
      // Near the doorway the same Stage scene also consumes the Metro
      // pose. Away from the doorway only its clocks/traffic need updating.
      if(this.streetSession&&!w.ordinaryManual?.platform)a.game.shareWalk(w.journey.clock)
      if(w.journey.mode!==mode)this.role()
      if(now>=this.refresh){this.update();this.refresh=now+100}
    }
    if(a.playing||a.stale){
      const j=w.journey,display=a.stage.display
      const nativeA=!!this.aaltoAArt&&this.nativeAaltoA&&j.walking&&j.station.id===AALTO
      if(nativeA)this.aaltoAArt?.update(j.clock)
      const nativeAaltoB=!!this.aaltoBArt&&this.nativeAaltoB&&j.walking&&j.station.id===AALTO
      if(nativeAaltoB)this.aaltoBArt?.update(j.clock)
      const nativeB=this.nativeLauttaB&&j.walking&&j.station.id===lauttaBStation
      const manualWasOnPlatform=w.ordinaryManual?.platform
      w.render(display,dt,!a.playing,this.streetSession,!!(this.nativeHertsi||this.nativeItis||this.nativeSiiliStage||this.sourceNativeWalk==='kala-a'||this.sourceNativeWalk==='kulosaari-a'||this.sourceNativeWalk==='sornainen-a'),nativeA,this.nativeKamppiFromD,nativeB,this.nativeCentralStreet,this.nativeKeilaSide,!!(this.nativePassengerTrip||this.nativeWestboundRide),this.nativeTapiolaH,nativeAaltoB)
      if(w.ordinaryManual){
        if(!manualWasOnPlatform&&w.ordinaryManual.platform)this.update()
        this.hall.clear()
        if(w.ordinaryManual.closed){this.pause();tell('This cab lost its shared rail. Return to the main menu.')}
        return
      }
      if(this.nativeKeilaG)this.keilaGArt?.update(j.clock)
      if(this.nativeKeilaF)this.keilaFArt?.update(j.clock)
      if(nativeA||nativeAaltoB||this.nativeKeilaSide||j.eastWalk||eastStation(j.station.id)||j.mappedWalk)this.hall.clear()
      else if(j.access){
        const walk=j.access
        if(walk.route.lift)this.hall.clear()
        else this.hall.draw(display,w.camera,walk.route,!!a.settings.quality,j.clock,walk.s<8||walk.route.length-walk.s<=9,
          undefined,this.streetSession&&this.physicalDoor(walk.entrance)&&walk.s<8)
      }else if(j.walking&&j.exitDistance()<4.5){
        const door=j.nearestExit()!
        const point=this.points.find(e=>e.entrance===door.id)
        if(!point||point.entrance==='n6901808975'||a.stage.streetAccess?.portals.ownsArtwork(point.station,point.entrance))this.hall.clear()
        else this.hall.draw(display,w.camera,this.layout(point,j.direction),!!a.settings.quality,j.clock,true,'platform')
      }else this.hall.clear()
    }
  }
  dispose(){
    this.network?.dispose()
    if(this.world!==this.network)this.world?.dispose()
    for(const room of this.app.stage.westRooms)room.dispose()
    this.hall.dispose()
    this.entrances.dispose()
    this.aaltoSouthArt?.dispose()
    this.aaltoAArt?.dispose()
    this.keilaGArt?.dispose()
    this.keilaFArt?.dispose()
    this.aaltoBArt?.dispose()
  }
}
