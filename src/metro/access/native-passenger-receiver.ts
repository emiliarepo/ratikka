import {stockGeometry} from '../stock.js'
import type {Scene} from 'three'
import type {MetroData} from '../data.js'
import type {Adjustments,MetroFrame,MetroRun,MetroService} from '../service.js'
import {centralCompassNativeOrigin} from '../central/railway-native-depth.js'
import {kalaNorthA,kalaSouthA,kalaStreetStation} from '../kalasatama/street-a.js'
import {kalaOrigin} from '../kalasatama/checkpoint.js'
import {fitsKulosaariPassengerIsland,kulosaariNativeA,kulosaariStation} from '../kulosaari/native-a.js'
import {fitted} from '../kulosaari/native-underpass.js'
import {nativeStreetPair} from '../east-access/contract.js'
import {ownsNativeStreetRenderer} from './native-renderer.js'
import {sourceKalaOrigin} from './native-room-owners.js'
import {nativePassengerAperture} from './native-passenger-aperture.js'
import type {StreetPortal,StreetPortals} from './street-portal.js'

type Point=readonly [number,number,number]
type Direction=0|1
type Endpoint={readonly cityStation:string;readonly stopId:string;readonly entrance:string;readonly room:'compass'|'kala'}
const centralA='n189437356'
const endpointPairs=[
  [{cityStation:'1000103',stopId:'1020601',entrance:centralA,room:'compass'},
   {cityStation:'1000107',stopId:'1100601',entrance:kalaSouthA,room:'kala'}],
  [{cityStation:'1000107',stopId:'1100602',entrance:kalaNorthA,room:'kala'},
   {cityStation:'1000103',stopId:'1020602',entrance:centralA,room:'compass'}],
] as const satisfies readonly (readonly [Endpoint,Endpoint])[]
interface PhysicalWorld {readonly registry:StreetPortals;readonly scene:Scene;readonly data:MetroData}
interface BoundStop {
  readonly portal:StreetPortal
  readonly index:number
  readonly stopId:string
  readonly side:'left'|'right'
}
interface DestinationPair {
  readonly route:MetroService['routes'][Direction]
  readonly origin:BoundStop
  readonly receiver:BoundStop
  readonly stillMounted:()=>boolean
  readonly strictScheduled?:true
  readonly reboard?:{readonly run:MetroRun;readonly offset:number;readonly doorIndex:number;readonly readyAt:number}
}
export interface NativePassengerRoomStudy {readonly direction:Direction;readonly origin:string;readonly receiver:string;readonly result:'room-study-only'}
export interface NativePassengerRideStudy {readonly link:NativePassengerRoomStudy;readonly doorIndex:number;readonly run:MetroRun;readonly offset:number}
const links=new WeakMap<NativePassengerRoomStudy,DestinationPair>()
const rides=new WeakSet<NativePassengerRideStudy>()
const deck=(owner:BoundStop,foot:Point,owns:(foot:Point,door:StreetPortal)=>boolean)=>owns(foot,owner.portal)

function portalAt({registry,scene,data}:PhysicalWorld,endpoint:Endpoint){
  if(endpoint.room==='kala')return sourceKalaOrigin(registry,scene,data,endpoint.entrance,true)
  const p=centralCompassNativeOrigin(scene,registry.atStation(endpoint.cityStation),endpoint.entrance,true)
  if(ownsNativeStreetRenderer(registry,scene,data,p,'central-west-depth'))return p
}

/** Pilot design only: bind a pair to one actual Stage, loaded source,
 * exact original entrance object, and directional stop identity. Does not
 * activate rooms, change any menu or claim the reverse ride is verified. */
export function bindNativePassengerRoomStudy(world:PhysicalWorld,service:MetroService,direction:Direction,
  actualOrigin:StreetPortal):NativePassengerRoomStudy|undefined{
  if(direction!==0&&direction!==1)return
  const route=service.routes[direction]
  if(route.stops!==world.data.directions.find(d=>d.id===direction)?.stops)return
  const bind=(p:Endpoint):BoundStop|undefined=>{
    const portal=portalAt(world,p)
    const index=route.stops.findIndex(s=>s.station===p.cityStation&&s.stopId===p.stopId)
    if(!portal||portal.station!==p.cityStation||index<0)return
    return {portal,index,stopId:p.stopId,side:route.stops[index].side}
  }
  const [from,to]=endpointPairs[direction],origin=bind(from),receiver=bind(to)
  if(!origin||!receiver||origin.portal!==actualOrigin||origin.index>=receiver.index)return
  const result=Object.freeze({result:'room-study-only',direction,origin:origin.portal.entrance,receiver:receiver.portal.entrance} as const)
  links.set(result,{route,origin,receiver,
    stillMounted:()=>portalAt(world,from)===origin.portal&&portalAt(world,to)===receiver.portal})
  return result
}

