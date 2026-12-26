// The passenger saloon shared by every tram, commuter train and Metro train. Each
// stock supplies its own dimensions. Behaviour belongs here.
import {finite,record} from '../../core/rc.js'
import {clamp,type Route,type Section} from '../../core/route.js'
import {stepWalker,type Horizontal,type Walker,type WalkInput,type WalkGround} from '../../core/stride.js'
import {occupied as commuters,type Door,type Seat} from './layout.js'

export interface Rider extends Walker {
  pitch: number
}
/** A saved passenger has a position and a view. Each vehicle checks its own aisle bounds. */
export function isRider(p:unknown):p is Rider {
  return record(p)&&finite(p.x)&&finite(p.z)&&finite(p.bearing)&&finite(p.pitch)
}

export interface Position extends Horizontal {
  y: number
}
export function isPedestrian(p:unknown):p is Rider & Position{
  return isRider(p)&&'y' in p&&finite(p.y)
}
export interface DoorState {
  doorSide: number
  flip?: boolean
}
export interface BodyState {
  s: number
  flip?: boolean
}
export interface RestState {
  speed: number
  stop: number
}
export interface PlatformGround {
  surface(x:number,z:number,y:number): {kind:string,blocked:boolean,y:number}
  shaft?(x:number,z:number,y:number):boolean
}
type Rest=RestState & DoorState & {doors:number}
type Train=BodyState & Rest
type Range=readonly [lo:number,hi:number]
/** Eye pose in the vehicle frame. f blends section i into i+1 across a joint. */
export interface EyePose extends Position {i:number,f:number,yaw:number,pitch:number}
export interface SaloonDoor extends Door {sill?:number,entryOffset?:number}

/** Seconds that the doors take. */
export interface DoorTimes {open:number;close:number}
/** Trams and commuter trains. */
const usualDoors:DoorTimes={open:1.38,close:1.75}

/** The floor that passengers walk on inside a train. */
export interface AisleSpec<D extends SaloonDoor=SaloonDoor> {
  lengths: readonly number[]
  centres: readonly number[]
  /** Continuous z along the vehicle, negative towards cab A. */
  doors: readonly D[]
  doorTimes?: DoorTimes
  /** Half the length of the floor plate between two sections. */
  joint: number
  reach: Range
  /** Parts of the train without a way through to each other, from cab A. All of reach when left out. */
  rooms?: readonly Range[]
  /** Clear width of the aisle at z. x tells which side is approached. */
  bounds(z:number,x:number): Range
  opening(door:D): Range
  eyeHeight(p:Horizontal): number
  /** The eye stays level when the car body tilts, and follows both bodies through a joint. */
  level?: boolean
}
export interface Spec<D extends SaloonDoor=SaloonDoor,S extends Seat=Seat> extends AisleSpec<D> {
  seats: readonly S[]
  halfWidth: number
  /** Default x of a standing passenger. */
  lane: number
  sections(route:Route,s:number,flip?:boolean): readonly Section[]
  floorAt(p:Horizontal): number
  /** Height of the point on a cushion that a standing passenger looks at. */
  cushion(seat:S): number
  pick: {angle:number,reaches(dx:number,dz:number,seat:S):boolean}
  /** Cab end and lateral limit from which a rider can take the controls. */
  desk: {z:number,x:number}
  /** reach: distance from the centreline for a walk straight in. */
  entry: {reach:number,through:number,aside:number,pitch:number}
  /** Height above rail at which to look for a platform when doors carry no sill. */
  sill?: number
  oneWay?: boolean
  /** Never leave through another door while standing in a doorway. */
  ownDoorOnly?: boolean
  occupied?(number:number,index:number): boolean
  /** Nobody can sit on this seat of this car, although it is free. */
  blocked?(number:number,index:number): boolean
  seatPose?(seat:S): EyePose
}
export type Portal<D extends SaloonDoor=SaloonDoor>=D & {
  y: number
  yaw: number
  project(p:Horizontal): {out:number,along:number}
  point(out:number,along?:number): Horizontal
}
export interface Entrance<D extends SaloonDoor=SaloonDoor> {
  d: Portal<D>
  out: number
  along: number
  distance: number
}

