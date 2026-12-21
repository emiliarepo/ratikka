import {stepWalker,type Horizontal,type WalkInput} from '../../core/stride.js'
import type {Point} from '../stations/frame.js'

export interface WalkPose {x:number;y:number;z:number;bearing:number;pitch:number}
// Only a key that works right now earns a prompt. Signs in the station name
// places, so waiting, walking out and closed doors return no cue at all.
export interface StationCue {
  label:string
  handled?:boolean
  alternate?:{label:string;action:()=>boolean}
}
export interface StationContact {
  floor(from:Point,x:number,z:number):number|undefined
  obstructed(from:Point,to:Point):boolean
  carry?(at:Point):Horizontal|undefined
  // Moving support can carry a person vertically, never choose XZ or camera.
  advanceSupport?(at:Point,dt:number):number|undefined
  // Signed finite delta of an admitted, physically moving cabin; not a target pose.
  advanceCarrier?(at:Point,dt:number):Point|undefined
  interaction?(at:Point,apply?:boolean):StationCue|undefined
  canSave?(at:Point):boolean
  ownsFloor?(at:Point):boolean
}
const at=(p:WalkPose):Point=>[p.x,p.y,p.z]

// A floor and a clear body sweep must agree on the same candidate point.
// A station may additionally gate a lift or level, but never changes the
// candidate pose or selects a different position behind the player's back.
export function stationStep(contact:StationContact,p:WalkPose,x:number,z:number,
                            allowed:(from:Point,to:Point)=>boolean=()=>true){
  const from=at(p),y=contact.floor(from,x,z)
  if(y===undefined||!Number.isFinite(y))return
  const to:Point=[x,y,z]
  if(!allowed(from,to)||contact.obstructed(from,to))return
  return to
}

// Use the same input integration as the outdoor world. The contact adapter
// owns world-space support and obstructions, not camera, position or route.
export function displaceCarrier(contact:StationContact|undefined,p:WalkPose,dt:number){
  if(!Number.isFinite(dt)||dt<=0)return
  const step=contact?.advanceCarrier?.(at(p),dt)
  if(!step?.every(Number.isFinite)||Math.hypot(...step)>2.05*dt+1e-6)return
  p.x+=step[0];p.y+=step[1];p.z+=step[2]
}

export function advanceWalkSupport(contact:StationContact|undefined,p:WalkPose,dt:number){
  displaceCarrier(contact,p,dt)
  const y=contact?.advanceSupport?.(at(p),dt)
  if(y!==undefined)p.y=y
  return contact?.carry?.(at(p))
}

export class StationWalkSurface {
  constructor(readonly contact:StationContact,readonly velocity:Horizontal){}
  move(p:WalkPose,dx:number,dz:number){
    const to=stationStep(this.contact,p,p.x+dx,p.z+dz)
    if(!to)return false
    ;[p.x,p.y,p.z]=to
    return true
  }
  step(p:WalkPose,input:WalkInput,dt:number){
    const drift=advanceWalkSupport(this.contact,p,dt)
    if(drift)this.move(p,drift.x*dt,drift.z*dt)
    return stepWalker(p,this.velocity,input,dt,this)
  }
}
