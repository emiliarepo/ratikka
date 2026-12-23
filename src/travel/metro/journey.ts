import {driverDemand,driverReadout,passengerDoorCommand,passengerDoorFrame} from '../driver-controls.js'
import {hakaniemiAccess} from '../../stations/metro/hakaniemi/access.js'
import {centralBankStation} from '../../stations/metro/central/mapped-bank.js'
import {advanceWalkSupport,stationStep,type StationContact} from '../../stations/parts/access/walk-surface.js'
import {sotkatieSetback} from '../../stations/metro/west/layout.js'
import {eastStation} from '../../stations/metro/admission/geometry.js'
import {stepWalker} from '../../core/stride.js'
import {walkingThroughDoor,type Rider} from '../../vehicles/saloon/index.js'
import {nativePassengerAperture} from '../../stations/metro/admission/native-passenger-aperture.js'
import {m300DoorFrame,m300Side,M300_WIDTH} from '../../vehicles/m300/geometry.js'
import {saloonFor,type Crossing} from '../../vehicles/m300/saloon.js'
import {stockGeometry,type MetroStock} from '../../vehicles/metro-stock.js'
import type {JourneyInput,Session,SessionSave} from '../session.js'
import {stationFrame,type Obstacle,type Point,type Station} from '../../stations/parts/platforms/frame.js'
import type {Duty} from './tapiola-service.js'
import type {DrivenCar,ShiftLeg} from '../driver-shift.js'
import {Dispatch,isSavedHolds,type SavedHold} from './dispatch.js'
import {callAt,doorSeconds,shift,type Adjustments,type MetroFrame,type MetroRoute,type MetroRun,type MetroService} from './service.js'

const metroDoors={openSeconds:doorSeconds,closeSeconds:doorSeconds}
// The least time before departure at which doorsAt() still has the doors fully open.
const doorsOpenHold=doorSeconds+.5
// How long a passenger can stay aboard at the last stop before walking out.
// The trains behind wait until then.
const terminusStay=180

export type MetroRole='walk'|'ride'|'drive'
export type DirectionId=0|1
export interface MetroStart {
  mode:MetroRole
  index:number
  direction:DirectionId
  line?:MetroFrame['run']['trip']['line']
  time:number
  entrance?:string
}
export type MetroWalker={x:number;y:number;z:number;bearing:number;pitch:number}
export interface MetroTrainSave {
  stock?:MetroStock
  runId:string
  origin?:{station:string;s:number}
  offset:number
  s:number
  speed:number
  doors:number
  stop?:number
  next:number
  opening:boolean
  rider?:Rider
  turning?:true
}
const mappedRevisions={
  '2000103':'tapiola-concourse-1',
  '2000102':'aalto-entrances-1',
  '2000101':'keilaniemi-halls-1',
  '1000104':'university-ticket-hall-1',
  '1000105':'hakaniemi-halls-1',
  '1000106':'sornainen-kurvi-1',
  '1000108':'kulosaari-island-1',
  '1000109':'herttoniemi-halls-1',
  '1000110':'siilitie-halls-1',
  '1000111':'itakeskus-halls-1',
  '1000112':'myllypuro-1',
  '1000113':'kontula-1',
  '1000114':'mellunmaki-1',
  '1000115':'puotila-1',
  '1000116':'rastila-1',
  '1000117':'vuosaari-1',
  [centralBankStation]:'central-bank-hall-1',
  '1000119':'koivusaari-street-hall-1',
  '1000118':'lauttasaari-street-halls-1',
  '1000101':'ruoholahti-shared-hall-1',
  '1000102':'kamppi-west-hall-1',
  '1000107':'kalasatama-hall-a-both-2',
} as const
const mappedRevision=(id:string)=>Object.hasOwn(mappedRevisions,id)?mappedRevisions[id as keyof typeof mappedRevisions]:undefined
export interface MappedStationWalk {
  readonly contact:StationContact
  contains(at:Point):boolean
  platformDeckAt?(foot:Point):DirectionId|undefined
  blocksNativePlatformAt?(foot:Point):boolean
}
export interface MetroSave {
  v:1
  kind:'metro'
  mode:MetroRole
  direction:DirectionId
  station:string
  stationName:string
  time:number
  person:MetroWalker
  train?:MetroTrainSave
  holds?:SavedHold[]
  /** A driver shift in progress. Player checks and restores it. */
  shift?:unknown
  /** Written by the old detached eastern halls, which this city does not have. */
  eastAccess?:unknown
  surface?:Extract<SessionSave,{mode:'walk'}>
  mappedCentral?:typeof mappedRevisions[keyof typeof mappedRevisions]
}

const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)
const plain=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype

export function isMetroSaveLike(value:unknown):value is MetroSave{
  if(!plain(value))return false
  if(value.v!==1||value.kind!=='metro')return false
  if(value.mode!=='walk'&&value.mode!=='ride'&&value.mode!=='drive')return false
  if(value.direction!==0&&value.direction!==1)return false
  if(typeof value.station!=='string'||!value.station||typeof value.stationName!=='string')return false
  if(!finite(value.time)||value.time<0||value.time>1e7)return false
  const p=value.person
  if(!plain(p)||!finite(p.x)||!finite(p.y)||!finite(p.z)||!finite(p.bearing)||!finite(p.pitch))return false
  if(value.holds!==undefined&&!isSavedHolds(value.holds))return false
  if(value.mappedCentral!==undefined&&(value.mappedCentral!==mappedRevision(value.station)||value.mode!=='walk'||
    value.eastAccess!==undefined))return false
  if(value.mode==='walk')return value.train===undefined
  const t=value.train
  if(!plain(t)||typeof t.runId!=='string'||!t.runId)return false
  if(t.origin!==undefined&&(!plain(t.origin)||typeof t.origin.station!=='string'||!finite(t.origin.s)))return false
  if(!finite(t.offset)||!finite(t.s)||!finite(t.speed)||t.speed<0||!finite(t.doors)||t.doors<0||t.doors>1)return false
  if(t.stock!==undefined&&t.stock!=='M100'&&t.stock!=='M200'&&t.stock!=='M300')return false
  if(t.rider!==undefined&&(!saloonFor(t.stock).valid(t.rider)||value.mode!=='ride'&&t.turning!==true))return false
  if(typeof t.next!=='number'||!Number.isInteger(t.next)||typeof t.opening!=='boolean')return false
  if(t.turning!==undefined)return t.turning===true&&value.mode==='drive'&&t.next===-1&&
    t.doors===0&&!t.opening&&t.stop===undefined
  if(t.next<0)return false
  if(t.stop!==undefined&&(typeof t.stop!=='number'||!Number.isInteger(t.stop)||t.stop<0))return false
  return true
}

