// People with a pram or a wheelchair between a platform and the free bay of a train or a Metro car.
// Drawing only: the timetable never waits for them. Trams have their own exchange, in exchange.ts.
import {seed as hash} from '../people/kit.js'
import {owner} from '../people/aid.js'
import type {StreetPerson} from '../people/index.js'
import {mix,smooth} from '../../core/route.js'
import {holdOf,rigid,Ride,type Spot,type Stand,type Wheels} from './wheels.js'

export type Lane=1|-1
/** The middle of a car at a door, on the floor. x is to the right and z to the back, as in the body of a car.
 * `climb` is how much the floor rises for each metre forwards. */
export interface Frame {x:number;y:number;z:number;tx:number;tz:number;climb:number}
/** The way from a door to a free bay, seen from the middle of the doorway. */
export interface Room {
  /** From the middle of the car to the edge of the door. */
  sill:number
  /** The middle of the way between the screens at the door, and how far along the car it is clear of them. */
  mid:number;past:number
  /** Where the pram or the wheelchair stands. */
  x:number;z:number
  /** How far behind the middle of a pram its owner stands, when it isn't right beside the handle. */
  back?:number
}
/** Metres from the sill to those who wait, and from the door along the platform. */
const deep=1.3,beside=1.7

export function parkedIn(aid:Wheels,bay:Room):Stand{
  const load=rigid('chair',bay.x,bay.z,0,bay.z).load,inner=-Math.sign(bay.x)
  // The owner of a pram stands beside the handle and faces it.
  return {load,person:aid==='chair'?load:{x:bay.x+inner*.56,z:bay.z-Math.sign(bay.z)*(bay.back??.56),yaw:inner*Math.PI/2}}
}
/** In the car, clear of the screens beside the door. */
const turned=(aid:Wheels,bay:Room)=>rigid(aid,bay.mid,Math.sign(bay.z)*bay.past,0,bay.z)
/** In front of narrow screens they turn on the spot first. The owner of a pram steps close to the handle, so that both fit. */
function onSpot(aid:Wheels,{mid,z,past}:Room,side:number):Stand[]{
  if(past<=1)return []
  const way=Math.sign(z)
  if(aid==='chair')return [rigid(aid,mid,0,0,way)]
  const yaw=Math.atan2(side,-way)
  return [{load:{x:mid,z:way*.2,yaw},person:{x:mid+side*.35,z:-way*.45,yaw}},rigid(aid,mid,way*.3,0,way)]
}
/** Beside the door, facing it. `lane` is the side of the door along the platform. */
export const homeOf=(aid:Wheels,{sill}:Pick<Room,'sill'>,side:number,lane:Lane)=>rigid(aid,side*(sill+deep),lane*beside,0,-lane)
export function boarding(aid:Wheels,bay:Room,side:number,lane:Lane,home=homeOf(aid,bay,side,lane)):Stand[]{
  const {sill,mid}=bay
  return [home,rigid(aid,side*(sill+1.15),lane*.35,-side*.3,-lane),rigid(aid,side*(sill+.85),0,-side,0),rigid(aid,mid,0,-side,0),
    ...onSpot(aid,bay,side),turned(aid,bay),parkedIn(aid,bay)]
}
export function leaving(aid:Wheels,bay:Room,side:number,lane:Lane):Stand[]{
  // A pram goes backwards over the sill, as most people do it.
  if(aid==='pram')return boarding(aid,bay,side,lane).reverse()
  const {sill,mid}=bay,out=side*(sill+deep),along=lane*beside
  return [parkedIn(aid,bay),turned(aid,bay),...onSpot(aid,bay,side),rigid(aid,mid,0,side,0),rigid(aid,side*(sill+.85),0,side,0),
    rigid(aid,out,along,0,lane),rigid(aid,out,along,-side,0),homeOf(aid,bay,side,lane)]
}
/** When the first part comes to the doorway and when the last part is through it, in seconds of the ride. */
function doorway(ride:Ride,sill:number){
  let from=Infinity,to=0
  for(let at=0;at<=ride.length;at+=.05){
    const {person,load}=ride.stand(at)
    if([[person.x,.35],[load.x,.55]].every(([x,r])=>Math.abs(Math.abs(x)-sill)>r))continue
    from=Math.min(from,at);to=at
  }
  return {from,to}
}

