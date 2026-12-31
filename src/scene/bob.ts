import {clamp,mix} from '../core/route.js'
import {waves} from '../core/trackbed.js'
import {walkSpeed} from '../core/stride.js'
import type {Gait} from '../core/gait.js'

/** How the head moves against the middle of the body: up, to the right, ahead, and three small changes of the view. */
export interface BobOffset {y:number;side:number;ahead:number;pitch:number;roll:number;fov:number}
const still:BobOffset={y:0,side:0,ahead:0,pitch:0,roll:0,fov:0}

/** Head movement of the steps that `gait` takes. `bearing` is where the eyes look. */
export function headBob(gait:Gait,bearing:number,reduced:boolean,scale=1,breathing=true):BobOffset{
  if(reduced)return still
  const {cycle,effort:e,run,speed,facing,time,trunk,tired,breath,idle}=gait,p=2*Math.PI*cycle
  // The upper body in the frame of the eyes. It is late at a start and goes on at a stop.
  const c=Math.cos(bearing),s=Math.sin(bearing),ahead=trunk.x*s-trunk.z*c,late=trunk.x*c+trunk.z*s
  // The way the body goes against the eyes. It leans a little into a step aside.
  const aside=clamp(speed/walkSpeed,0,1)*-Math.sin(facing+bearing)*e
  const sigh=breathing?Math.sin(breath)*(1-.7*e):0,weight=breathing?waves(9,time*.3)*idle*idle*(1-e):0
  return {
    y:scale*(gait.bounce+sigh*mix(.0035,.01,tired)),
    // Over the foot that stands.
    side:scale*(late-Math.sin(p)*e*mix(.013,.016,run)*gait.uneven(4)+weight*.007),
    ahead:scale*ahead,
    pitch:scale*(-Math.cos(2*p-.35)*e*mix(.0045,.0065,run)*gait.uneven(3)-clamp(ahead*.32,-.022,.022)+sigh*tired*.004-gait.wary*.045),
    roll:scale*(Math.sin(p)*e*mix(.006,.0085,run)*gait.uneven(4)-aside*.012-clamp(late*.25,-.02,.02)-weight*.0016),
    fov:scale*run*3.2,
  }
}