/** Prepare only a physical-ownership study for the exact adjacent original
 * westbound decks. No current app caller, URL selection, renderer grant,
 * receiver construction, departure/UI action or public authority. A future
 * ordinary caller must separately own both rooms and the service handoff. */
export function bindKulosaariWestPassengerStudy(world:PhysicalWorld,service:MetroService,
  origin:StreetPortal):NativePassengerRoomStudy|undefined{
  if(!nativeStreetPair(world.data))return
  const {registry,scene,data}=world,route=service.routes[1],direction=1 as const
  const ownsRoute=()=>route.stops===data.directions.find(d=>d.id===1)?.stops
  if(!ownsRoute())return
  const a=route.stops.findIndex(s=>s.station===kulosaariStation&&s.stopId==='1420602'&&s.side==='left')
  const b=route.stops.findIndex(s=>s.station===kalaStreetStation&&s.stopId==='1100602'&&s.side==='right')
  if(a<0||b!==a+1||!route.stations[a].platform.every(p=>p[1]===fitted.deck)||
    Math.abs(route.pose(route.stops[a].s).y-fitted.rail)>.001)return
  const start=()=>registry.atStation(kulosaariStation)
  const finish=()=>kalaOrigin(scene,registry.atStation(kalaStreetStation),kalaNorthA)
  const currentOrigin=()=>{
    const doors=start()
    return doors.length===1&&doors[0]===origin&&origin.entrance===kulosaariNativeA&&
      origin.group.parent===scene&&origin.aboveGround===true&&!!origin.contact.advanceSupport&&
      fitsKulosaariPassengerIsland(origin,route.stations[a])
  }
  if(!currentOrigin())return
  const to=finish()
  if(!to?.platformDeckAt||!to.contact.advanceSupport)return
  const result=Object.freeze({result:'room-study-only',direction,origin:origin.entrance,receiver:to.entrance} as const)
  links.set(result,{route,origin:{portal:origin,index:a,stopId:'1420602',side:'left'},
    receiver:{portal:to,index:b,stopId:'1100602',side:'right'},
    stillMounted:()=>ownsRoute()&&currentOrigin()&&finish()===to,strictScheduled:true})
  return result
}

export interface LivePassengerFrame {readonly clock:number;readonly changes?:Adjustments}
export type NativePassengerFootOwner=(foot:Point,door:StreetPortal)=>boolean

/** Called only by an exact signed local Corridor which owns both genuine
 * receivers. This is not a new role, query selector or public authority. */
export function prepareKalaSameTrainReboard(world:PhysicalWorld,service:MetroService,
  arriving:NativePassengerRideStudy,frame:MetroFrame,foot:Point,
  ownsFloor:NativePassengerFootOwner,live:LivePassengerFrame,
  kalaOwner:()=>StreetPortal|undefined,centralOwner:()=>StreetPortal|undefined):NativePassengerRoomStudy|undefined{
  const {registry,scene,data}=world,route=service.routes[1]
  const before=links.get(arriving.link)
  if(!before?.strictScheduled||before.reboard||before.route!==route||arriving.link.direction!==1||
    before.origin.portal.entrance!==kulosaariNativeA||before.receiver.stopId!=='1100602'||
    arriving.run.trip.line!=='M1'||!nativeStreetPair(data))return
  const at=checkNativePassengerArrival(arriving,frame,foot,ownsFloor,live)
  const origin=kalaOwner(),receiver=centralOwner()
  if(!at||!origin||at.portal!==origin||origin!==before.receiver.portal||origin.entrance!==kalaNorthA||
    receiver===undefined||receiver.entrance!==centralA||receiver.station!=='1000103')return
  const a=before.receiver.index,b=route.stops.findIndex(s=>s.station===receiver.station&&
    s.stopId==='1020602'&&s.side==='left')
  if(b<=a)return
  const stillMounted=()=>before.stillMounted()&&
    route.stops===data.directions.find(d=>d.id===1)?.stops&&
    kalaOrigin(scene,registry.atStation(origin.station),kalaNorthA)===origin&&kalaOwner()===origin&&
    centralCompassNativeOrigin(scene,registry.atStation(receiver.station),centralA,true)===receiver&&centralOwner()===receiver
  if(!stillMounted())return
  const continued=Object.freeze({result:'room-study-only',direction:1,origin:origin.entrance,receiver:receiver.entrance} as const)
  links.set(continued,{route,origin:before.receiver,receiver:{portal:receiver,index:b,stopId:'1020602',side:'left'},
    stillMounted,strictScheduled:true,reboard:{run:arriving.run,offset:arriving.offset,doorIndex:arriving.doorIndex,
      // Finish the original outward eye glide before reversing it at a door.
      readyAt:live.clock+.94}})
  return continued
}