export interface Rider {id:number;aid:Wheels;way:number;speed:number}
interface Waiting {rider:Rider;lane:Lane;at:Frame;stand:Stand;claimed:boolean}
/** One side of the track where a door for wheels stops, with room for somebody on each side of the door. */
export interface Place {at:Frame;side:number;waiting:Waiting[];closed:Set<Lane>;checked:boolean}
interface Move {rider:Rider;ride:Ride;place:Place;lane:Lane;out:boolean;at:Frame;door:{from:number;to:number};back:boolean;closing:boolean;waiting?:Waiting}
/** The bay of one car. */
export interface Seat {aboard?:Rider;move?:Move;open:number;served?:Place}
/** Somebody to draw. Without a deck they stay in the car. */
export interface Shown {rider:Rider;stand:Stand;at:Frame;deck?:number}

const random=(key:number)=>hash(key^0x51ab3)%997/997
/** Most have a pram, the others a wheelchair. Everybody else is on foot. */
export function somebody(key:number,share:number):Rider|undefined{
  const lot=random(key)
  if(lot>=share)return
  const aid=lot<share*.7?'pram':'chair'
  return {id:owner(aid,hash(key)%1e6*100),aid,way:0,speed:0}
}
export function placeAt(at:Frame,side:number,sill:number,key:number,share:number):Place{
  const rider=somebody(key,share),lane:Lane=hash(key)%2?1:-1
  return {at,side,closed:new Set(),checked:false,
    waiting:rider?[{rider,lane,at,stand:homeOf(rider.aid,{sill},side,lane),claimed:false}]:[]}
}
/** The floor outside a door that a pram and a wheelchair need on one side of it, as circles in the world. */
export function floorFor({at,side}:Place,bay:Room,lane:Lane){
  return (['pram','chair'] as const).flatMap(aid=>[...new Ride(boarding(aid,bay,side,lane)).room(side)])
    .filter(p=>Math.abs(p.x)>bay.sill).map(p=>({...placed(at,p),r:p.r}))
}
export function close(place:Place,lane:Lane){
  place.closed.add(lane)
  place.waiting=place.waiting.filter(w=>w.lane!==lane)
}

export const placed=(f:Frame,{x,z}:{x:number;z:number})=>({x:f.x-f.tz*x-f.tx*z,z:f.z+f.tx*x-f.tz*z})
export const heading=(f:Pick<Frame,'tx'|'tz'>)=>Math.atan2(-f.tx,-f.tz)
/** A stand in one frame, seen from another. */
function seen(stand:Stand,from:Frame,to:Frame):Stand{
  const turn=heading(from)-heading(to)
  const spot=({x,z,yaw}:Spot)=>{
    const p=placed(from,{x,z}),dx=p.x-to.x,dz=p.z-to.z
    return {x:-dx*to.tz+dz*to.tx,z:-dx*to.tx-dz*to.tz,yaw:yaw+turn}
  }
  return {person:spot(stand.person),load:spot(stand.load)}
}