export const sideOf=(t:DoorState)=>t.flip?-t.doorSide:t.doorSide
export const openAtRest=(t:RestState & {doors:number})=>t.doors>=.78&&Math.abs(t.speed)<.01&&t.stop>=0
export const cabEnd=(t:{direction?:number,flip?:boolean})=>(t.direction===-1)!==!!t.flip?1:-1
export function walkingThroughDoor(distance:number,along:number,halfWidth:number,speed:number){
  return distance<1.54&&Math.abs(along)<halfWidth-.17&&speed<-.05
}

/** Slide along plinths and partitions instead of stopping at them. */
export function aisleGround(reach:(p:Horizontal)=>Range,bounds:(z:number,x:number)=>Range):WalkGround<Walker>{
  return {move(p,dx,dz){
    const z=clamp(p.z+dz,...reach(p)),x=clamp(p.x+dx,...bounds(z,p.x+dx))
    if(Math.abs(x-p.x)>Math.abs(dx)+1e-8)p.x+=clamp(x-p.x,-Math.abs(dz),Math.abs(dz))
    else{p.x=x;p.z=z}
    return true
  }}
}

/** Where a passenger can stand and walk, and which part of the train that is. */
export function createAisle<D extends SaloonDoor>(spec:AisleSpec<D>){
  const {lengths,centres,doors,doorTimes=usualDoors,joint,reach,rooms=[reach],bounds,opening,eyeHeight,level=false}=spec
  function sectionAt(z:number){
    for(let i=0;i<lengths.length-1;i++){
      const d=z-centres[i]-lengths[i]/2
      if(d<-joint)return {i,f:0}
      if(joint&&d<=joint)return {i,f:(d+joint)/(2*joint)}
    }
    return {i:lengths.length-1,f:0}
  }
  function beside(p:{z:number},side=1){
    return doors.find(d=>{
      const [lo,hi]=opening(d)
      return d.side===side&&p.z>=lo&&p.z<=hi
    })
  }
  const outside=(z:number,[lo,hi]:Range)=>Math.max(lo-z,z-hi)
  const roomAt=(z:number)=>rooms.reduce((a,b)=>outside(z,b)<outside(z,a)?b:a)
  const standing=(p:Rider):EyePose=>({...sectionAt(p.z),x:p.x,y:eyeHeight(p),z:p.z,yaw:-p.bearing,pitch:p.pitch})
  return {lengths,centres,doors,doorTimes,joint,level,bounds,sectionAt,beside,roomAt,standing,corridor:aisleGround(p=>roomAt(p.z),bounds)}
}

