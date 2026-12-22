import type {Matrix4} from 'three'
import type {Antic} from '../../audio/index.js'
import type {SetPieceGate} from '../encounters/choreography.js'
import {angle,approach,clamp} from '../../core/route.js'
import type {Spot,StreetPerson} from '../people/index.js'
import type {Part} from '../people/kit.js'

export type {Spot} from '../people/index.js'
/** A person in the scene's own frame. Metres and radians, facing negative z at yaw 0. */
export interface Figure extends Pick<StreetPerson,'hands'|'look'|'bow'|'officer'|'robe'|'wears'|'pose'> {x:number;z:number;yaw:number;speed?:number
  /** How far above the ground the feet are. */
  up?:number}
export interface Take {
  /** Seconds since the player came close enough. Stays at 0 in the opening picture. */
  readonly t:number
  readonly dt:number
  /** Game clock for idle movement. */
  readonly clock:number
  readonly base:Matrix4
  readonly player:{readonly x:number;readonly z:number;readonly speed:number}|null
  readonly season:string
  /** How many people the settings allow: 0 for Light and phones, 2 for High. */
  readonly crowd:0|1|2
  /** Whether any of the ground within a metre of this point is in the picture. */
  seen(x:number,z:number):boolean
  /** Ground height at a point, relative to the middle of the scene. */
  floor(x:number,z:number):number
  cast(n:number,figure:Figure):void
  /** A lamp for this frame, in metres and watts of the night's own lamps. It shines downwards. */
  light(x:number,y:number,z:number,reach:number,power:number,colour:readonly [number,number,number]):void
  /** A caption, once per visit. */
  say(line:string):void
  /** A sound, once per label and visit. */
  cue(kind:Antic,label?:string):void
}
export type Play=(take:Take)=>void
export interface Scene {
  readonly id:string
  readonly station:string
  readonly x:number
  readonly y:number
  readonly z:number
  readonly yaw:number
  /** Everything stays within this many metres of the middle. */
  readonly room:number
  /** Seconds until the closing picture when nobody interferes. */
  readonly length:number
  readonly gate:SetPieceGate
  build(part:Part):Play
}

/** Heading of a figure that looks from a to b. */
export const towards=(ax:number,az:number,bx:number,bz:number)=>Math.atan2(ax-bx,az-bz)
/** How far and which way a head turns to look at a point, within reason. */
export const glance=(f:{x:number;z:number;yaw:number},x:number,z:number,nod=0):readonly [number,number]=>
  [clamp(angle(f.yaw,towards(f.x,f.z,x,z)),-1.1,1.1),nod]
/** From 0 to 1 between two moments, and back to 0 if an end is given. */
export function beat(t:number,from:number,to:number,fade=.5){
  const f=clamp(Math.min((t-from)/fade,(to-t)/fade),0,1)
  return f*f*(3-2*f)
}
export const blend=(a:Spot,b:Spot,f:number):Spot=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f]

/** Walks and turns at a steady pace, whatever the frame rate. */
export class Mover {
  speed=0
  constructor(public x:number,public z:number,public yaw:number){}
  to(x:number,z:number,pace:number,dt:number,facing?:number){
    const dx=x-this.x,dz=z-this.z,d=Math.hypot(dx,dz)
    if(!dt)return d<.01
    const step=Math.min(d,pace*dt)
    if(d>1e-6){this.x+=dx/d*step;this.z+=dz/d*step}
    this.speed=step/dt
    if(facing!==undefined)this.face(facing,dt)
    else if(d>.05)this.face(Math.atan2(-dx,-dz),dt)
    return d-step<.01
  }
  face(yaw:number,dt:number,rate=4){
    this.yaw+=clamp(angle(this.yaw,yaw),-rate*dt,rate*dt)
  }
  stop(dt:number){if(dt)this.speed=approach(this.speed,0,6*dt)}
  get figure():Figure{
    const {x,z,yaw,speed}=this
    return {x,z,yaw,speed,pose:speed>.15?'walk':'stand'}
  }
}