// The old Ruoholahti–Kulosaari and new Koivusaari–Kulosaari timetables
// share trip IDs. Adding stops at the *start* of a route also changes
// every eastbound track distance. Never shift a ten-stop save twice.
function locateTrain(t:MetroTrainSave,station:string,route:MetroService['routes'][number]){
  const {stops}=route
  let origin=t.origin
  const ruoholahti=stops.findIndex(s=>s.station==='1000101')
  if(!origin&&ruoholahti>=2&&stops[ruoholahti-2].station==='1000119'&&stops[ruoholahti-1].station==='1000118'){
    // Legacy public v1 didn't store an origin. Match the occupied
    // platform by ID, or a moving train against its old track interval.
    const i=stops.findIndex(s=>s.station===station)
    const legacy=t.stop!==undefined?t.stop+ruoholahti===i:
      t.next<=i||t.s<stops[t.next-1]?.s-12
    if(i>=ruoholahti&&legacy)origin={station:'1000101',s:353.279}
  }
  const kulosaari=stops.findIndex(s=>s.station==='1000108')
  if(!origin&&kulosaari>0&&/^10001(09|10|11)$/.test(stops[0].station)){
    // All shipped westbound archives before the origin-aware save and
    // this eastern extension begin at the same Kulosaari chainage.
    // The branch cannot reinterpret a legacy save as boarding ahead of
    // Kulosaari; refuse if its old station/index do not agree.
    const launch=stops.findIndex(s=>s.station===station)
    if(launch<kulosaari||t.next+kulosaari>=stops.length||
      t.stop!==undefined&&t.stop+kulosaari!==launch)return
    origin={station:'1000108',s:352.955}
  }
  if(!origin)return t
  const prefix=stops.findIndex(s=>s.station===origin.station)
  if(prefix<0)return
  const s=t.s+(stops[prefix].s-origin.s)
  const next=t.next+prefix,stop=t.stop===undefined?undefined:t.stop+prefix
  if(next>=stops.length||stop!==undefined&&stops[stop]?.station!==station)return
  if(s<stops[0].s-12||s>stops.at(-1)!.s+12)return
  return {...t,s,next,stop}
}

const platformEndClearance=.55
// How far outside the train door the platform can begin, for its widest gaps.
const doorsteps=[.62,.7,.78,.86]

export function berthTolerance(station:Station,direction:DirectionId,stock?:MetroStock){
  const platform=station.platform
  const length=(a:number,b:number)=>Math.hypot(platform[a][0]-platform[b][0],platform[a][2]-platform[b][2])
  const span=Math.min(length(0,1),length(2,3))
  const train=stockGeometry(stock)
  const clear=span/2-sotkatieSetback(station)-platformEndClearance-train.doors.at(-1)!-train.doorWidth/2
  const nominal=Math.min(12,Math.max(0,Math.floor(clear)))
  // Measured on the actual articulated mesh, both jambs on every door.
  // Taper loss exceeds 20 cm at +5.4 m (Siilitie E), -5.6 m (Siilitie W)
  // and -5.4 m (Itäkeskus W). Leave space for sub-sample variation.
  return station.id==='1000110'||station.id==='1000111'&&direction===1?Math.min(5,nominal):nominal
}

function restoredTurn(save:MetroSave,service:MetroService,changes:Adjustments){
  const t=save.train,pocket=service.tapiola
  if(!t?.turning||!pocket||save.station!==service.routes[0].stops[service.routes[0].tapiola].station)return
  const run=service.routes[save.direction].runs.find(r=>r.id===t.runId)
  const duty=run&&pocket.duty(run)
  if(!duty)return
  const d=pocket.timing(duty,t.offset,changes),time=save.time-t.offset
  if(time<d.times[0]||time>=d.end)return
  if(t.rider&&(save.direction!==1||!pocket.atPivot(d,time)))return
  const frame=pocket.frame(d,time,t.offset,save.direction)
  if(frame.run!==run||Math.abs(frame.s-t.s)>.001||Math.abs(frame.speed-t.speed)>.001)return
  return {duty,frame}
}

function savedCorridor(save:MetroSave,service:MetroService){
  return service.corridors.find(pair=>save.train?pair[save.direction].runs.some(r=>r.id===save.train?.runId):
    pair[save.direction].stations.some(s=>s.id===save.station))
}

export function isMetroSave(value:unknown,service:MetroService):value is MetroSave{
  if(!isMetroSaveLike(value)||value.eastAccess!==undefined)return false
  const routes=savedCorridor(value,service)
  if(!routes)return false
  const route=routes[value.direction]
  if(!route.stations.some(s=>s.id===value.station))return false
  if(!value.train)return true
  const t=value.train
  if(t.stock!==undefined&&!route.runs.some(run=>run.id===t.runId&&run.stock===t.stock))return false
  if(t.turning){
    const dispatch=new Dispatch(service)
    return dispatch.load(service,value.holds??[])&&!!restoredTurn(value,service,dispatch.changes)
  }
  if(t.next>=route.stops.length)return false
  if(t.stop!==undefined&&t.stop>=route.stops.length)return false
  const pose=locateTrain(t,value.station,route)
  const run=route.runs.find(r=>r.id===t.runId)
  if(!pose||!run||pose.next<run.first||pose.next>run.last||
    pose.stop!==undefined&&(pose.stop<run.first||pose.stop>run.last))return false
  if(value.mode==='drive'){
    // Manual authority never extends beyond the signed passenger berths,
    // even if a save was edited to name one of the fitted branch poses.
    if(pose.s<route.stops[run.first].s-.001||pose.s>route.stops[run.last].s+.001) return false
    if(pose.stop===undefined)return pose.doors===0&&!pose.opening
    if(pose.speed!==0||Math.abs(pose.s-route.stops[pose.stop].s)>berthTolerance(route.stations[pose.stop],value.direction,t.stock)+.00001)return false
  }
  return true
}

