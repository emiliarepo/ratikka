import {clamp,mix} from '../core/route.js'
import {walkSpeed} from '../core/stride.js'
import type {Gait} from '../core/gait.js'

/** How the head moves against the middle of the body: up, to the right, and three small changes of the view. */
export interface BobOffset {y:number;side:number;pitch:number;roll:number;fov:number}
const still:BobOffset={y:0,side:0,pitch:0,roll:0,fov:0}

/** Head movement of the steps that `gait` takes. `bearing` is where the eyes look. */
export function headBob(gait:Gait,bearing:number,reduced:boolean,scale=1,breathing=true):BobOffset{
  if(reduced)return still
  const {cycle,effort:e,run,speed,push,side,facing,time}=gait,p=2*Math.PI*cycle
  // Push and pull in the frame of the eyes.
  const turn=facing+bearing,c=Math.cos(turn),s=Math.sin(turn),forward=push*c+side*s
  // The way the body goes against the eyes. It leans a little into a step aside.
  const aside=clamp(speed/walkSpeed,0,1)*-s*e
  return {
    y:scale*(gait.bounce+(breathing?Math.sin(time*1.45)*.0035*(1-e):0)),
    // Over the foot that stands.
    side:-scale*Math.sin(p)*e*mix(.013,.016,run),
    pitch:scale*(-Math.cos(2*p-.35)*e*mix(.0022,.0035,run)+clamp(forward*.0009,-.011,.011)),
    roll:scale*(Math.sin(p)*e*mix(.0035,.005,run)-aside*.012),
    fov:scale*run*3.2,
  }
}
