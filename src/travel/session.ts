import type {Grooves} from './bike-surface.js'
import {BikeHire,isBikeSave,type BikeSave} from './bike-hire.js'
import {NightWork,nightLoop,type Tool} from '../vehicles/workcars/night-work.js'
import type {Errand} from './errands.js'
import {isPedestrian,isRider,openAtRest,sideOf,cabEnd} from '../vehicles/saloon/index.js'
import {interior,shortPlatforms,supportsValmet,supportsX54,valmetLine,valmetNumber,x34Number,isScenery,type Stock,type SceneryStock} from '../vehicles/stock.js'
import {isTrain,lineStocks,trains,trainStock} from '../vehicles/train-type.js'
import {MOST as MOST_UNITS,endUnit,longestReach,standsAt,stockOf,unitAt,unitNumber,unitsAt,unitsOf,unitsThatFit,type Coupled,type Unit} from '../vehicles/commuter/coupling.js'
// Service time, roles and vehicle ownership are independent of input and rendering.
import {Separation,clearOfSwitches,spacingTo,drive,sameBerth,spacing,turnbackOccupied} from './separation.js'
import type {StreetSurface,RailSurface} from '../town/ground/spatial.js'
import {stepWalker} from '../core/stride.js'
import {Courtesy,PATIENCE,type Courteous} from './courtesy.js'
import type {Priority,RoadUser} from './signals.js'
import {StepAside,vehicle,type Vehicle} from './step-aside.js'
import {Solids,playerId,type Bystander,type SolidGround,type VehicleBox} from '../town/ground/solids.js'
import {displayService} from './depot.js'
import {isSavedScore,handling,type ShiftSummary} from './shift.js'
import {isCoffeeLeft} from '../core/coffee.js'
import type {DriverShift,DrivenCar,Wait} from './driver-shift.js'
import {Cab,FixedClock,STEP} from './drive.js'
import {berth,clamp,mod,helsinkiTime} from '../core/route.js'

import {finite,list,record} from '../core/rc.js'
import type {PlatformGround,Position,Rider} from '../vehicles/saloon/index.js'
import type {CabSave,CabState,DriveInput} from './drive.js'
import type {DutyRun} from './duties.js'
import type {Route,Routes,Stop} from '../core/route.js'
import type {Car,RoadRoom,RoadTram,SavedCar,TrafficEntry,TrafficTable} from './separation.js'
import {boardingTime,type Sample,type Timetable} from './service.js'
import type {Horizontal,WalkGround,WalkInput} from '../core/stride.js'

export interface Continuation {
  key:string
  line:string
  destination:string
  lineChange:boolean
  reverse:boolean
  how:string
}
export type JourneyMode='walk'|'ride'|'drive'

export type TrainView='cab'|'saloon'|'aisle'|'exterior'|'chase'|'front'
export type JourneyView=TrainView|'walk'|'follow'
export type JourneyInput=DriveInput & WalkInput
export type JourneyTable=Timetable & TrafficTable
export interface Pedestrian extends Position,Rider {}
export interface JourneyGround extends PlatformGround,WalkGround<Pedestrian> {
  tiles?:SolidGround['tiles']
  passageSurface?:StreetSurface
  rata?:RailSurface
  spawn(x:number,z:number,radius:number):Position|null
}

interface Parked<T> {
  key:string
  number:number
  cab:T
}
interface Ride {
  /** The rider came to this starting platform on the previous trip. */
  arrived?:boolean
  key:string
  uid:string
  run:DutyRun
  offset:number
}
export interface Nearby {
  key:string
  index:number
  stop:Stop
  distance:number
}
interface ParkedEntry extends CabState {
  key:string
  parked:true
  uid:'own'
  number:number
  run:{start:number} & Coupled
}
export type SessionTraffic=(ParkedEntry | (TrafficEntry & {parked?:false})) & {stock?:Stock|SceneryStock} & Unit
interface Assignment {uid:string,offset:number}
// The title camera supplies just the moving car, without a service or cab.
export interface Train extends Partial<CabState & Sample>,Unit {
  s:number
  speed:number
  doors:number
  doorSide:Stop['side']
  traction:number
  brake:number
}


export interface StartOptions {
  work?:Tool
  errand?:Errand
  stock?:Stock
  assignment?:Assignment
  mode:JourneyMode
  key:string
  index?:number
  time?:number
  point?:(Horizontal & Partial<Pedestrian>)|null
  view?:JourneyView
  number?:number
  s?:number
  rideId?:string
  arrived?:boolean
  offset?:number
  manual?:Partial<CabState>|null
  bike?:BikeSave
  parked?:Parked<CabSave>|null
  displaced?:string|null
  meters?:number
  /** A driver shift in progress. Player checks and restores it. */
  shift?:unknown
  seat?:number
  unit?:number
  queue?:readonly SavedCar[]
  rider?:Rider|null
}

interface SaveBase {
  stock?:Stock
  assignment?:Assignment
  v:1
  key:string
  time:number
  s:number
  number:number
  displaced:string|null
  meters:number
  seat:number
  /** Which unit of a coupled train the player is in, or has left. */
  unit?:number
  queue:SavedCar[]
  shift?:unknown
}
interface OffService {
  rider:null
  rideId?:undefined
  offset?:undefined
}
export type SessionSave=SaveBase & (
  | OffService & {mode:'walk',view:'walk'|'follow',point:Pedestrian,bike?:BikeSave,manual:null,parked:Parked<CabSave>|null}
  | OffService & {mode:'drive',view:TrainView,point:null,manual:CabSave,parked:null}
  | {mode:'ride',view:TrainView,point:null,manual:null,parked:null,rider:Rider,rideId:string,offset:number,arrived?:boolean}
)

export function isTrainView(view:unknown):view is TrainView {
  return view==='cab'||view==='saloon'||view==='aisle'||view==='exterior'||view==='chase'||view==='front'
}

function isQueue(value:unknown):value is SavedCar[] {
  if(!list(value))return false
  for(const car of value){
    if(!record(car)||typeof car.id!=='string'||!finite(car.offset)||!finite(car.local)||!finite(car.speed)||
      (car.staged!==undefined&&typeof car.staged!=='boolean'))return false
  }
  return true
}

// Cab copies initial values onto itself. Reject extra keys, including method
// names and __proto__, before either a parked or a driven cab reaches it.
const cabFields:ReadonlySet<string>=new Set<keyof CabSave>(['score','coffee','drive','approach','flip','s','speed','direction','acceleration',
  'doors','open','stop','doorSide','interlock','holding','units','mirrored'])
const isUnit=(n:unknown,from:number)=>n===undefined||typeof n==='number'&&Number.isInteger(n)&&n>=from&&n<from+MOST_UNITS
function isSavedCab(c:unknown,route:Route):c is CabSave {
  return record(c)&&Object.keys(c).every(k=>cabFields.has(k))&&
    (c.score===undefined||isSavedScore(c.score,route))&&(c.coffee===undefined||isCoffeeLeft(c.coffee))&&
    finite(c.approach)&&finite(c.s)&&finite(c.speed)&&finite(c.acceleration)&&
    (c.flip===undefined||typeof c.flip==='boolean')&&(c.direction===1||c.direction===-1)&&
    finite(c.doors)&&c.doors>=0&&c.doors<=1&&typeof c.open==='boolean'&&
    finite(c.stop)&&Number.isInteger(c.stop)&&c.stop>=-1&&c.stop<route.stops.length&&
    (c.doorSide===1||c.doorSide===-1)&&finite(c.interlock)&&(c.drive===undefined||Array.isArray(c.drive)&&c.drive.length<200&&c.drive.every(finite))&&typeof c.holding==='boolean'&&
    isUnit(c.units,1)&&(c.mirrored===undefined||typeof c.mirrored==='boolean')
}

function knownRoute(key:unknown,routes:Routes):key is string {
  return typeof key==='string'&&Object.hasOwn(routes,key)
}