// Compare the saved state to the exact clock and dispatch decisions
// that Ride will sample, without moving the player, reinterpreting a
// delayed train as Drive, or manufacturing missing historical holds.
function rideTimetableMatches(route:MetroRoute,run:MetroRun,t:MetroTrainSave,clock:number,holds:Adjustments){
  const step=1/60,positionSlop=.075
  const at=route.sample(run,clock,t.offset,holds),next=route.sample(run,clock+step,t.offset,holds)
  const travel=next.s-t.s,maxTravel=Math.max(at.speed,next.speed)*step+positionSlop
  return !at.path&&!next.path&&Math.abs(at.s-t.s)<=positionSlop&&
    Math.abs(at.speed-t.speed)<=.25&&Math.abs(at.doors-t.doors)<=.15&&at.stop===t.stop&&
    travel>=-positionSlop&&travel<=maxTravel
}

const other=(d:DirectionId):DirectionId=>d===0?1:0

export class MetroJourney {
  mode:MetroRole='walk'
  rate=1
  direction:DirectionId=0
  clock=0
  person:MetroWalker={x:0,y:0,z:0,pitch:0,bearing:0}
  train?:MetroFrame
  station:Station
  readonly handle={power:0,brake:0}
  private held=false
  private emergency=false
  private opening=false
  private islands
  private velocity={x:0,z:0}
  private dispatch:Dispatch
  rider?:Rider
  private transit?:{movement:Crossing;to:MetroRole|'aisle';foot?:MetroWalker}
  get crossing(){return this.transit?.movement}
  /** The driver's eyes on their way to the seat. The controls already answer. */
  settling?:{rider:Rider;movement:Crossing}
  /** Reduced motion places the player at the end of a move at once. */
  still=false
  private legacy?:{run:MetroRun;offset:number}
  stockFor(frame:MetroFrame):MetroStock{
    return this.legacy?.run===frame.run&&this.legacy.offset===frame.offset?'M300':frame.run.stock??'M300'
  }
  private get stock(){return this.train?this.stockFor(this.train):'M300'}
  private get saloon(){return saloonFor(this.stock)}
  get needsFrontCar(){return this.mode==='ride'&&!!this.rider&&!this.saloon.connectedToCab(this.rider)}
  get canReachCab(){return !this.rider||this.saloon.atDrivingEnd(this.rider)}
  private turn?:Duty

