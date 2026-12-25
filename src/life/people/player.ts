import {clamp} from '../../core/route.js'
import type {Gait} from '../../core/gait.js'
import type {StreetPerson} from './index.js'

/** The player's own figure. It stands and steps as the gait says and looks where the player looks. */
export function playerPose(gait:Gait,{bearing,pitch}:{bearing:number;pitch:number}):
  Pick<StreetPerson,'x'|'y'|'z'|'yaw'|'pose'|'speed'|'look'|'bow'|'lean'|'rise'|'footing'>{
  const {x,z,floor,facing,speed,effort,run,cycle,push,side,feet}=gait
  const turn=Math.atan2(Math.sin(-bearing-facing),Math.cos(-bearing-facing))
  // Nobody turns the head right round. Seen from the front, the figure looks ahead. On the way it mostly watches the way.
  const share=clamp((2.5-Math.abs(turn))/.9,0,1)*(1-.6*effort)
  return {x,y:floor,z,yaw:facing,pose:'walk',speed,
    look:[clamp(turn,-1,1)*share,clamp(pitch,-.5,.4)*share],
    // Into the start and back at the stop, and into a turn.
    bow:clamp(push*.011,-.09,.13),lean:clamp(side*.006,-.05,.05),rise:gait.rise,
    // The rig counts from the moment the left foot lands, a quarter turn on.
    footing:{phase:2*Math.PI*cycle+Math.PI/2,effort,run,feet}}
}