interface Visit {
  dt:number
  /** Where the door is now, and the way inside. */
  at:Frame;bay:Room
  /** The place where the train stands, and how far its doors are open. */
  place?:Place;doors:number
  /** Everybody has to get off, or nobody may get on. */
  empty?:boolean;ends?:boolean
  key:number
}
function start(seat:Seat,place:Place,{at,bay,empty,ends}:Visit,lot:number){
  const {aboard}=seat,way=at.tx*place.at.tx+at.tz*place.at.tz>0?1:-1,side=place.side*way
  const lane=aboard&&(empty||lot<.55)?([1,-1] as const).find(l=>!place.closed.has(l)&&!place.waiting.some(w=>w.lane===l)):undefined
  if(aboard&&lane){
    const ride=new Ride(leaving(aboard.aid,bay,side,lane*way as Lane))
    seat.move={rider:aboard,ride,place,lane,out:true,at,door:doorway(ride,bay.sill),back:false,closing:false}
    seat.aboard=undefined
  }else if(!aboard&&!ends){
    const waiting=place.waiting.find(w=>!w.claimed)
    if(!waiting)return
    const {rider,lane}=waiting,ride=new Ride(boarding(rider.aid,bay,side,lane*way as Lane,seen(waiting.stand,waiting.at,at)))
    waiting.claimed=true
    seat.move={rider,ride,place,lane,out:false,at,door:doorway(ride,bay.sill),back:false,closing:false,waiting}
  }
}
/** Leave everybody where they were going, also when nobody sees the train any more. */
export function settle(seat:Seat){
  const {move}=seat
  if(!move)return
  const {rider,ride,place,lane,out,at,back,waiting}=move
  seat.move=undefined
  rider.speed=0
  if(out===back)seat.aboard=rider
  if(!waiting){
    if(!back)place.waiting.push({rider,lane,at,stand:ride.stand(ride.length),claimed:false})
  }else if(back)waiting.claimed=false
  else place.waiting.splice(place.waiting.indexOf(waiting),1)
}
function advance(seat:Seat,move:Move,dt:number,doors:number){
  const {ride,door,rider}=move
  if(doors<.9&&!move.closing){
    // On an early close they go to the nearer side.
    move.closing=true
    move.back=ride.at<door.to&&ride.at-door.from<door.to-ride.at
  }
  const between=ride.at>door.from&&ride.at<door.to
  rider.speed=ride.step(dt*(move.closing&&between?2:1),move.back)
  rider.way+=rider.speed*dt
  if(move.back?ride.at<=0:ride.at>=ride.length)settle(seat)
}
/** One step of a bay and its door. Gives whoever is in the bay or on the way, but nobody who waits. */
export function visit(seat:Seat,now:Visit):Shown|undefined{
  const {dt,at,bay,place,doors,key}=now
  if(!place)seat.served=undefined
  seat.open=place&&doors>=.9?seat.open+dt:0
  if(place?.checked&&seat.served!==place&&!seat.move&&seat.open>.3+random(key+91)*.8){
    seat.served=place
    start(seat,place,now,random(key+hash(Math.round(place.at.x*7+place.at.z))))
  }
  const {move}=seat
  if(move){
    advance(seat,move,dt,doors)
    // Who ends up in the train moves with it, everybody else stays with the platform.
    const aboard=move.out===move.back
    // `waitingAt` shows whoever has arrived on the platform.
    return seat.move||aboard?{rider:move.rider,stand:move.ride.stand(),at:aboard?at:move.at,deck:move.place.at.y}:undefined
  }
  if(seat.aboard)return {rider:seat.aboard,stand:parkedIn(seat.aboard.aid,bay),at}
}
export const waitingAt=(place:Place):Shown[]=>place.checked?place.waiting.filter(w=>!w.claimed)
  .map(({rider,stand,at})=>({rider,stand,at,deck:place.at.y})):[]

/** The person as `people` draws them, and the middle of what stands on the floor. */
export function figure({rider:{id,aid,speed},stand,at:f,deck}:Shown,sill:number){
  const {person,load}=stand,turn=heading(f)
  // The car follows its slope. On the platform the floor is level.
  const height=({x,z}:{x:number;z:number})=>{
    const floor=f.y-f.climb*z
    return deck===undefined?floor:mix(floor,deck,smooth((Math.abs(x)-sill+.05)/.3))
  }
  const {x,z}=placed(f,person),y=height(person)
  let hold:StreetPerson['hold'],climb:number|undefined
  if(aid==='pram'){
    // Both axles stand on the floor. The rear one is .26 m behind the middle and the front one .25 m ahead.
    const dx=-Math.sin(load.yaw),dz=-Math.cos(load.yaw)
    const rear=height({x:load.x-dx*.26,z:load.z-dz*.26}),front=height({x:load.x+dx*.25,z:load.z+dz*.25})
    climb=Math.atan((front-rear)/.51)
    hold={...holdOf(stand)??{x:0,z:0,yaw:0},y:rear-.74*Math.tan(climb)-y}
  }
  const actor:StreetPerson={id,x,y,z,yaw:turn+person.yaw,speed,pose:aid==='chair'?'sit':Math.abs(speed)>.04?'walk':'stand',aid,hold,climb}
  return {actor,load:{...placed(f,load),y:height(load),yaw:turn+load.yaw}}
}