  constructor(readonly service:MetroService,readonly obstacles:readonly Obstacle[],
    private readonly eastPlatform?:(id:string,direction:DirectionId,foot:Point,to?:Point)=>boolean,
    private readonly mappedWalks:ReadonlyMap<string,MappedStationWalk>=new Map(),
    fixtures?:(id:string)=>readonly Obstacle[]|undefined){
    this.dispatch=new Dispatch(service)
    this.station=service.stations[0]
    const decks=new Set(service.corridors.flat().flatMap(r=>r.stations))
    this.islands=new Map([...decks].map(s=>{
      let cached:Obstacle[]|undefined
      return [s,{...stationFrame(s),get obstacles(){
        return cached??=[...obstacles.filter(o=>o.stationId===s.id),...fixtures?.(s.id)??[]]
      }}]
    }))
  }
  leaveControl(){
    this.mode='walk'
    this.rate=1
    this.rider=this.transit=this.settling=this.train=this.turn=undefined
    this.velocity={x:0,z:0}
  }
  get walkVelocity(){return {...this.velocity}}
  setWalkVelocity(value:{x:number;z:number}){Object.assign(this.velocity,value)}
  private selected?:MetroService['routes']
  get routes(){return this.selected??this.service.routes}
  get route(){return this.routes[this.direction]}
  routeFor(direction:DirectionId,run:MetroRun){
    return this.service.corridors.find(pair=>pair[direction].runs[run.order]===run)?.[direction]??this.routes[direction]
  }
  get walking(){return this.mode==='walk'}
  hasRoom(station:string){return this.mappedWalks.has(station)}
  get mappedWalk(){return this.mappedWalks.get(this.station.id)}
  private get mappedDeckOffset(){
    const offset=this.person.y-this.station.platform[0][1]
    return Math.abs(offset)
  }
  get aboveMappedPlatform(){
    if(!this.mappedWalk||!this.walking)return false
    if(this.mappedDeckOffset>.12)return true
    const {x,y,z}=this.person
    return !!this.mappedWalk.contact.ownsFloor?.([x,y,z])
  }
  get changes(){return this.dispatch.changes}
  checkpoint(city:Session):MetroSave|null{
    const snap=this.save()
    if(!snap||!city.shareWalk(this.clock,this.person))return null
    const surface=city.save()
    return surface?.mode==='walk'?{...snap,surface}:null
  }
  streetCheckpoint(surface:SessionSave):SessionSave & {metroHolds?:SavedHold[]}{
    const metroHolds=this.dispatch.save(this.service,surface.time)
    return metroHolds.length?{...surface,metroHolds}:surface
  }
  loadStreet(options:unknown){
    const holds=plain(options)&&options.metroHolds!==undefined?options.metroHolds:[]
    const dispatch=new Dispatch(this.service)
    if(!isSavedHolds(holds)||!dispatch.load(this.service,holds))return false
    this.dispatch=dispatch
    return true
  }
  seconds(f:MetroFrame,i:number){
    return callAt(f.run,i).depart+f.offset+shift(f.run,f.offset,i,this.changes)-this.clock
  }
  index(direction=this.direction){return this.routes[direction].stations.findIndex(s=>s.id===this.station.id)}
  private faceTrack(index:number){
    const p=this.route.pose(this.route.stops[index].s)
    this.person.bearing=Math.atan2(p.x-this.person.x,this.person.z-p.z)
  }
  start(options:MetroStart,street?:{person:MetroWalker;velocity:{x:number;z:number}}){
    if(this.service.corridors.length>1){
      this.selected=options.entrance?this.service.corridors.find(pair=>pair[options.direction].stations.some(s=>s.entrances.some(e=>e.id===options.entrance))):
        options.line?this.service.forLine(options.line):this.selected
    }
    const route=this.routes[options.direction]
    const station=route.stations[options.index]
    if(!station||!Number.isFinite(options.time))throw Error('Choose a metro station and departure')
    if(options.mode!=='walk'&&options.index===route.stops.length-1)throw Error('Choose an earlier metro stop')
    if(options.entrance&&hakaniemiAccess(this.service.serviceDate,station.id,options.entrance)!=='platform')
      throw Error('This Hakaniemi door does not serve the Metro platform. Use Toisen linjan A or Porthaninkatu B.')
    this.legacy=undefined
    this.direction=options.direction
    this.clock=options.time
    this.station=station
    this.mode=options.mode
    this.rate=1
    this.rider=undefined
    this.transit=undefined
    this.turn=undefined
    this.velocity={x:0,z:0}
    this.handle.power=this.handle.brake=0
    if(!street)this.dispatch=new Dispatch(this.service)
    this.train=undefined
    if(street){
      if(!this.walking||!options.entrance)throw Error('A street arrival needs a walkable door')
      this.person=street.person
      this.setWalkVelocity(street.velocity)
      return
    }
    const entrance=station.entrances.find(e=>e.id===options.entrance)??station.entrances[0]
    const [x,y,z]=entrance?.landing??this.islands.get(station)!.centre
    this.person={x,y,z,bearing:0,pitch:-.07}
    this.faceTrack(options.index)
    if(this.walking)return
    const {run,offset,depart}=this.route.next(options.index,this.clock,undefined,options.line)
    this.clock=depart-8
    this.train=this.route.sample(run,this.clock,offset)
    if(this.mode==='ride')this.rider={x:0,z:-this.saloon.leadingDoor,bearing:0,pitch:-.08}
    this.opening=true
  }
  save():MetroSave|null{
    const {x,y,z}=this.person,at:Point=[x,y,z],contact=this.walking?this.mappedWalk?.contact:undefined
    if(this.transit||contact?.canSave?.(at)===false)return null
    const mapped=this.walking&&(this.mappedDeckOffset>.025||contact?.ownsFloor?.(at))?this.mappedWalk:undefined
    const revision=mapped?mappedRevision(this.station.id):undefined
    if(mapped&&(!revision||!this.validMappedPose(this.person,mapped)))return null
    const base:MetroSave={
      v:1,kind:'metro',mode:this.mode,direction:this.direction,
      station:this.station.id,stationName:this.station.fi,time:this.clock,
      person:{...this.person},
    }
    if(revision)base.mappedCentral=revision
    const holds=this.dispatch.save(this.service,this.clock)
    if(holds.length)base.holds=holds
    if(this.mode==='walk'||!this.train)return base
    const f=this.train
    return {
      ...base,
      train:{
        origin:{station:this.route.stops[0].station,s:this.route.stops[0].s},
        ...(this.stock!=='M300'?{stock:this.stock}:{}),
        runId:f.run.id,offset:f.offset,s:f.s,speed:f.speed,doors:f.doors,
        ...(f.stop!==undefined?{stop:f.stop}:{}),
        next:f.next,opening:this.opening,
        ...(this.rider?{rider:{...this.rider}}:{}),
        ...(this.turn?{turning:true}:{}),
      },
    }
  }
  private validMappedPose(p:MetroWalker,mapped:MappedStationWalk|undefined){
    if(!mapped?.contains([p.x,p.y,p.z])||mapped.contact.canSave?.([p.x,p.y,p.z])===false)return false
    const q=stationStep(mapped.contact,p,p.x,p.z)
    return !!q&&Math.abs(q[1]-p.y)<.045
  }
  restore(save:MetroSave):boolean{
    if(!isMetroSave(save,this.service))return false
    const routes=savedCorridor(save,this.service)!
    if(save.mappedCentral&&!this.validMappedPose(save.person,this.mappedWalks.get(save.station)))return false
    const dispatch=new Dispatch(this.service)
    if(!dispatch.load(this.service,save.holds??[]))return false
    const route=routes[save.direction]
    const turn=restoredTurn(save,this.service,dispatch.changes)
    const t=save.train&&(turn?save.train:locateTrain(save.train,save.station,route))
    const run=t&&route.runs.find(r=>r.id===t.runId)
    if(save.train&&(!run||!t))return false
    if(save.mode==='ride'&&run&&t&&!rideTimetableMatches(route,run,t,save.time,dispatch.changes))
      return false
    const station=route.stations.find(s=>s.id===save.station)
    if(!station)return false
    const person={...save.person}
    if(save.mode==='walk'&&!save.mappedCentral&&
       this.hasRoom(station.id)&&(Math.abs(person.y-station.platform[0][1])>.025||this.footing(station,save.direction,person.x,person.z)!=='clear'))return false
    let landing:Point|undefined
    // Never transport a rider, or move a valid walking save. An older walk
    // can now be inside a new wall; only consider exits on this exact deck.
    if(save.mode==='walk'&&!save.mappedCentral&&Math.abs(person.y-station.platform[0][1])<.025&&
       this.footing(station,save.direction,person.x,person.z)==='blocked'){
      let nearest=Infinity
      for(const entry of station.entrances){
        const [x,y,z]=entry.landing,d=Math.hypot(person.x-x,person.z-z)
        if(d>=nearest||Math.abs(y-station.platform[0][1])>=.025||
           this.footing(station,save.direction,x,z)!=='clear')continue
        landing=entry.landing
        nearest=d
      }
      if(!landing)return false
      ;[person.x,person.y,person.z]=landing
    }
    this.legacy=t&&run&&t.stock===undefined&&run.stock!=='M300'?{run,offset:t.offset}:undefined
    this.selected=routes
    this.direction=save.direction
    this.clock=save.time
    this.station=station
    this.mode=save.mode
    this.rate=1
    this.velocity={x:0,z:0}
    this.handle.power=this.handle.brake=0
    this.dispatch=dispatch
    this.turn=turn?.duty
    this.rider=t?.rider?{...t.rider}:undefined
    this.transit=this.settling=undefined
    this.person=person
    if(save.mode==='walk'||!t||!run){
      this.train=undefined
      this.opening=false
      return true
    }
    this.train=turn?.frame??{
      run,offset:t.offset,s:t.s,speed:t.speed,doors:t.doors,
      stop:t.stop,next:t.next,
    }
    this.opening=t.opening
    return true
  }
  next(direction:DirectionId=this.direction){
    const i=this.index(direction),route=this.routes[direction]
    if(i===route.stops.length-1)return
    let slot=route.next(i,this.clock+2,this.changes)
    for(const pair of this.service.corridors){
      const other=pair[direction]
      if(other===route||other.stops[i].station!==this.station.id)continue
      const next=other.next(i,this.clock+2,this.changes)
      if(next.depart<slot.depart)slot=next
    }
    return slot
  }

