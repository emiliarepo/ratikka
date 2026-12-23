// How prams and wheelchairs get on and off. All places are in the frame of the tram section:
// x to the side of the door, z along the car. Drawing only: the timetable knows nothing of it.
import {angle,clamp,mix} from '../../core/route.js'
import type {Aid} from '../people/aid.js'

export type Wheels=Exclude<Aid,'stick'>
export interface Spot {x:number;z:number;yaw:number}
/** A person and what they push. In a wheelchair the two are one. */
export interface Stand {person:Spot;load:Spot}
/** The free bay against the wall opposite a door: its distance from the middle of the car,
 * and how far the chair and the pram stand from the middle of the doorway. A pram that has no room to turn
 * there does so `turn` metres from the middle of the car. */
export interface WheelBay {section:number;wall:number;chair:number;pram:number;turn?:number}

/** Metres from the person to the middle of the pram, and half the length of either. */
const ahead=1,half=.5
const pace=1.05,spin=1.9

/** Both in one line, looking towards (dx,dz). The place is that of the load. */
export function rigid(aid:Wheels,x:number,z:number,dx:number,dz:number):Stand{
  const long=Math.hypot(dx,dz),yaw=Math.atan2(-dx,-dz),back=aid==='pram'?ahead/long:0
  return {person:{x:x-dx*back,z:z-dz*back,yaw},load:{x,z,yaw}}
}
/** Where they stay while the tram moves. */
export function parked(aid:Wheels,bay:WheelBay,side:number,z:number):Stand{
  const x=-side*bay.wall
  if(aid==='chair')return rigid(aid,x,z+side*bay.chair,0,side)
  // The pram stands along the wall and its owner beside the handle.
  const at=z+side*bay.pram
  return {load:rigid('chair',x,at,0,side).load,person:{x:x+side*.56,z:at-side*.56,yaw:side*Math.PI/2}}
}
/** The way in from the edge of the platform to the bay. */
function inside(aid:Wheels,bay:WheelBay,side:number,z:number):Stand[]{
  const end=parked(aid,bay,side,z)
  if(aid==='pram'&&bay.turn)return [rigid(aid,-side*bay.turn,z,-side,0),parked(aid,{...bay,wall:bay.turn},side,z),end]
  return aid==='chair'?
    // Forwards through the door, a turn on the spot, and backwards against the wall.
    [rigid(aid,0,z+side*.3,-side,0),rigid(aid,0,z+side*.3,side,side),end]:
    [rigid(aid,-side*.4,z,-side,0),end]
}
/** Beside the door, `along` metres away from it and `deep` metres from the middle of the track. */
export const waitingAt=(aid:Wheels,side:number,z:number,along:number,deep:number)=>rigid(aid,side*deep,z+side*along,0,-side)
export function wayIn(aid:Wheels,bay:WheelBay,side:number,z:number,home:Stand):Stand[]{
  return [home,rigid(aid,side*2.3,z+side*.4,-side,-side),rigid(aid,side*1.95,z,-side,0),...inside(aid,bay,side,z)]
}
/** `way` 1 or -1 is the way along the platform, `far` how far they go, and `from` the door where they got on. */
export function wayOut(aid:Wheels,bay:WheelBay,side:number,z:number,way=-1,far=2.4,from={side,z}):Stand[]{
  const to=side*way,away=[rigid(aid,side*2.3,z+to*.4,side,to),rigid(aid,side*2.6,z+to*far,0,to)]
  // The bay is beside a door on the other side: along the middle of the car to this one, and forwards out.
  if(from.side!==side)return [parked(aid,bay,from.side,from.z),rigid(aid,side*.05,z,0,from.side),rigid(aid,side*.1,z,side,0),
    rigid(aid,side*1.95,z,side,0),...away]
  const [first,...rest]=inside(aid,bay,side,z).reverse()
  if(aid==='pram')return [first,...rest,
    // Backwards over the sill, as most people do it, and then away along the platform.
    rigid(aid,side*2.1,z,-side,0),rigid(aid,side*2.3,z+to*.3,-side,to),rigid(aid,side*2.6,z+to*far,0,to)]
  return [first,rest[0],rigid(aid,0,z+side*.3,side,0),rigid(aid,side*1.95,z,side,0),...away]
}

const between=(a:Spot,b:Spot,t:number):Spot=>({x:mix(a.x,b.x,t),z:mix(a.z,b.z,t),yaw:a.yaw+angle(a.yaw,b.yaw)*t})
const far=(a:Spot,b:Spot)=>Math.hypot(a.x-b.x,a.z-b.z)
/** Seconds from one stand to the next. */
const time=(a:Stand,b:Stand)=>Math.max(far(a.person,b.person)/pace,far(a.load,b.load)/pace,
  Math.abs(angle(a.person.yaw,b.person.yaw))/spin,Math.abs(angle(a.load.yaw,b.load.yaw))/spin)

export class Ride {
  at=0
  readonly length:number
  private readonly starts:number[]=[]
  constructor(private readonly way:readonly Stand[]){
    let sum=0
    for(let i=1;i<way.length;i++){this.starts.push(sum);sum+=time(way[i-1],way[i])}
    this.length=sum
  }
  stand(at=this.at):Stand{
    const {way,starts}=this
    let i=starts.length-1
    while(i>0&&starts[i]>at)i--
    const end=i+1<starts.length?starts[i+1]:this.length,t=clamp((at-starts[i])/(end-starts[i]),0,1)
    return {person:between(way[i].person,way[i+1].person,t),load:between(way[i].load,way[i+1].load,t)}
  }
  /** Move on, or back when `back` is set. Gives the speed of the person, below zero when they walk or roll backwards. */
  step(dt:number,back:boolean){
    const before=this.stand().person
    this.at=clamp(this.at+(back?-dt:dt),0,this.length)
    const after=this.stand().person,ahead=(after.x-before.x)*-Math.sin(after.yaw)+(after.z-before.z)*-Math.cos(after.yaw)
    return dt?far(before,after)/dt*(ahead<-1e-6?-1:1):0
  }
  /** Room that the whole way takes outside the tram, as circles. */
  *room(side:number):Generator<{x:number;z:number;r:number}>{
    for(let at=0;at<=this.length;at+=.2){
      const {person,load}=this.stand(at)
      for(const [p,r] of [[person,.3],[load,.5]] as const)if(p.x*side>1.45)yield {x:p.x,z:p.z,r}
    }
  }
}
/** The part of the load that is closest to the inside, or the outside, of the tram. */
export const reachOf=({person,load}:Stand,side:number,out:boolean)=>
  out?Math.max(person.x*side,load.x*side+half*.6):load.x*side-half

/** What the person holds, in their own frame. */
export function holdOf({person,load}:Stand):Spot|undefined{
  // The handle frame of a pram starts where its owner stands when they walk behind it.
  const x=load.x+Math.sin(load.yaw)*ahead-person.x,z=load.z+Math.cos(load.yaw)*ahead-person.z,yaw=angle(person.yaw,load.yaw)
  if(Math.hypot(x,z)<.001&&Math.abs(yaw)<.001)return
  const c=Math.cos(person.yaw),s=Math.sin(person.yaw)
  return {x:c*x-s*z,z:s*x+c*z,yaw}
}