// Validate the JSON boundary separately from trusted starts and map jumps.
// A missing run may still be resolved by the pre-network ID fallback in start.
export function isSessionSave(value:unknown,routes:Routes):value is SessionSave {
  // Keep the fixed clock precise enough for an individual simulation tick.
  if(!record(value)||value.v!==1||!knownRoute(value.key,routes)||
    (value.bike!==undefined&&(value.mode!=='walk'||!isBikeSave(value.bike)))||
    !finite(value.time)||!Number.isSafeInteger(Math.trunc(value.time/STEP))||
    !finite(value.s)||!finite(value.number)||!finite(value.meters)||
    (value.stock!==undefined&&value.stock!=='x54'&&value.stock!=='x34'&&value.stock!=='valmet'&&value.stock!=='sparakoff'&&!isTrain(value.stock))||
    (isTrain(value.stock)!==(routes[value.key].vehicle==='sm5')&&(value.mode!=='walk'||value.parked!==null||isTrain(value.stock)))||
    !finite(value.seat)||!Number.isInteger(value.seat)||value.seat<0||value.seat>=interior(value.stock).seats.length||
    (value.stock==='sparakoff'&&(value.number!==175||!shortPlatforms(routes[value.key].line)))||
    (shortPlatforms(routes[value.key].line)&&(value.stock===undefined||value.stock==='x54'&&!supportsX54(value.key,routes))&&
      (value.mode!=='walk'||value.parked!=null||value.assignment!=null))||
    (value.stock==='x54'&&shortPlatforms(routes[value.key].line)&&
      (!Number.isInteger(value.number)||value.number<638||value.number>647))||
    (value.stock==='x34'&&(!x34Number(value.number)||!valmetLine(routes[value.key].line)))||
    (value.stock==='valmet'&&(!valmetNumber(value.number)||!valmetLine(routes[value.key].line)))||
    (value.assignment!==undefined&&(value.mode!=='walk'||!value.stock||value.stock==='x54'&&!shortPlatforms(routes[value.key].line)||value.parked!==null||
      !record(value.assignment)||typeof value.assignment.uid!=='string'||!value.assignment.uid||!finite(value.assignment.offset)))||
    (value.index!==undefined&&!finite(value.index))||!isUnit(value.unit,0)||!isQueue(value.queue)||
    (value.displaced!==null&&typeof value.displaced!=='string'))return false
  const forward=value.stock!==undefined&&value.stock!=='x54'&&!isTrain(value.stock)
  if(value.mode==='walk'){
    const p=value.point,parked=value.parked
    if((value.view!=='walk'&&value.view!=='follow')||!isPedestrian(p))return false
    if(parked!==null){
      if(!record(parked)||!knownRoute(parked.key,routes)||!finite(parked.number)||
        !isSavedCab(parked.cab,routes[parked.key]))return false
      if(forward&&(parked.key!==value.key||parked.number!==value.number||
        parked.cab.flip||parked.cab.doorSide!==1))return false
    }else if(forward&&!value.assignment)return false
  }else if(!isTrainView(value.view)||value.point!==null||value.parked!==null)return false
  if(value.mode==='ride')return value.manual===null&&typeof value.rideId==='string'&&
    (value.arrived===undefined||typeof value.arrived==='boolean')&&finite(value.offset)&&isRider(value.rider)
  return value.rider===null&&value.rideId===undefined&&value.offset===undefined&&
    (value.mode==='walk'?value.manual===null:value.mode==='drive'&&isSavedCab(value.manual,routes[value.key])&&
      (!forward||(!value.manual.flip&&value.manual.doorSide===1)))
}

const DAY=86400
export const numberFor=(entry:{number?:number,run:{start:number,number?:number}})=>entry.number??entry.run.number??638+mod(Math.floor(entry.run.start/50),10)
export const other=(key:string)=>key.replace(/-([01])$/,(_:string,direction:string)=>'-'+(1-Number(direction)))

function preferred(a:Nearby|SessionTraffic,b:Nearby|SessionTraffic,key:string){
  if(a.key!==b.key)return a.key===key||b.key!==key&&a.key<b.key
  return 'uid' in a?'uid' in b&&a.uid<b.uid:'index' in b&&a.index<b.index
}
export {helsinkiTime} from '../core/route.js'
export function stopPoint(route:Route,index:number){
  const stop=route.stops[index]
  if(route.vehicle==='sm5'){
    const p=route.pose(stop.s+trains[trainStock(route.line)].doorCentres.find(z=>z>0)!,stop.side*2.39)
    return {...p,y:p.y+.55,bearing:p.bearing-stop.side*Math.PI/2}
  }
  const p=route.pose(stop.s+4.1,stop.side*2.39)
  // Look back down the platform, towards the approaching tram.
  return {...p,y:p.y+.27,bearing:p.bearing+Math.PI+stop.side*.31}
}