  wait(direction?:DirectionId){
    if(!this.walking||this.aboveMappedPlatform)return false
    const stay=!!this.station.platforms
    if(stay&&direction!==undefined&&direction!==this.direction)return false
    let selected=direction??this.nearerTrack()
    if(!stay&&!this.next(selected))selected=other(selected)
    const slot=this.next(selected)
    if(!slot)return false
    this.direction=selected
    this.selected=this.service.corridors.find(pair=>pair[selected].runs[slot.run.order]===slot.run)
    this.station=this.route.stations[this.index()]
    this.clock=Math.max(this.clock,slot.depart-8)
    return true
  }
  nearerTrack():DirectionId{
    if(this.station.platforms)return this.direction
    const island=this.islands.get(this.station)!
    const [, ,z]=island.local([this.person.x,this.person.y,this.person.z])
    return z>0?0:1
  }
  private boarding(){
    if(!this.walking||this.aboveMappedPlatform)return
    const dir=this.nearerTrack(),i=this.index(dir)
    const f=this.frames(dir).find(r=>r.stop===i&&i<r.run.last&&r.doors>.94&&this.routeFor(dir,r.run).stops[i].station===this.station.id)
    if(!f)return
    const route=this.routeFor(dir,f.run)
    if(f.speed!==0||this.footing(route.stations[i],dir,this.person.x,this.person.z)!=='clear')return
    const side=route.stops[i].side,rail=f.path??route
    const {x,y,z}=this.person
    const geometry=stockGeometry(this.stockFor(f))
    for(const [doorIndex,door] of geometry.doors.entries()){
      const gap=nativePassengerAperture({geometry,rail,s:f.s,doorIndex,side,openness:f.doors,speed:f.speed,foot:[x,y,z]},
        p=>this.nativePlatformFoot(dir,i,p))
      if(!gap)continue
      const axis=m300DoorFrame(rail,f.s,doorIndex,side,f.doors,geometry)!
      const bearing=Math.atan2(axis.forward.x,-axis.forward.z)
      const speed=this.velocity.x*axis.out.x+this.velocity.z*axis.out.z
      return {dir,f,door,gap,bearing,speed}
    }
  }
  canBoard(){return !!this.boarding()}
  nativePlatformFoot(direction:DirectionId,index:number,foot:readonly [number,number,number]){
    const station=this.routes[direction].stations[index]
    return !!station&&foot.every(Number.isFinite)&&Math.abs(foot[1]-station.platform[0][1])<=.025&&
      this.footing(station,direction,foot[0],foot[2])==='clear'
  }
  board(){
    const at=this.boarding()
    if(!at)return false
    this.direction=at.dir
    this.selected=this.service.corridors.find(pair=>pair[at.dir].runs[at.f.run.order]===at.f.run)
    this.train=at.f
    const side=at.gap.side
    this.rider={x:m300Side(side)*(M300_WIDTH/2+at.gap.lateral),z:-at.door-at.gap.along,
      pitch:this.person.pitch,bearing:this.person.bearing-at.bearing}
    this.transit={movement:this.saloon.stepIntoTrain(this.rider,side),to:'ride'}
    this.mode='ride'
    this.velocity={x:0,z:0}
    return true
  }
  get canTakeOver(){
    if(this.turn)return !this.transit&&this.direction===1&&!!this.rider&&this.returnCabDistance<=1
    return !this.transit&&this.canReachCab&&this.mode==='ride'&&this.train?.stop!==undefined&&this.train.doors>=.95&&
      this.train.stop!==this.train.run.last
  }
  /** At the cab door and looking at it. Turning to the passenger door offers the platform. */
  get facingControls(){return this.canTakeOver&&!!this.rider&&Math.cos(this.rider.bearing)>.7}
  takeOver(){
    if(!this.canTakeOver)return false
    this.rate=1
    if(this.turn&&this.rider){
      const p=this.rider
      this.direction=0
      p.x=-p.x;p.z=-p.z;p.bearing-=Math.PI
      this.velocity={x:0,z:0}
      this.advanceTurn(this.train!.offset)
    }else this.opening=true
    if(this.rider)this.settling={rider:this.rider,movement:this.saloon.reachControls(this.rider)}
    this.rider=undefined
    this.mode='drive'
    return true
  }
  private platformLanding(nearest=false){
    const f=this.train
    if(this.transit||f?.stop===undefined||f.speed!==0||f.doors<.94)return
    const {stop}=f,station=this.route.stations[stop],rider=this.rider
    const door=!rider?this.saloon.leadingDoor:nearest?this.saloon.nearestDoor(rider):this.saloon.besideDoor(rider)
    if(door===undefined)return
    const side=this.route.stops[stop].side
    const geometry=stockGeometry(this.stock)
    const axis=m300DoorFrame(f.path??this.route,f.s,geometry.doors.indexOf(door),side,f.doors,geometry)
    if(!axis)return
    const along=rider&&!nearest?-rider.z-door:0
    if(Math.abs(along)+.21>axis.clearHalf)return
    const centre=axis.sill.addScaledVector(axis.forward,along),y=station.platform[0][1]
    if(Math.abs(centre.y-y)>.195)return
    for(const out of [1.12,.91,1.35]){
      const x=centre.x+axis.out.x*out,z=centre.z+axis.out.z*out
      if(!this.nativePlatformFoot(this.direction,stop,[x,y,z]))continue
      // A wall or a railing can start beside the train, with floor behind it. Only a place that
      // can be walked to from the platform edge is on the passenger's side of it.
      const beside=(d:number):Point=>[centre.x+axis.out.x*d,y,centre.z+axis.out.z*d]
      const edge=doorsteps.find(d=>this.nativePlatformFoot(this.direction,stop,beside(d)))??out,n=Math.ceil((out-edge)/.1)
      let at:Point|undefined=beside(edge)
      for(let i=1;at&&i<=n;i++){
        const [u,,w]=beside(edge+(out-edge)*i/n)
        at=this.stepTo(station,this.direction,at,u,w)?.to
      }
      if(!at)continue
      const bearing=Math.atan2(axis.forward.x,-axis.forward.z)
      return {out,side,station,door:nearest?door:undefined,foot:{x,y,z,bearing,pitch:0}}
    }
  }
  canAlight(){return !!this.platformLanding()}
  /** Leave at once for this place on the platform beside an open door. */
  leaveTrain(foot:MetroWalker){
    if(!this.platformLanding())return false
    this.leaveControl()
    this.person={...foot}
    return true
  }
  /** The platform beside the open door the rider stands at. */
  get doorFoot(){return this.platformLanding()?.foot}
  alight(bearing=0,pitch=-.12,nearest=false){
    const landing=this.platformLanding(nearest)
    if(!landing)return false
    this.rate=1
    this.rider??=this.saloon.leaveControls(bearing,pitch)
    const movement=this.saloon.stepOutside(this.rider,this.mode==='drive',landing.side,landing.out,landing.door)
    this.settling=undefined
    this.transit={movement,to:'walk',foot:landing.foot}
    this.velocity={x:0,z:0}
    return true
  }
  private berthTolerance(index:number){
    return berthTolerance(this.route.stations[index],this.direction,this.stock)
  }
  get turning(){return !!this.turn}
  get changingEnds(){return !!this.turn&&!!this.rider}
  get returnCabDistance(){return this.rider?Math.max(0,this.saloon.leadingDoor-this.rider.z):0}
  get canChangeCab(){
    const pocket=this.service.tapiola,f=this.train
    return !!(this.turn&&!this.rider&&pocket&&f&&this.direction===1&&
      pocket.atPivot(pocket.timing(this.turn,f.offset,this.changes),this.clock-f.offset))
  }
  get shuntWait(){
    const pocket=this.service.tapiola,f=this.train
    if(!this.turn||!pocket||!f||f.speed||this.rider||this.canChangeCab)return 0
    const {times}=pocket.timing(this.turn,f.offset,this.changes)
    const t=this.clock-f.offset
    return Math.ceil((times.find(s=>s>t)??t)-t)
  }
  get turnbackGap(){
    const f=this.train
    if(this.mode!=='drive'||this.direction!==1||!f||
       f.stop!==f.run.last||f.speed!==0||f.doors!==0||this.opening||
       this.seconds(f,f.stop)>1e-6||!this.service.tapiola?.duty(f.run))return
    return this.route.stops[f.stop].s-f.s
  }
  get canTurn(){return this.turnbackGap===0}
  reverse(bearing=0,pitch=-.12){
    const f=this.train,pocket=this.service.tapiola
    if(!f||!pocket)return false
    if(this.canChangeCab){
      this.rider=this.saloon.leaveControls(bearing,pitch)
      this.transit={movement:this.saloon.enterSaloon(this.rider),to:'aisle'}
      this.velocity={x:0,z:0}
    }else if(this.canTurn){
      this.turn=pocket.duty(f.run)
    }else return false
    this.advanceTurn(f.offset)
    return true
  }
  private advanceTurn(offset:number){
    const pocket=this.service.tapiola!,duty=this.turn!
    if(this.direction===1||this.rider)this.dispatch.waitForCab(duty,offset,this.clock+.05)
    const d=pocket.timing(duty,offset,this.changes),t=this.clock-offset
    this.handle.power=0
    this.handle.brake=1
    if(t<d.end){
      this.train=pocket.frame(d,t,offset,this.direction)
      return
    }
    this.turn=undefined
    this.train=this.route.sample(d.output,this.clock,offset,this.changes)
    this.station=this.route.stations[d.output.first]
    this.dispatch.protect(this.route,this.train,this.clock,'arrive')
  }
  doorCommand(){
    const f=this.train
    if(this.mode!=='drive'||this.transit||!f||this.turn)return
    const action=passengerDoorCommand(this.opening,f.speed===0,f.stop!==undefined&&
      Math.abs(f.s-this.route.stops[f.stop].s)<=this.berthTolerance(f.stop))
    if(action==='opening'||action==='closing')this.opening=action==='opening'
    return action
  }
  toggleDoors(){
    const result=this.doorCommand()
    return result==='opening'||result==='closing'
  }
  lift(apply=false){
    const p=this.person
    return this.walking?this.mappedWalk?.contact.interaction?.([p.x,p.y,p.z],apply):undefined
  }
  /** The driven train as a driver shift sees it. Its stops are those of this run. */
  drivenCar():DrivenCar|null{
    const f=this.train
    if(this.mode!=='drive'||!f||this.turn)return null
    const {run,s,speed,doors}=f
    const at=this.route.stops.findIndex((stop,i)=>i>=run.first&&i<=run.last&&Math.abs(stop.s-s)<=12)
    // The train control system keeps to the speed limit by itself.
    return {stop:at<0?-1:at-run.first,speed,doorsOpen:doors>.78,held:this.held,harsh:this.emergency&&speed>0,fast:false,slipping:false}
  }
  /** This run as a trip of a driver shift. */
  shiftLeg():ShiftLeg|null{
    const f=this.train
    if(this.mode!=='drive'||!f)return null
    const calls=Array.from({length:f.run.last-f.run.first+1},(_,i)=>callAt(f.run,f.run.first+i))
    return {key:f.run.id,line:f.run.trip.line,arrive:calls.map(c=>Math.round(c.arrive+f.offset)),depart:calls.map(c=>Math.round(c.depart+f.offset))}
  }
  get doorOpen(){return this.opening}
  get manualReadout(){
    const f=this.train
    return driverReadout(f?.speed??0,this.turn?50:f?Math.round(this.route.limit(f.s)*3.6):0,this.opening,f?.doors??0)
  }
  private scheduled(direction:DirectionId,clock:number){
    const returns=this.service.tapiola?.frames(clock,direction,this.changes)??[]
    return [...this.service.corridors.flatMap(pair=>pair[direction].at(clock,this.changes)).filter(f=>!returns.some(x=>x.run===f.run&&x.offset===f.offset)),...returns]
  }
  /** Every train but the player's own at another moment, for the map of a paused trip. */
  onward(clock:number){
    const own=[this.train?.run.id,this.turn?.input.id,this.turn?.output.id]
    return ([0,1] as const).flatMap(direction=>this.scheduled(direction,clock).filter(f=>!own.includes(f.run.id))
      .map(f=>({line:f.run.trip.line,pose:(f.path??this.routeFor(direction,f.run)).pose(f.s)})))
  }
  frames(direction:DirectionId){
    const rows=this.scheduled(direction,this.clock)
    if(this.turn&&this.train){
      const other=rows.filter(row=>row.run!==this.turn!.input&&row.run!==this.turn!.output)
      if(this.direction===direction)other.push(this.train)
      return other
    }
    const f=this.train
    if(!f||this.direction!==direction||this.mode!=='drive')return rows
    return [...rows.filter(row=>row.run.id!==f.run.id),f]
  }
  private footing(station:Station,direction:DirectionId,x:number,z:number){
    if(this.mappedWalks.get(station.id)?.blocksNativePlatformAt?.([x,station.platform[0][1],z]))return 'blocked'
    const island=this.islands.get(station)!
    const [u,,v]=island.local([x,station.platform[0][1],z])
    if(this.eastPlatform&&eastStation(station.id)){
      // The four-corner route envelope cannot stand in for the as-built
      // taper/edges, stair wells, floor height and both Itis islands.
      if(!this.eastPlatform(station.id,direction,[x,station.platform[0][1],z]))return 'outside'
      return island.obstacles.some(o=>(o.x-x)**2+(o.z-z)**2<(o.radius+.25)**2)?'blocked':'clear'
    }
    if(u<platformEndClearance||u>island.length-platformEndClearance||Math.abs(v)>island.half(u)-.45)return 'outside'
    if(station.platforms&&island.half(u)+(direction===0?v:-v)>3.95)return 'outside'
    const [px,,pz]=island.world([u,0,v])
    if(Math.hypot(px-x,pz-z)>.025)return 'outside'
    return island.obstacles.some(o=>(o.x-x)**2+(o.z-z)**2<(o.radius+.25)**2)?'blocked':'clear'
  }
  /** Where one step towards x and z leads in a station, if nothing is in the way. */
  private stepTo(station:Station,direction:DirectionId,[fx,y,fz]:Point,x:number,z:number):{to:Point;mapped:boolean}|undefined{
    const mapped=this.mappedWalks.get(station.id)
    if(mapped){
      const inBank=mapped.contains([x,y,z]),floor=station.platform[0][1]
      if(inBank||Math.abs(y-floor)>.12){
        const to=stationStep(mapped.contact,{x:fx,y,z:fz,bearing:0,pitch:0},x,z)
        return to&&(inBank||Math.abs(to[1]-floor)<=.12)?{to,mapped:true}:undefined
      }
    }
    if(this.footing(station,direction,x,z)!=='clear')return
    if(this.eastPlatform&&eastStation(station.id)&&!this.eastPlatform(station.id,direction,[fx,y,fz],[x,y,z]))return
    return {to:[x,y,z],mapped:false}
  }
  move(p:MetroWalker,dx:number,dz:number){
    const step=this.stepTo(this.station,this.direction,[p.x,p.y,p.z],p.x+dx,p.z+dz)
    if(!step)return false
    const deck=step.mapped?this.mappedWalk?.platformDeckAt?.(step.to):undefined
    if(deck!==undefined&&deck!==this.direction){
      const station=this.routes[deck].stations[this.index(deck)]
      if(!station)return false
      this.direction=deck
      this.station=station
    }
    ;[p.x,p.y,p.z]=step.to
    return true
  }
  private manual(f:MetroFrame,dt:number,input:JourneyInput){
    const doors=passengerDoorFrame(f.doors,this.opening,0,dt,metroDoors)
    f.doors=doors.doors
    // Both the currently playable cab and any mounted Metro cab use
    // the same interlocked input as trams. Dispatch and stock physics
    // remain separate from the operator-command decision.
    const {brake,traction:power,emergency}=driverDemand(input,doors.locked)
    this.handle.brake=brake
    this.handle.power=power
    this.emergency=emergency
    this.held=false
    if(f.stop!==undefined){
      const wait=this.seconds(f,f.stop)
      const final=f.stop===f.run.last
      if(doors.locked||!power||brake||wait>0||final&&f.s>=this.route.stops[f.stop].s)return
      f.next=final?f.stop:f.stop+1
      f.stop=undefined
    }
    const last=f.run.last
    const endS=this.route.stops[last].s
    const toEnd=Math.max(0,endS-f.s)
    const acceleration=emergency?-1.5:brake?-1.25*brake:power?1.12*power:-.045
    const at=f.s+dt*(f.speed+dt*1.12/2)
    // Protect the train ahead and the terminal boundary, never auto-serve
    // an intermediate platform. Treat the leader's current rear as a
    // stationary obstruction; the envelope opens as it moves away.
    const room=this.dispatch.clearance(this.route,f,this.clock)
    this.held=room<=f.speed*f.speed/(2*1.12)+40
    // Fit this tick's trapezoidal travel plus braking distance in the gap:
    // dt*(v0+v)/2 + v²/(2a) <= room. This avoids a last-frame brake spike.
    const half=1.12*dt/2
    const following=Math.max(0,Math.sqrt(half*half+2*1.12*Math.max(0,room-f.speed*dt/2))-half)
    const ceiling=Math.min(following,Math.sqrt(2*1.12*toEnd),this.route.speedCeiling(at),this.route.limit(f.s))
    const speed=Math.max(0,Math.min(ceiling,f.speed+dt*acceleration))
    const distance=dt*(speed+f.speed)/2
    if(toEnd<=Math.min(room,distance)+.005){
      f.speed=0;f.s=endS;f.stop=last;f.next=last
      this.station=this.route.stations[last]
      return
    }
    f.s+=Math.min(room,distance)
    f.speed=speed<1e-7?0:speed
    while(f.next<last&&f.s>this.route.stops[f.next].s+12)f.next++
    if(f.speed===0){
      const hit=this.route.stops.findIndex((stop,i)=>Math.abs(stop.s-f.s)<=this.berthTolerance(i))
      if(hit>=0){
        f.stop=hit
        f.next=Math.min(last,hit+1)
        this.station=this.route.stations[hit]
      }
    }
  }
  private stepCrossing(f:MetroFrame,dt:number,input:JourneyInput){
    const rider=this.rider!,crossing=this.transit!
    rider.bearing+=(input.turn??0)*dt
    this.handle.power=0
    this.handle.brake=1
    if(!this.turn)this.dispatch.protect(this.route,f,this.clock+doorsOpenHold)
    if(!crossing.movement.advance(this.still?Infinity:dt))return
    if(crossing.foot){
      const foot=crossing.foot
      Object.assign(this.person,foot,{bearing:foot.bearing+rider.bearing,pitch:rider.pitch})
      if(this.mode==='drive')this.dispatch.protect(this.route,f,this.clock,'alight')
      this.train=undefined
    }
    if(crossing.to!=='aisle'){
      if(crossing.to!=='ride')this.rider=undefined
      this.mode=crossing.to
    }
    this.transit=undefined
  }
  advance(dt:number,input:JourneyInput,rate=1){
    if(!(dt>0&&Number.isFinite(dt)))return
    dt*=rate
    const steps=Math.ceil(60*dt),tick=dt/steps
    for(let k=0;k<steps;k++){
      this.clock+=tick
      const f=this.train
      if(!f){
        const c=advanceWalkSupport(this.mappedWalk?.contact,this.person,tick)
        if(c)this.move(this.person,c.x*tick,c.z*tick)
        stepWalker(this.person,this.velocity,input,tick,this)
        if(Math.hypot(this.velocity.x,this.velocity.z)>.1){
          const at=this.boarding(),gap=at?.gap
          if(gap&&walkingThroughDoor(gap.lateral+.62,gap.along,gap.clearHalf,at.speed!))this.board()
        }
        continue
      }
      if(this.settling?.movement.advance(this.still?Infinity:tick/rate))this.settling=undefined
      if(this.transit||this.turn){
        if(this.transit)this.stepCrossing(f,tick/rate,input)
        else if(this.rider)stepWalker(this.rider,this.velocity,input,tick/rate,this.saloon.corridor)
        if(this.turn)this.advanceTurn(f.offset)
      }else if(this.mode==='drive'){
        const previous=this.station
        this.manual(f,tick,input)
        this.dispatch.protect(this.route,f,this.clock,this.station!==previous?'arrive':undefined)
      }else{
        if(this.rider&&f.stop===f.run.last&&this.seconds(f,f.stop)<doorsOpenHold)
          this.dispatch.protect(this.route,f,this.clock+doorsOpenHold)
        this.train=this.route.sample(f.run,this.clock,f.offset,this.changes)
        if(this.rider){
          const p=this.rider
          stepWalker(p,this.velocity,input,tick/rate,this.saloon.corridor)
          if(this.train.stop!==undefined){
            const side=m300Side(this.route.stops[this.train.stop].side)
            if(p.x*side>1.08&&this.velocity.x*side>.05&&this.saloon.besideDoor(p)!==undefined)this.alight()
          }
        }
        const t=this.train
        if(t.stop!==undefined){
          this.station=this.route.stations[t.stop]
          if(t.stop===t.run.last&&!this.transit){
            const {run,offset,stop}=t
            const arrived=callAt(run,stop).arrive+offset+shift(run,offset,stop-1,this.changes)
            if(this.rider?this.clock>arrived+terminusStay:this.seconds(t,stop)<3.7)this.alight(0,-.12,!!this.rider)
          }
        }
      }
    }
  }
}