export function createSaloon<D extends SaloonDoor,S extends Seat & {yaw?:number}>(spec:Spec<D,S>){
  const {lengths,centres,doors,seats,halfWidth,joint,reach,bounds,opening,floorAt,eyeHeight,entry}=spec
  const {sectionAt,beside,standing,corridor,level,doorTimes}=createAisle(spec)
  const [minZ,maxZ]=reach,sides=new Set(doors.map(d=>d.side))
  const occupied=spec.occupied??commuters,blocked=spec.blocked??(()=>false)
  const taken=(number:number,index:number)=>occupied(number,index)||blocked(number,index)
  const halfTrain=lengths.reduce((sum,n)=>sum+n,0)/2

  function aisle(z=0,bearing=0,pitch=-.105,x=spec.lane):Rider{
    z=clamp(z,minZ,maxZ)
    return {x:clamp(x,...bounds(z,x)),z,bearing,pitch}
  }
  function stand(index:number){
    const s=seats[index]
    return s?aisle(s.z,s.yaw===undefined?s.facing===1?0:Math.PI:-s.yaw):null
  }
  function stride(p:Walker,velocity:Horizontal,input:WalkInput,dt:number){
    // Session already ticks at fixed intervals. Also accept whole display frames.
    const n=Math.max(1,Math.ceil(dt*120-1e-6))
    for(let i=0;i<n;i++)stepWalker(p,velocity,input,dt/n,corridor)
  }

  function freeSeat(number:number,index:number){
    return Number.isInteger(index)&&seats[index]&&!taken(number,index)?index:seats.findIndex((_,i)=>!taken(number,i))
  }
  function seatInSight(p:Rider,number:number){
    const c=Math.cos(p.pitch),eye=eyeHeight(p)
    const dx=Math.sin(p.bearing)*c,dy=Math.sin(p.pitch),dz=-Math.cos(p.bearing)*c
    let best=Math.cos(spec.pick.angle),hit=-1
    for(const [i,s] of seats.entries()){
      const x=s.x-p.x,y=spec.cushion(s)-eye,z=s.z-p.z
      if(!spec.pick.reaches(x,z,s))continue
      const dot=(x*dx+y*dy+z*dz)/Math.hypot(x,y,z)
      if(dot>best){best=dot;hit=i}
    }
    return hit>=0&&!taken(number,hit)?hit:-1
  }
  function pose(p:Rider|null,index=-1):EyePose|null{
    if(index!==-1)return seats[index]&&spec.seatPose?.(seats[index])||null
    return p&&standing(p)
  }
  const atDesk=(p:Rider,end:number)=>end*p.z>spec.desk.z&&p.x<spec.desk.x&&-end*Math.cos(p.bearing)>.55

  function portals(route:Route,t:BodyState & DoorState):Portal<D>[]{
    const side=sideOf(t)
    if(spec.oneWay&&t.flip||!sides.has(side))return []
    const parts=spec.sections(route,t.s,t.flip)
    return doors.filter(d=>d.side===side).map(d=>{
      const a=parts[d.section],u=d.z-centres[d.section]
      const c=Math.cos(a.yaw),s=Math.sin(a.yaw),level=Math.cos(a.pitch),v=u*level
      const x=a.x+v*s,z=a.z+v*c,y=a.y-u*Math.sin(a.pitch)
      return {...d,y,yaw:a.yaw,
        project:p=>({out:side*((p.x-x)*c-(p.z-z)*s),along:((p.x-x)*s+(p.z-z)*c)/level}),
        point:(out,along=0)=>({x:x+side*out*c+along*s*level,z:z-side*out*s+along*c*level})}
    })
  }
  function entrance(route:Route,t:Train,p:Position){
    if(!openAtRest(t))return null
    let nearest:Entrance<D>|null=null
    for(const d of portals(route,t)){
      const {out,along}=d.project(p),distance=Math.hypot(along,out-halfWidth)
      if(out<.86||Math.abs(p.y-d.y)>.95||distance>(nearest?.distance??8))continue
      nearest={d,out,along,distance}
    }
    return nearest
  }
  function enter({d,out,along}:Entrance<D>,p:Partial<Rider>){
    const [lo,hi]=opening(d)
    return out<entry.reach&&Math.abs(along)<d.width/2?
      aisle(clamp(d.z+along,lo,hi),p.bearing===undefined?-d.side*Math.PI/2:p.bearing+d.yaw,p.pitch,d.side*entry.through):
      aisle((lo+hi)/2,-d.side*Math.PI/2,entry.pitch,d.side*entry.aside)
  }
  function board(route:Route,t:Train,p:Position & Partial<Rider>){
    const portal=entrance(route,t,p)
    return portal&&enter(portal,p)
  }
  /** Whether a pedestrian moving at this velocity is stepping in through the door. */
  function walkingIn({d,out,along}:Entrance,v:Horizontal){
    const outward=(v.x*Math.cos(d.yaw)-v.z*Math.sin(d.yaw))*d.side
    // People at the door push a walker aside. Whoever still stands in the opening slips past its edge.
    return walkingThroughDoor(out-entry.reach+1.6,along,d.width/2+.17,outward)
  }
  /**
   * Where one steps out. Somebody who leaves the seat takes the next door if a wall of the station or a lift
   * stands right before the nearest one. The edge of a narrow platform and a fence are no such walls.
   */
  function landing(route:Route,t:Train,ground:PlatformGround,z:number,through=false){
    if(!openAtRest(t))return null
    const own=spec.ownDoorOnly?beside({z}):undefined
    const ordered=portals(route,t).sort((a,b)=>Math.abs(a.z-z)-Math.abs(b.z-z))
    let narrow:Position&Rider|null=null
    for(const d of ordered)if(!own||own.z===d.z)for(const out of [1.73,2.1,2.5,2.9]){
      const level=d.y+(d.sill??spec.sill??0),at=(out:number)=>{
        const {x,z}=d.point(out,d.entryOffset)
        return {x,z,p:ground.surface(x,z,level)}
      }
      const wall=(out:number)=>{
        const {x,z,p}=at(out)
        return p.kind==='passage'&&p.blocked||!!ground.shaft?.(x,z,level)
      }
      const {x,z,p}=at(out)
      if(p.kind!=='platform'||p.blocked||Math.abs(p.y-d.y)>=.65)continue
      const spot={x,y:p.y,z,bearing:d.side*Math.PI/2-d.yaw,pitch:-.061}
      if(through||![.4,.8,1.2,1.6].some(room=>wall(out+room)))return spot
      narrow??=spot
      break
    }
    return narrow
  }

  // Keep a pedestrian outside the body, moving or not, until an open doorway
  // admits them. They slide along the side they came from, or along the nose.
  function guardBody(route:Route,t:BodyState,p:Position,previous:Horizontal){
    const mid=route.pose(t.s)
    if(Math.hypot(mid.x-p.x,mid.z-p.z)>halfTrain+3)return
    const parts=spec.sections(route,t.s,t.flip),clear=halfWidth+.23
    for(const [i,a] of parts.entries()){
      const c=Math.cos(a.yaw),s=Math.sin(a.yaw)
      const u=((p.x-a.x)*s+(p.z-a.z)*c)/Math.cos(a.pitch),end=lengths[i]/2+.04
      if(Math.abs(u)>end+.19||Math.abs(p.y-a.y+u*Math.sin(a.pitch))>1.65)continue
      const old=(previous.x-a.x)*c-(previous.z-a.z)*s
      const x=(p.x-a.x)*c-(p.z-a.z)*s,side=Math.sign(old)
      if(Math.abs(old)>=halfWidth){
        if(Math.abs(u)>end||x*side>=Math.min(clear,Math.abs(old)))continue
        const push=clear*side-x
        p.x+=push*c
        p.z-=push*s
        return
      }
      // In front of the nose or behind the tail, where no other section follows.
      const was=((previous.x-a.x)*s+(previous.z-a.z)*c)/Math.cos(a.pitch),way=Math.sign(was)
      const next=[parts[i-1],parts[i+1]].some(b=>b&&((b.x-a.x)*s+(b.z-a.z)*c)*way>0)
      if(next||Math.abs(was)<end||u*way>=Math.min(end+.19,Math.abs(was)))continue
      const push=(Math.min(end+.19,Math.abs(was))*way-u)*Math.cos(a.pitch)
      p.x+=push*s
      p.z+=push*c
      return
    }
  }
  /** The outline of each section near a place. */
  function outline(route:Route,t:BodyState,p:Horizontal,room:number){
    const mid=route.pose(t.s)
    if(Math.hypot(mid.x-p.x,mid.z-p.z)>halfTrain+room+3)return []
    return spec.sections(route,t.s,t.flip).map((a,i)=>{
      const c=Math.cos(a.yaw),s=Math.sin(a.yaw),w=halfWidth+.2,l=lengths[i]/2+.3
      return {y:a.y,ring:[[-w,-l],[w,-l],[w,l],[-w,l]].map(([x,u]):[number,number]=>[a.x+x*c+u*s,a.z-x*s+u*c])}
    })
  }
  return {lengths,centres,doors,doorTimes,seats,joint,level,outline,lane:spec.lane,minZ,maxZ,halfWidth,occupied,blocked,freeSeat,sectionAt,floorAt,beside,aisle,stand,stride,
    seatInSight,pose,atDesk,portals,entrance,board,walkingIn,landing,guardBody,
    // A method, so that a saloon with richer doors still satisfies Saloon.
    enter(portal:Entrance<D>,p:Partial<Rider>){return enter(portal,p)}}
}
/** What a caller may rely on for any stock. */
export type Saloon=ReturnType<typeof createSaloon<SaloonDoor,Seat>>