function canExit(t:Train):t is Train & {stop:number}{
  const {stop,speed,doors}=t
  return stop!==undefined&&openAtRest({stop,speed,doors})
}
const still=():Train=>({s:0,speed:0,acceleration:0,doors:0,doorSide:1,stop:-1,traction:0,brake:0})
const zero=()=>({x:0,z:0})
/** Seconds of a step of the roads, and the most that the trams take at once. */
const TICK=.1,SLICE=.4
/** How close to a signal, and to a taken platform, a tram counts as waiting for it, in metres. */
const AT_SIGNAL=25,NEAR_PLATFORM=150
/** Seconds of the city that one frame of a fast ride makes up for at most. */
const MOST=.8
export class Session{
  work?:NightWork
  errand?:Errand
  stock:Stock='x54'
  assignment?:Assignment
  routes:Routes
  table:JourneyTable
  ground?:JourneyGround
  rate:number
  /** The most the city can keep up with. The chosen rate stays, and comes back once the streets ahead are there. */
  most=Infinity
  /** Eases towards `most` while that holds the ride back. */
  private brake=Infinity
  clock:number
  separation:Separation
  private bikeWait=0
  roads?:{stopped?:readonly VehicleBox[];waitingFor?(id:number):boolean,clearForBike?(at:Position):boolean,begin?():void,inspect?(focus:{x:number,z:number},radius:number):readonly {x:number,z:number}[],room:RoadRoom,advance(dt:number,trams:readonly RoadTram[],focus?:{x:number,z:number},clock?:number):void}
  /** Tram signals. Timetable trams obey them, and a driver can fail to. */
  signals?:Priority
  /** Everybody on the streets nearby, for the signals to see. */
  roadUsers:()=>readonly RoadUser[]=()=>[]
  /** The player drove past a signal at stop. */
  onSignal?:()=>void
  private signalsPassed=0
  /** The player drove past a signal at stop, one of the city or a temporary one. */
  passSignal(){this.signalsPassed++;this.onSignal?.()}
  elapsed:number
  fixed:FixedClock
  key:string
  seat:number
  /** Which unit of a coupled train the player is in, or has left. number is that of this unit. */
  unit=0
  number:number
  velocity:Horizontal
  /** What the last tick on foot covered, on the street or in the aisle. */
  private pacing=zero()
  lastEvent:string
  record:null
  finished:boolean
  paused:boolean
  meters:number
  halt:number
  mode:JourneyMode|'menu'
  view:JourneyView
  train:Train|Cab
  walker:Pedestrian|null
  readonly hire=new BikeHire()
  grooves?:Grooves
  snowy=false
  wetSetts=false
  get bicycle(){return this.hire.ride}
  bikeOffer(){
    if(this.walking&&this.walker&&this.ground&&!this.aside.active)return this.hire.offer(this.walker,this.ground)
  }
  declare rider?:Rider|null
  declare lastBellTime?:number
  /** The timetable tram whose driver just rang, until somebody hears it. */
  declare rang?:string
  /** Free metres ahead of the driver's tram, when something stands on the track. */
  declare obstacle?:(s:number,direction:number)=>number
  traffic:SessionTraffic[]
  /** Furniture and other people in the way of the player on foot. */
  solids?:Solids
  readonly boardingSeats=new Set<number>()
  bystanders:readonly Bystander[]=[]
  /** Trains outside this timetable, such as the Metro where it runs outdoors. */
  passing:readonly Vehicle[]=[]
  readonly aside=new StepAside()
  /** The player was moved out of the way of a tram or train. A mere step back is not worth a word. */
  onAside?:(maker:Vehicle)=>void
  readonly courtesy=new Courtesy()
  /** A tram rings, waits for the player or helps them aside. */
  onCourtesy?:(does:Courteous)=>void
  controlled:string|null
  displaced:string|null
  ride:Ride|null
  parked:Parked<Cab>|null
  /** A shared loop can lead to several lines. The duty chooses the next one. */
  duty:DriverShift|null=null
  /** There is no current in the overhead wire, so the motors do nothing. The brakes still work. */
  powerless=false
  /** No tram has current. Trains have a wire of their own. */
  dead=false
  /** Other traffic keeps the driven vehicle from going faster. */
  private held?:'signal'|'traffic'
  constructor(routes:Routes,table:JourneyTable,ground?:JourneyGround){
    this.routes=routes
    this.table=table
    this.ground=ground
    if(ground)this.solids=new Solids(ground)
    this.rate=1
    this.clock=66276
    this.separation=new Separation(table,this.clock)
    this.elapsed=0
    this.fixed=new FixedClock()
    this.key='12-0'
    this.mode='menu'
    this.view='exterior'
    this.seat=3
    this.number=638
    this.train=still()
    this.train.s=3790
    this.walker=null
    this.velocity=zero()
    this.traffic=[]
    this.controlled=null
    this.displaced=null
    this.ride=null
    this.parked=null
    this.lastEvent=''
    this.record=null
    this.finished=false
    this.paused=false
    this.meters=0
    this.halt=0
  }
  ownsParkedCar(entry:SessionTraffic){
    return (entry.unit??0)===this.unit&&(!!entry.parked||!!(this.assignment&&entry.uid===this.assignment.uid&&entry.offset===this.assignment.offset))
  }
  get interior(){return interior(this.stock)}
  get route(){return this.routes[this.key]}
  /** The vehicle that the player is in: the whole train, or one unit of it. */
  get car():Train{
    const t=this.train
    return unitsOf(t)<2?t:unitAt<Train>(this.route,t,this.unit)
  }
  /** Every other vehicle, with each unit of a coupled train on its own. */
  get others():SessionTraffic[]{
    const list=this.traffic.flatMap(t=>t.uid===this.controlled||t.uid===this.displaced?[]:unitsAt(this.routes[t.key],t))
    const {train,ride,controlled}=this
    if(this.walking||unitsOf(train)<2)return list
    const own={key:this.key,stock:this.stock,number:this.firstNumber}
    const whole:SessionTraffic|undefined=ride&&controlled!==null&&!(train instanceof Cab)?
      {...this.sample(),...own,uid:controlled,offset:ride.offset,run:ride.run}:
      train instanceof Cab?{...train,...own,uid:'own',parked:true,run:{start:0}}:undefined
    if(whole)list.push(...unitsAt(this.route,whole).filter(({unit})=>unit!==this.unit))
    return list
  }
  /** The number of unit 0 of the player's train. */
  private get firstNumber(){return isTrain(this.stock)?unitNumber(this.stock,this.number,-this.unit):this.number}
  private enterUnit(unit:number){
    if(unit===this.unit)return
    if(isTrain(this.stock))this.number=unitNumber(this.stock,this.number,unit-this.unit)
    this.unit=unit
  }
  /** The driver sits at the front of the train, whichever way it goes. */
  private takeCab(){
    const t=this.train
    if(this.mode==='drive'&&t instanceof Cab)this.enterUnit(unitsOf(t)<2?0:endUnit(t,t.direction))
  }
  /** Whoever wants to see the track ahead looks out of the first unit, not at the back of it. */
  lookAhead(train:Coupled=this.train){
    if(this.mode==='ride'&&(this.view==='cab'||this.view==='front')&&unitsOf(train)>1)this.enterUnit(endUnit(train,1))
  }
  get walking(){return this.mode==='walk'}
  get standing(){return this.mode==='ride'&&this.view==='aisle'}
  get seated(){return this.mode==='ride'&&this.view==='saloon'}
  get inside(){return this.standing||this.seated}
  stand(){
    this.rider=this.interior.stand(this.seat)
    this.velocity=zero()
    this.view='aisle'
  }
  railLift(apply=false){
    if(this.walking&&this.walker)return this.ground?.rata?.lift?.(this.walker,apply)
  }
  interaction(){
    if(this.seated)return 'stand'
    if(this.standing&&this.rider){
      const p=this.rider
      if((unitsOf(this.train)<2||this.unit===endUnit(this.train,1))&&this.interior.atDesk(p,cabEnd(this.train)))return 'take'
      const index=this.interior.seatInSight(p,this.number)
      if(index>=0&&!this.boardingSeats.has(index))return index
    }
    return !this.walking&&canExit(this.train)&&this.stop>=0?'exit':null
  }
  /** How far the player on foot has come since the last tick. Pictures come between the ticks. */
  get ahead():Horizontal{
    const part=this.fixed.left/STEP
    return {x:this.pacing.x*part,z:this.pacing.z*part}
  }
  get pace(){return Math.hypot(this.velocity.x,this.velocity.z)}
  get pose(){
    if(!this.walking)return this.route.pose(this.car.s)
    const p=this.walker
    if(!p)throw Error('Missing walker')
    return {...p,tx:Math.sin(p.bearing),tz:-Math.cos(p.bearing)}
  }
  get stop(){
    if(this.walking)return -1
    if(this.mode==='drive'&&this.train instanceof Cab)return this.train.dockingStop()
    return this.route.atStop(this.train.s,6.5)
  }
  get next(){
    const t=this.train
    const here=this.stop
    return here>=0&&Math.abs(t.speed)<.11&&t.doors>.001?here:this.route.next(t.s,t.direction)
  }
  /** Whether the rider's trip ends at this stop. The tram can go on from here as another service. */
  get lastStop(){
    const {ride,route,stop}=this
    if(this.mode!=='ride'||!ride||stop<0||route.stops[stop].edge)return false
    return ride.arrived&&!stop||stop===(ride.run.part?.[1]??route.serviceCount-1)
  }
  get atEnd(){
    const s=this.train.s
    return !this.walking&&(!this.ride?.run.next||!!this.ride.run.ends)&&Math.abs(this.train.speed)<.1&&Math.abs(s-this.route.last)<6.5
  }
  start(options:StartOptions){
    if(options.mode==='walk'&&'v' in options&&options.v===1&&isPedestrian(options.point)){
      const p=options.point,floor=this.ground?.surface(p.x,p.z,p.y)
      if(floor&&!floor.blocked&&floor.y===p.y)return this.begin(options,{...p})
    }
    this.begin(options)
  }
  startOnFoot(time:number,person:Pedestrian,previous?:Extract<SessionSave,{mode:'walk'}>){
    this.begin({key:this.key,...previous,mode:'walk',view:'walk',time},person)
  }
  private begin({mode,key,work,stock,assignment,index=0,time,point,view,number=638,s,rideId,offset,arrived,manual,parked,bike,displaced,meters=0,seat=3,unit=0,queue,rider}:StartOptions,supported?:Pedestrian){
    if(!knownRoute(key,this.routes)||!['walk','drive','ride'].includes(mode))throw Error('Unknown journey')
    const route=this.routes[key]
    this.boardingSeats.clear()
    this.aside.reset()
    this.hire.reset(mode==='walk'?bike:undefined)
    const loop=work&&mode==='drive'?nightLoop(route):undefined
    this.work=work&&loop?new NightWork(work,loop.from,loop.to):undefined
    index=clamp(index|0,0,mode==='ride'?route.serviceCount-2:route.stops.length-1)
    const fromTitle=this.mode==='menu'
    // A map jump to a live tram keeps that session's delayed chart.
    if(!queue&&rideId&&time===this.clock)queue=this.separation.save()
    this.key=key
    this.lastBellTime=undefined
    this.clock=finite(time)?time:helsinkiTime()
    this.separation=new Separation(this.table,this.clock,queue)
    this.rate=1
    this.fixed=new FixedClock()
    this.meters=meters
    this.rider=null
    const cab=manual??parked?.cab
    const active=mode!=='walk'||!!parked||!!assignment
    const compact=shortPlatforms(route.line)
    const required=compact&&active&&!(stock==='x54'&&supportsX54(key,this.routes))
    const forward=active&&(required||stock==='valmet'||stock==='x34')&&
      supportsValmet(key,this.routes,this.table.turns)&&!cab?.flip&&cab?.doorSide!==-1&&(!parked||parked.key===key)
    if(required&&!forward)throw Error('Missing a right-hand stop or forward connection on '+key)
    this.stock=active&&route.vehicle==='sm5'?lineStocks(route.line).find(s=>s===stock)??trainStock(route.line):!forward?'x54':stock==='x34'?'x34':stock==='sparakoff'&&compact?'sparakoff':'valmet'
    this.assignment=(this.stock!=='x54'||compact)&&mode==='walk'&&!parked?assignment:undefined
    this.seat=clamp(seat|0,0,this.interior.seats.length-1)
    this.paused=false
    this.controlled=null
    this.displaced=displaced??null
    if(displaced&&!this.table.byId.has(displaced)){
      const old=Object.keys(this.routes).map(k=>displaced.replace('/', '/'+k+'/')).find(id=>this.table.byId.has(id))
      this.displaced=old??displaced
    }
    this.ride=null
    this.unit=isTrain(this.stock)?unit:0
    this.parked=parked?{...parked,cab:this.coupled(new Cab(this.routes[parked.key],parked.cab.s,parked.cab,this.stock))}:null
    this.walker=null
    this.velocity=zero()
    this.number=isTrain(this.stock)?trains[this.stock].unit(number):this.stock==='sparakoff'?175:this.stock==='valmet'?(valmetNumber(number)?number:109):
      this.stock==='x34'?(x34Number(number)?number:441):(valmetNumber(number)||x34Number(number)?638:number)
    this.mode=mode
    this.finished=false
    this.lastEvent=''
    this.halt=0
    if(mode==='drive'){
      this.view=isTrainView(view)?view:'cab'
      const cab=this.train=new Cab(route,clamp(s??route.stops[index].s,route.first,route.last),manual??undefined,this.stock)
      if(!manual){
        // The driver gets the train that leaves from here next.
        const next:DutyRun|undefined=route.vehicle==='sm5'&&route.stops[index].code?
          this.table.nextAt(berth(route,route.stops[index]),this.clock,1,key).find(d=>d.run.key===key)?.run:undefined
        if(next?.units&&next.stock===this.stock){
          cab.units=next.units
          cab.mirrored=next.mirrored
        }
      }
      this.coupled(cab)
      this.takeCab()
      if(!manual){
        this.train.stop=route.atStop(this.train.s)
        this.train.doorSide=route.stops[this.train.stop]?.side??1
        // A fresh start takes ownership of an occupied berth, including
        // a stopped departure chart at the very same terminal platform.
        const next=this.table.turns?.[key]?.to
        const own={key,s:cab.s,run:cab}
        const adjacent=this.table.at(this.clock).find(entry=>{
          if(turnbackOccupied(this.table,entry,own)||turnbackOccupied(this.table,own,entry)||
            sameBerth(this.routes,entry,own))return true
          // A through train can start beside the stopping mark of a train
          // facing the other way. Their platform numbers can differ.
          const station=route.stops[cab.stop]?.name,other=this.routes[entry.key]
          if(route.vehicle==='sm5'&&station&&other.vehicle==='sm5'&&other.stops[entry.stop]?.name===station){
            const p=other.pose(entry.s),reach=spacingTo(this.routes,own,entry)
            const q=route.nearest(p.x,p.z,cab.s-reach,cab.s+reach)
            if(q.distance<2&&Math.abs(q.y-p.y)<2&&Math.abs(q.s-cab.s)<reach)return true
          }
          const at=entry.key===key?entry.s:this.table.sharing?.map(entry.key,key,entry.s)
          if(at!=null&&Math.abs(at-this.train.s)<spacingTo(this.routes,own,entry,at<this.train.s?-1:1))return true
          return entry.stop===0&&route.last-this.train.s<6.5&&
            (entry.key===next||!!this.table.sharedTurns?.get(key)?.has(entry.key))
        })
        this.displaced??=adjacent?.uid??null
      }
    }else if(mode==='ride'){
      // Pre-network saves used date/trip instead of date/route/trip.
      const run:DutyRun|undefined=rideId?(this.table.byId.get(rideId)??this.table.byId.get(rideId.replace('/', '/'+key+'/'))):undefined
      const entry=run&&run.key===key&&finite(offset)?
        {key,run,offset,arrived,uid:run.vehicle??run.uid,time:this.clock}:this.table.ride(key,index,this.clock)
      this.clock=entry.time
      this.follow(entry,isTrainView(view)?view:'saloon',unit)
      if(isRider(rider)){
        this.rider=this.interior.aisle(rider.z,rider.bearing,clamp(rider.pitch,-1.48,1.45),rider.x)
      }
    }else{
      const look:Horizontal & Partial<Pedestrian>=point??stopPoint(route,index)
      // A deliberately selected raised H approach stays on the verified
      // deck. Ordinary map pins still select terrain at the given x/z.
      const deck=!supported&&point&&finite(point.y)?this.ground?.surface(point.x,point.z,point.y):null
      const p=supported??((deck?.kind==='helmakuja'||deck?.kind==='metro-access')&&!deck.blocked?{x:look.x,y:deck.y,z:look.z}:this.ground?.spawn(look.x,look.z,point?51:7))
      if(!p)throw Error('Choose a point on land, closer to the tram line.')
      this.walker=supported??{...p,bearing:look.bearing??0,pitch:look.pitch??-.048}
      this.view=view==='follow'?'follow':'walk'
      this.train=still()
    }
    // The title camera simulates a separate evening without the active
    // timetable. Never import traffic from that world into a new game.
    // Transfers, map jumps, turnarounds and seat changes keep the fleet.
    if(fromTitle)this.roads?.begin?.()
    this.refresh()
    // The initial separation pass can reconstruct a delay. Use the same
    // held pose for the player, road occupancy and the first simulation step.
    if(mode==='ride')this.train=this.sample()
    this.advanceRoads(0)
  }
  private driverRoom():RoadRoom|undefined{
    const {obstacle}=this,room=this.roads?.room
    if(!obstacle)return room
    return Object.assign((car:Car,dir=1)=>Math.min(room?.(car,dir)??Infinity,obstacle(car.s,dir)),
      {claim:room?.claim,yielding:room?.yielding,onStall:room?.onStall})
  }
  private signalled():RoadRoom|undefined{
    const {signals}=this,room=this.roads?.room
    if(!signals)return room
    return Object.assign((car:Car,dir=1)=>Math.min(room?.(car,dir)??Infinity,signals.room(car,dir)),{
      claim:(car:Car,dir:number)=>{if((room?.(car,dir)??Infinity)<=2)room?.claim?.(car,dir)},
      yielding:(car:Car,dir=1)=>signals.room(car,dir)<=2||!!room?.yielding?.(car,dir),onStall:room?.onStall})
  }
  /** What timetable trams have ahead. A player on the track counts like a road user. */
  private tramRoom():RoadRoom|undefined{
    const {courtesy}=this,room=this.signalled()
    if(!this.walking||!this.walker)return room
    return Object.assign((car:Car,dir=1)=>Math.min(room?.(car,dir)??Infinity,courtesy.room(car)),{
      claim:(car:Car,dir:number)=>{
        if(courtesy.room(car)<=2)courtesy.wants(car)
        if((room?.(car,dir)??Infinity)<=2)room?.claim?.(car,dir)
      },yielding:room?.yielding,onStall:room?.onStall})
  }
  /** The roads take a step every tenth of a second and see each tram where it is at that time. The
   * trams themselves were worked out for the whole of a longer time at once. */
  private advanceRoadsBetween(before:readonly SessionTraffic[],own:{key:string;s:number},dt:number){
    const {traffic,train,clock}=this,steps=Math.ceil(dt/TICK-1e-9),old=new Map(before.map(t=>[t.uid,t]))
    const at=<P extends {s:number}>(from:{key:string;s:number}|undefined,key:string,to:P,share:number):P=>
      from?.key===key?{...to,s:from.s+(to.s-from.s)*share}:to
    try{
      for(let i=1;i<steps;i++){
        this.clock=clock-dt+dt*i/steps
        this.traffic=traffic.map(t=>at(old.get(t.uid),t.key,t,i/steps))
        this.train=Object.assign(Object.create(train) as typeof train,{s:own.key===this.key?own.s+(train.s-own.s)*i/steps:train.s})
        this.advanceRoads(dt/steps)
      }
    }finally{Object.assign(this,{traffic,train,clock})}
    this.advanceRoads(dt/steps)
  }
  private advanceRoads(dt:number,metroFocus?:Horizontal){
    this.signals?.update(this.clock,this,this.roadUsers)
    if(!this.roads)return
    const trams:RoadTram[]=[]
    for(let i=0;i<this.traffic.length;i++){
      const t=this.traffic[i]
      if(t.uid===this.controlled||t.uid===this.displaced)continue
      if(t.parked||t.stock!==undefined){trams.push(t);continue}
      // A moving tram sweeps the track even without a passenger departure.
      const service=t.run.through||t.run.layover?undefined:t
      if(!service&&!t.speed){trams.push(t);continue}
      trams.push({key:t.key,uid:t.uid,s:t.s,speed:t.speed,flip:t.flip,doors:t.doors,stock:'x54',stop:t.stop,service})
    }
    if(!this.walking&&!metroFocus){
      const {s,speed,flip}=this.train
      trams.push({key:this.key,uid:this.controlled??'own',s,speed,flip,doors:this.train.doors,stock:this.stock,own:this.mode==='drive',stop:this.train.stop,service:this.ride??undefined})
    }
    this.roads.advance(dt,trams,metroFocus??this.pose,this.clock)
  }
  /** Leave out units for which some platform on the way is too short. */
  private coupled(cab:Cab){
    if(cab.units===undefined)return cab
    const units=unitsThatFit(cab.route,cab.units,stockOf(cab.route,cab))
    if(units>1)cab.units=units
    else{
      delete cab.units
      delete cab.mirrored
    }
    return cab
  }
  /** What `follow` will sit down in. */
  boards(entry:Pick<Ride,'key'|'run'>&{number?:number},unit=0):{stock:Stock;number:number}{
    const route=this.routes[entry.key]
    if(route.vehicle==='sm5'){
      const stock=stockOf(route,entry)
      return {stock,number:unitNumber(stock,numberFor(entry),clamp(unit,0,unitsOf(entry.run)-1))}
    }
    const stock=isTrain(this.stock)||entry.run.flip||!supportsValmet(entry.key,this.routes,this.table.turns)?'x54':this.stock
    return {stock,number:stock==='sparakoff'?175:stock==='x54'&&!shortPlatforms(route.line)?numberFor(entry):this.number}
  }
  follow(entry:Ride,view:JourneyView,unit=0){
    if(this.clock!==this.separation.time)this.separation=new Separation(this.table,this.clock)
    this.mode='ride'
    this.view=view
    this.key=entry.key
    this.ride={key:entry.key,uid:entry.run.uid,offset:entry.offset,run:entry.run,arrived:entry.arrived}
    Object.assign(this,this.boards(entry,unit))
    this.controlled=entry.uid
    this.displaced=null
    if(this.route.vehicle==='sm5'){
      this.seat=clamp(this.seat,0,this.interior.seats.length-1)
      this.unit=clamp(unit,0,unitsOf(entry.run)-1)
    }
    this.assignment=undefined
    this.seat=this.interior.freeSeat(this.number,this.seat)
    this.rider=this.interior.aisle(this.interior.seats[this.seat].z,entry.run.flip?Math.PI:0)
    this.train=this.sample()
    this.finished=false
    this.velocity=zero()
    this.walker=null
  }
  sample(){
    if(!this.ride||this.controlled===null)throw Error('Missing service')
    const {offset}=this.ride
    const held=this.separation.held.get(this.controlled)
    const local=held?.local??this.clock-offset
    const run=this.ride.run.ends?this.ride.run:this.table.current?.(this.ride.run,local)??this.ride.run
    if(run!==this.ride.run){
      // A tram that turned round without passengers had its last stop before.
      const arrived=this.route.serviceCount===this.route.stops.length
      this.key=run.key
      this.ride={key:run.key,uid:run.uid,run,offset,arrived}
    }
    const state=this.table.charts[run.key].sample(run,local)
    if(held){state.speed=held.speed;state.acceleration=held.acceleration}
    // Let riders look around and get off a terminating car even after its
    // service has left the board. The clock stays live.
    if(!state.active&&state.stop===this.route.stops.length-1){
      state.doors=1
      state.until=0
      this.finished=true
    }
    // Units can leave a train at Helsinki.
    this.enterUnit(Math.min(this.unit,unitsOf(run)-1))
    this.lookAhead(run)
    return Object.assign(state,run.units===undefined?{}:{units:run.units,mirrored:run.mirrored},run.stock?{stock:run.stock}:{},{flip:run.flip??false,
      traction:clamp(state.acceleration/1.1,0,1),brake:clamp(-state.acceleration/1.1,0,1)})
  }
  private readonly dressed=new WeakMap<DutyRun,{key:string;flip:boolean|undefined;rawNumber:number;runStock:string|undefined;restaurant:boolean|undefined;workStock:Stock|SceneryStock|undefined;body:DutyRun['body'];stock:Stock|SceneryStock;number:number;unchanged:boolean}>()
  private baseDress(t:TrafficEntry){
    const run=t.run,rawNumber=numberFor(t)
    let cached=this.dressed.get(run)
    if(cached&&cached.key===t.key&&cached.flip===t.flip&&cached.rawNumber===rawNumber
      &&cached.runStock===run.stock&&cached.restaurant===run.restaurant&&cached.workStock===run.work?.stock&&cached.body===run.body)return cached
    const route=this.routes[t.key]
    let stock:Stock|SceneryStock='x54',number=rawNumber,unchanged=false
    if(run.work){stock=run.work.stock}
    else if(run.body)({stock,number}=run.body)
    else if(route.far){stock='kauko'}
    else if(route.vehicle==='sm5'){
      const type=stockOf(route,run)
      stock=type;number=trains[type].unit(number)
    }else if(run.restaurant&&shortPlatforms(route.line)&&!t.flip){stock='sparakoff';number=175}
    else if(shortPlatforms(route.line)){
      const serial=number-638
      if(mod(serial,5)===0&&supportsX54(t.key,this.routes)){stock='x54';number=638+mod(Math.floor(serial/5),10)}
      else if(mod(serial,3)!==0){stock='x34';number=403+mod(serial,70)}
      else{stock='valmet';number=71+mod(Math.floor(serial/3),42)}
    }else unchanged=true
    cached={key:t.key,flip:t.flip,rawNumber,runStock:run.stock,restaurant:run.restaurant,workStock:run.work?.stock,body:run.body,stock,number,unchanged}
    this.dressed.set(run,cached)
    return cached
  }
  private scheduledStock(t:TrafficEntry):Stock|SceneryStock{
    if(t.run.work)return t.run.work.stock
    if(this.mode==='ride'&&t.uid===this.controlled)return this.stock
    const assignment=this.assignment
    if(assignment&&t.uid===assignment.uid&&t.offset===assignment.offset&&!t.flip){
      const route=this.routes[t.key]
      if(!route.far&&route.vehicle!=='sm5'&&valmetLine(route.line))return this.stock
    }
    return this.baseDress(t).stock
  }
  /** A run of the timetable with the vehicle that makes it. */
  dress(t:TrafficEntry):SessionTraffic{
    if(t.run.work)return {...t,stock:t.run.work.stock,number:numberFor(t)}
    // The rider's actual stock can differ from the chart's default fleet.
    // Road reservations and timetable separation must use the same body.
    if(this.mode==='ride'&&t.uid===this.controlled)
      return {...t,stock:this.stock,number:this.firstNumber}
    // Keep the selected car's paint and number while its driver or rider
    // walks on the platform. Other duties keep their own model and identity.
    const assignment=this.assignment
    if(assignment&&t.uid===assignment.uid&&t.offset===assignment.offset&&!t.flip){
      const route=this.routes[t.key]
      if(!route.far&&route.vehicle!=='sm5'&&valmetLine(route.line))return {...t,stock:this.stock,number:this.number}
    }
    const base=this.baseDress(t)
    if(base.unchanged)return t
    if(t.local===undefined)return {
      s:t.s,speed:t.speed,acceleration:t.acceleration,doors:t.doors,doorSide:t.doorSide,stop:t.stop,until:t.until,
      active:t.active,key:t.key,run:t.run,offset:t.offset,uid:t.uid,number:base.number,flip:t.flip,stock:base.stock,
    }
    return {...t,stock:base.stock,number:base.number}
  }
  private stockFor=(t:TrafficEntry)=>this.scheduledStock(t)
  /** Runs before trains are placed, so that the timetable can follow the real ones. */
  beforeTraffic?:(clock:number)=>void
  refresh(){
    this.beforeTraffic?.(this.clock)
    this.separation.stockFor=this.stockFor
    this.separation.dead=this.dead
    const own=this.mode==='drive'?{uid:'own',key:this.key,s:this.train.s,speed:this.train.speed,run:this.train}:
      this.parked?{uid:'own',key:this.parked.key,s:this.parked.cab.s,run:this.parked.cab}:null
    const traffic=this.separation.at(this.clock,own,this.displaced,this.tramRoom())
    this.traffic=traffic.map(t=>this.dress(t))
    if(this.parked){
      const p=this.parked
      this.traffic.push({...p.cab,key:p.key,parked:true,uid:'own',run:{start:0},number:this.firstNumber,stock:this.stock})
    }
  }
  turnBack(){
    const t=this.train,link=this.table.turns?.[this.key]
    if(this.work||this.mode!=='drive'||!(t instanceof Cab)||!link||!this.atEnd||Math.abs(t.speed)>.02)return false
    const next=this.routes[this.duty?.onward??link.to]
    if(!next)return false
    // Keep an early stop exactly where the driver braked, including a partial
    // door cycle. A loop carries the cab forward. A stub terminal changes ends.
    const delta=t.s-this.route.last
    const at=next.first+(link.reverse?-delta:delta)
    this.key=next.key
    this.train=this.coupled(new Cab(next,at,{flip:!!t.flip!==link.reverse,holding:true,
      ...(t.units===undefined?{}:{units:t.units,mirrored:!!t.mirrored!==link.reverse}),
      doors:t.doors,open:t.open,doorSide:next.stops[0].side,stop:0,interlock:t.interlock,
      approach:Math.min(at,next.first)},this.stock))
    this.takeCab()
    this.finished=false
    this.duty?.turn()
    this.refresh()
    return true
  }
  /** What the next duty at this terminus is: a loop, a line change or a cab swap. */
  continuation():Continuation|null{
    const link=this.table.turns?.[this.key],next=link&&this.routes[this.duty?.onward??link.to]
    if(!link||!next)return null
    const line=next.line??next.key,lineChange=line!==this.route.line
    return {key:next.key,line,destination:next.destination??line,lineChange,reverse:link.reverse,
      how:link.reverse?(lineChange?'Change cab · new line':'Change cab · reverse direction'):
        lineChange?'Continue round the loop · line changes':'Continue round the loop'}
  }
  /** The driven vehicle as a driver shift sees it. */
  drivenCar():DrivenCar|null{
    const t=this.train
    if(this.mode!=='drive'||!(t instanceof Cab))return null
    return {stop:t.dockingStop(),speed:Math.abs(t.speed),doorsOpen:t.doors>.78,held:!!this.held,signals:this.signalsPassed,rough:t.scorecard.rough,coffee:t.coffee.left,...handling(t,this.route)}
  }
  /** What keeps the tram from going on between stops, for the people on it to read. */
  get waiting():Wait|undefined{
    const {key,train:t,controlled,ride}=this
    if(this.walking)return
    let planned=false
    if(this.mode==='drive'){
      if(!this.held||this.atEnd)return
      if(this.held==='signal')return 'signal'
    }else{
      if(!ride||controlled===null||this.finished||(t.stop??-1)>=0||t.speed>.05)return
      const held=this.separation.held.get(controlled)
      planned=this.table.charts[ride.key].waitsForPlatform(ride.run,held?.local??this.clock-ride.offset)
      if(!held&&!planned)return
      if((this.signals?.room({key,s:t.s})??Infinity)<AT_SIGNAL)return 'signal'
    }
    return planned||this.platformTaken()?'platform':'traffic'
  }
  /** Whether another vehicle stands at the platform just ahead. */
  private platformTaken(){
    const {route,train:t,controlled}=this,stop=route.stops[route.next(t.s,t.direction)]
    if(!stop||Math.abs(stop.s-t.s)>NEAR_PLATFORM)return false
    const code=berth(route,stop)
    return !!code&&this.traffic.some(o=>{
      const at=o.uid===controlled||o.speed>.05?undefined:this.routes[o.key].stops[this.routes[o.key].atStop(o.s,6.5)]
      return !!at&&berth(this.routes[o.key],at)===code
    })
  }
  /** Pass the time at a stop. The city moves on around the standing vehicle. */
  skipTo(time:number){
    if(this.mode!=='drive'||Math.abs(this.train.speed)>.02||time<=this.clock)return false
    this.roads?.begin?.()
    this.clock=time
    this.refresh()
    this.advanceRoads(0)
    return true
  }
  shiftSummary():ShiftSummary|null{
    return this.mode==='drive'&&this.train instanceof Cab?this.train.scorecard.summary():null
  }
  takeOver(){
    if(this.mode!=='ride')return false
    const t=this.train
    this.velocity=zero()
    this.displaced=this.controlled
    this.controlled=null
    this.ride=null
    this.mode='drive'
    this.view='cab'
    this.rate=1
    this.finished=false
    this.train=new Cab(this.route,t.s,{speed:t.speed,acceleration:t.acceleration,
      flip:t.flip,holding:t.speed<.015,doors:t.doors,open:t.doors>.4,doorSide:t.doorSide,stop:t.stop,
      ...(t.units===undefined?{}:{units:t.units,mirrored:t.mirrored})},this.stock)
    this.takeCab()
    this.refresh()
    return true
  }
  // An entry point must be on the platform side of the car. Avoid offering a
  // train on the adjacent track or on the other level of a crossing.
  boardable(){
    if(!this.walking||this.hire.active)return null
    const p=this.walker
    if(!p)return null
    let best:SessionTraffic|null=null,near=Infinity
    for(const entry of this.traffic){
      if(isScenery(entry.stock)||!openAtRest(entry))continue
      const route=this.routes[entry.key]
      if(route.passing)continue
      if(!entry.parked&&(entry.stop>=route.serviceCount-1||displayService(route,entry.run,entry).phase==='depot-leg'))continue
      const reach=isTrain(entry.stock)?trains[entry.stock].half-4.6:20
      for(const car of unitsAt(route,entry)){
        const pos=route.pose(car.s)
        const dx=p.x-pos.x,dz=p.z-pos.z
        if(Math.abs(p.y-pos.y)>1.65||Math.hypot(dx,dz)>reach+5)continue
        const n=route.nearest(p.x,p.z,car.s-reach,car.s+reach)
        const r=n.lateral*entry.doorSide,dist=Math.hypot(n.distance,Math.max(0,Math.abs(n.s-car.s)-15))
        if(r<.85||r>7.5||Math.abs(n.s-car.s)>reach-.2)continue
        if(best&&(dist>near+.05||Math.abs(dist-near)<=.05&&!preferred(entry,best,this.key)))continue
        if(!interior(entry.stock).entrance(route,car,p))continue
        best=entry;near=dist
      }
    }
    return best
  }
  /** The nearest door that the player can go in through, and the unit it belongs to. */
  private entrance(entry:SessionTraffic,p:Pedestrian){
    if(isScenery(entry.stock))return null
    const route=this.routes[entry.key],room=interior(entry.stock)
    const found=unitsAt(route,entry).flatMap(({unit=0,...car})=>{
      const portal=room.entrance(route,car,p)
      return portal?[{unit,portal}]:[]
    })
    return found.length?found.reduce((a,b)=>b.portal.distance<a.portal.distance?b:a):null
  }
  /** Where the edge of the platform is at each stop. */
  private readonly edges=new Map<Stop,{x:number,y:number,z:number}>()
  nearby(max=36){
    const p=this.pose
    let closest:Nearby|null=null
    for(const [key,route] of Object.entries(this.routes)){
      if(route.passing)continue
      for(let index=0;index<route.serviceCount-1;index++){
        const stop=route.stops[index]
        let mid=this.edges.get(stop)
        if(!mid)this.edges.set(stop,mid=route.pose(stop.s,stop.side*2.41))
        const half=route.vehicle==='sm5'?longestReach(route):16
        // A long train can stand off its stopping place by up to half its length.
        if(Math.abs(mid.y-p.y)>2||Math.hypot(mid.x-p.x,mid.z-p.z)>max+(route.vehicle==='sm5'?2*half:half)+9)continue
        const [from,to]=route.vehicle==='sm5'?standsAt(route,index):[stop.s-half,stop.s+half]
        const hit=route.nearest(p.x,p.z,from-2,to+2)
        const edge=route.vehicle==='sm5'?route.pose(clamp(hit.s,from,to),stop.side*2.41):null
        const dist=edge?Math.hypot(edge.x-p.x,edge.z-p.z):
          Math.hypot(hit.lateral-stop.side*2.41,Math.max(0,Math.abs(hit.s-stop.s)-half))
        const cost=Math.min(Math.hypot(mid.x-p.x,mid.z-p.z),dist)+.009*Math.abs(hit.s-stop.s)
        if(cost>=max)continue
        const candidate={key,index,stop,distance:cost}
        const tie=closest&&Math.abs(cost-closest.distance)<(stop.code===closest.stop.code ? .5 : .001)
        if(!closest||(tie?preferred(candidate,closest,this.key):cost<closest.distance))closest=candidate
      }
    }
    return closest
  }
  wait(){
    if(!this.walking)return false
    const p=this.nearby(11)
    if(!p?.stop.code)return false
    const when=this.clock+10
    const first=this.table.nextAt(berth(this.routes[p.key],p.stop),when,1,this.key)[0]
    if(!first)return false
    const time=Math.max(this.clock,boardingTime(first))
    if(time>this.clock)this.roads?.begin?.()
    this.clock=time
    this.refresh()
    this.advanceRoads(0)
    return true
  }
  board(entry=this.boardable()){
    if(!entry||!this.walker||!this.walking||this.hire.active||isScenery(entry.stock)||this.routes[entry.key].passing||!openAtRest(entry))return false
    if(!this.traffic.includes(entry)||(!entry.parked&&(entry.stop>=this.routes[entry.key].serviceCount-1||displayService(this.routes[entry.key],entry.run,entry).phase==='depot-leg')))return false
    const found=this.entrance(entry,this.walker)
    if(!found)return false
    const {unit,portal}=found
    const look=this.walker
    if(entry.parked){
      const p=this.parked
      if(!p)return false
      this.mode='drive'
      this.view='cab'
      this.key=p.key
      this.number=p.number
      this.train=p.cab
      this.takeCab()
      this.parked=null
      this.walker=null
      this.velocity=zero()
    }else{
      this.parked=null
      this.stock=entry.stock??'x54'
      this.number=numberFor(entry)
      this.follow(entry,'aisle',unit)
      this.rider=this.interior.enter(portal,look)
    }
    this.rate=1
    this.refresh()
    return true
  }
  alight(through=false){
    const index=this.stop
    if(this.walking||index<0||!this.ground||!canExit(this.train))return false
    const driverZ=cabEnd(this.train)<0?this.interior.minZ:this.interior.maxZ
    const z=this.mode==='drive'?driverZ:this.standing&&this.rider?this.rider.z:this.interior.seats[this.seat].z
    const {car}=this,p=canExit(car)?this.interior.landing(this.route,car,this.ground,z,through):null
    if(!p)return false
    if(through&&this.rider){
      p.bearing+=this.rider.bearing-sideOf(this.train)*Math.PI/2
      p.pitch=this.rider.pitch
    }
    this.leaveCar(p)
    return true
  }
  /** Carry on walking from somewhere other than the platform beside the door. */
  leaveCar(p:Pedestrian){
    if(this.mode==='drive'&&this.train instanceof Cab)this.parked={key:this.key,number:this.number,cab:this.train}
    if((this.stock!=='x54'||shortPlatforms(this.route.line))&&this.ride&&this.controlled)
      this.assignment={uid:this.controlled,offset:this.ride.offset}
    this.mode='walk'
    this.view='walk'
    this.walker=p
    this.rate=1
    this.velocity=zero()
    this.controlled=null
    this.ride=null
    this.refresh()
  }
  // The neighbouring walk owns input and contact. Keep this very surface
  // session (and its parked vehicle, separation and road actors) running
  // against the shared clock, without stepping footsteps a second time.
  shareWalk(clock:number,point?:Pedestrian,velocity?:Horizontal,focus?:Horizontal){
    if(!this.walking||!this.walker||!Number.isFinite(clock)||clock<this.clock)return false
    this.pacing=zero()
    if(point)Object.assign(this.walker,point)
    if(velocity)Object.assign(this.velocity,velocity)
    const span=clock-this.clock
    if(!span)return true
    if(span>.5){
      // A timetable jump (wait/skip) resamples in the same separation
      // manager; do not make a single oversized road or parked-cab step.
      this.clock=clock
      this.elapsed+=span
      this.refresh()
      this.advanceRoads(0,focus)
      return true
    }
    const n=Math.ceil(span/.05), start=this.clock
    for(let i=1;i<=n;i++){
      const target=i===n?clock:start+i*span/n,dt=target-this.clock
      this.clock=target
      this.parked?.cab.step(dt)
      this.refresh()
      this.advanceRoads(dt,focus)
    }
    return true
  }
  stride(dt:number,input:WalkInput){
    if(!this.walker||!this.ground)throw Error('Missing walking surface')
    this.ground.passageSurface?.advanceStreetLifts?.(this.walker,dt)
    this.ground.rata?.advanceStreetLifts?.(this.walker,dt)
    if(this.aside.active){this.velocity=zero();this.pacing=zero();return}
    const {x,y,z}=this.walker
    if(this.bicycle){
      const bike=this.bicycle
      const kind=this.ground.surface(x,z,y).kind
      bike.surface=this.snowy?'snow':kind==='setts'||kind==='roadsetts'?'setts':kind==='gravel'||kind==='sand'?'gravel':'paved'
      const grip=this.snowy?.52:this.wetSetts&&bike.surface==='setts'?.75:1
      const rail=this.grooves?.contact(this.walker,bike.heading)
      bike.contact(rail,dt,this.wetSetts||this.snowy)
      bike.step(this.walker,input,dt,this.ground,grip)
    }else stepWalker(this.walker,this.velocity,input,dt,this.ground)
    const slide=this.solids?.guide(this.walker,{x,y,z},dt,this.bystanders,this.bicycle?.heading,this.roads?.stopped)
    this.pacing={x:this.walker.x-x,z:this.walker.z-z}
    if(this.bicycle){
      if(slide!==undefined)this.walker.bearing=this.bicycle.heading=slide
      this.velocity.x=this.pacing.x/dt
      this.velocity.z=this.pacing.z/dt
      this.bicycle.speed=Math.min(this.bicycle.speed,this.pace)
    }
    this.meters+=Math.hypot(this.pacing.x,this.pacing.z)
  }
  private readonly tracks=()=>Object.values(this.routes).map(r=>r.points)
  private readonly vacant=(p:Position)=>!this.solids||this.solids.free(p,this.bystanders)&&
    (!this.bicycle||this.solids.clearBike(p,this.bicycle.heading,this.roads?.stopped))
  private vehiclesNear(walker:Position){
    const near=this.others.filter(t=>{
      const p=this.routes[t.key].pose(t.s)
      return Math.hypot(p.x-walker.x,p.z-walker.z)<70+Math.abs(t.speed??0)
    }).map(t=>vehicle(this.routes[t.key],t))
    return [...near,...this.passing]
  }
  /** The driver has waited long enough and sees the player to the side. */
  private help(walker:Position){
    const {ground}=this
    if(!ground?.surface||!this.aside.help(walker,this.vehiclesNear(walker),ground,this.tracks,p=>this.vacant(p)&&(!this.hire.active||this.roads?.clearForBike?.(p)!==false)))return false
    if(this.bicycle)this.bicycle.speed=0
    this.velocity=zero()
    return true
  }
  private stepAside(walker:Position,previous:Position,dt:number){
    const {ground}=this
    if(!ground?.surface)return
    const maker=this.aside.update(walker,previous,dt,this.vehiclesNear(walker),ground,this.tracks,this.vacant)
    if(maker){
      if(this.bicycle)this.bicycle.speed=0
      this.velocity=zero()
      if(this.aside.far)this.onAside?.(maker)
    }
  }
  /** How many times faster than the clock the ride goes now. */
  get tempo(){return this.mode==='ride'?Math.max(1,Math.min(this.rate,this.brake)):1}
  /** Slows down quickly and speeds up gently, so that the ride never jerks. */
  private ease(real:number){
    const {rate,most}=this,from=Math.min(this.brake,rate),to=Math.min(most,rate)
    const next=from+(to-from)*(1-Math.exp(-real/(to<from?.2:.8)))
    this.brake=most>=rate&&next>rate*.98?Infinity:next
  }
  /** Let time pass at once, behind a cut of a film. The cars are left out, and settle again around the new moment. */
  leap(seconds:number){
    const {roads}=this
    this.roads=undefined
    try{for(;seconds>0;seconds-=.25)this.advance(Math.min(.25,seconds))}
    finally{this.roads=roads}
  }
  advance(real:number,input:JourneyInput={}){
    if(this.paused||this.mode==='menu'||this.work?.done)return
    this.ease(real)
    const rate=this.tempo
    // A frame that takes too long makes the ride slower, or the next one would have still more to do.
    let left=clamp(real,0,this.roads?Math.min(.4,MOST/rate):.4)
    while(this.roads&&left*rate>SLICE+1e-9){
      this.move(SLICE/rate,input)
      left-=SLICE/rate
    }
    this.move(left,input)
  }
  move(real:number,input:JourneyInput){
    const previous=this.walking&&this.walker?{...this.walker}:null
    const dt=clamp(real,0,.4)*this.tempo
    this.elapsed+=dt
    const before=this.traffic,own={key:this.key,s:this.train.s}
    if(this.mode==='ride'){
      this.clock+=dt
      this.refresh()
      this.train=this.sample()
    }else{
      this.fixed.add(dt,step=>{
        this.clock+=step
        if(this.mode==='drive'){
          if(!(this.train instanceof Cab))throw Error('Missing cab')
          const {key,signals}=this,before={key,s:this.train.s}
          this.held=drive(this.train,step,this.powerless||this.dead&&this.route.vehicle!=='sm5'?{...input,power:0}:input,this.traffic,this.separation.project,this.driverRoom(),this.stock,
            (car,other,dir)=>spacingTo(this.routes,car,other,dir),(car,room)=>clearOfSwitches(this.table,car,room))?'traffic':undefined
          // The driver alone brakes for a signal, so waiting at one counts as waiting for traffic.
          const {s,speed,open,doors,direction}=this.train
          if(signals&&direction>0){
            const room=signals.room({key,s})
            if(!open&&!doors&&room<Infinity&&room<=this.train.stopping(room)+40&&(!this.held||room<AT_SIGNAL))this.held='signal'
            if(signals.passed(before,{key,s}))this.passSignal()
          }
          this.work?.advance(s,speed,step)
          if(!this.work)this.train.scorecard.sample(step,this.train,this.route)
        }else{
          this.stride(step,input)
          this.parked?.cab.step(step)
        }
      })
      this.takeCab()
    }
    if(this.walking&&this.walker){
      const does=this.courtesy.look(this.walker,this.traffic,this.routes,dt,this.clock,this.hire.active)
      if(does&&(does!=='help'||this.help(this.walker)))this.onCourtesy?.(does)
    }
    if(this.mode!=='ride')this.refresh()
    if(this.mode==='ride'&&dt>TICK+1e-9)this.advanceRoadsBetween(before,own,dt)
    else this.advanceRoads(dt)
    if(this.walking&&this.walker&&this.hire.active&&this.roads?.waitingFor?.(playerId)){
      this.bikeWait+=dt
      if(this.bikeWait>=PATIENCE){
        this.help(this.walker)
        this.bikeWait=0
      }
    }else this.bikeWait=0
    if(!this.walking){this.aside.reset();this.courtesy.reset()}
    if(this.standing&&this.rider){
      // A faster timetable must never accelerate footsteps.
      const rider=this.rider
      this.fixed.add(real,step=>{
        const {x,z}=rider
        this.interior.stride(rider,this.velocity,input,step)
        this.pacing={x:rider.x-x,z:rider.z-z}
      })
      const side=sideOf(this.train)
      if(this.rider.x*side>=.99&&this.velocity.x*side>.05&&this.interior.beside(this.rider,side))this.alight(true)
    }else if(this.walking&&this.walker&&previous){
      if(this.pace>.05&&!this.aside.active&&this.ground){
        const target={...this.walker}
        for(const t of this.others)if(!isScenery(t.stock))interior(t.stock).guardBody(this.routes[t.key],t,target,previous)
        const dx=target.x-this.walker.x,dz=target.z-this.walker.z
        if((dx||dz)&&!this.ground.move(this.walker,dx,dz)){
          this.walker.x=previous.x
          this.walker.y=previous.y
          this.walker.z=previous.z
        }
      }
      this.stepAside(this.walker,previous,dt)
      const entry=this.pace>.05&&!this.aside.active?this.boardable():null
      if(entry&&!entry.parked&&!isScenery(entry.stock)){
        const door=this.entrance(entry,this.walker)
        if(door&&interior(entry.stock).walkingIn(door.portal,this.velocity))this.board(entry)
      }
    }
  }
  save():SessionSave|null{
    const {key,mode,view,clock,number,train,walker,displaced,ride,parked,meters}=this
    if(mode==='menu')return null
    const base:SaveBase={v:1,queue:this.separation.save(),key,seat:this.seat,time:clock,number,s:train.s,displaced,meters}
    if(this.unit)base.unit=this.unit
    if(this.stock!=='x54'||shortPlatforms(this.route.line)&&(mode!=='walk'||parked||this.assignment)){
      base.stock=this.stock
      if(this.assignment)base.assignment={...this.assignment}
    }
    const off:OffService={rider:null,rideId:undefined,offset:undefined}
    if(mode==='walk'&&walker&&!isTrainView(view)){
      if(this.ground?.passageSurface?.canSave?.(walker)===false||this.ground?.rata?.canSave?.(walker)===false)return null
      return {...base,...off,mode,view,point:{...walker},manual:null,...this.hire.active&&{bike:this.hire.save()},
        parked:parked?{key:parked.key,number:parked.number,cab:parked.cab.save()}:null}
    }
    if(mode==='drive'&&train instanceof Cab&&isTrainView(view)){
      return {...base,...off,mode,view,point:null,manual:train.save(),parked:null}
    }
    if(mode==='ride'&&ride&&this.rider&&isTrainView(view)){
      return {...base,mode,view,point:null,manual:null,parked:null,
        rider:{...this.rider},rideId:ride.uid,offset:ride.offset,...ride.arrived&&train.stop===0&&{arrived:true}}
    }
    throw Error('Incomplete journey')
  }
}