export function nativePassengerLockedRate(ride:NativePassengerRideStudy|undefined){
  return !!ride&&rides.has(ride)&&links.get(ride.link)?.strictScheduled===true
}
function actualBerth(bound:DestinationPair,which:BoundStop,frame:MetroFrame,live?:LivePassengerFrame){
  if(!bound.strictScheduled)return true
  if(!live||!Number.isFinite(live.clock)||frame.path||Math.abs(frame.s-bound.route.stops[which.index].s)>1e-5||
    (frame.run.trip.line!=='M1'&&frame.run.trip.line!=='M2')||!bound.route.runs.includes(frame.run))return false
  const at=bound.route.sample(frame.run,live.clock,frame.offset,live.changes)
  const through=bound.route.sample(frame.run,live.clock+.94,frame.offset,live.changes)
  // Finish the physical camera crossing before the scheduled leaves
  // close. No dispatch hold or artificial time advance is introduced.
  return at.stop===which.index&&at.speed===0&&at.s===frame.s&&Math.abs(at.doors-frame.doors)<1e-7&&
    through.stop===which.index&&through.speed===0&&through.doors>=.94
}

/** Study API; caller still owns the candidate actual departure and the
 * directional floor contact. No generic radius, nearest door, or UI jump. */
export function checkNativePassengerBoard(link:NativePassengerRoomStudy,frame:MetroFrame,index:number,foot:Point,
  ownsFloor:(foot:Point,door:StreetPortal)=>boolean,live?:LivePassengerFrame):NativePassengerRideStudy|undefined{
  const bound=links.get(link)
  const reboard=bound?.reboard
  if(reboard&&(!live||live.clock<reboard.readyAt||
    reboard.run!==frame.run||reboard.offset!==frame.offset||reboard.doorIndex!==index))return
  if(!bound||!bound.stillMounted()||frame.stop!==bound.origin.index||
     (!bound.strictScheduled&&frame.run.trip.line!=='M1')||!actualBerth(bound,bound.origin,frame,live)||
     !bound.route.runs.includes(frame.run)||!Number.isFinite(frame.offset))return
  if(!nativePassengerAperture({geometry:stockGeometry(frame.run.stock),rail:frame.path??bound.route,s:frame.s,doorIndex:index,side:bound.origin.side,
    speed:frame.speed,openness:frame.doors,foot},p=>deck(bound.origin,p,ownsFloor)))return
  const ride=Object.freeze({link,doorIndex:index,run:frame.run,offset:frame.offset})
  rides.add(ride)
  return ride
}

/** Re-check actual room ownership at arrival and use the same car/door
 * with the destination track's own side. An intermediate or rejected
 * room cannot be substituted for the exact receiver. */
export function checkNativePassengerArrival(ride:NativePassengerRideStudy,frame:MetroFrame,foot:Point,
  ownsFloor:(foot:Point,door:StreetPortal)=>boolean,live?:LivePassengerFrame){
  if(!rides.has(ride))return
  const bound=links.get(ride.link)
  if(!bound||!bound.stillMounted()||frame.stop!==bound.receiver.index||frame.run!==ride.run||frame.offset!==ride.offset||
     !actualBerth(bound,bound.receiver,frame,live)||bound.strictScheduled&&bound.receiver.portal.platformDeckAt?.([...foot])===0)return
  const aperture=nativePassengerAperture({geometry:stockGeometry(frame.run.stock),rail:frame.path??bound.route,s:frame.s,doorIndex:ride.doorIndex,side:bound.receiver.side,
    speed:frame.speed,openness:frame.doors,foot},p=>deck(bound.receiver,p,ownsFloor))
  return aperture&&{portal:bound.receiver.portal,stopId:bound.receiver.stopId,aperture}
}
