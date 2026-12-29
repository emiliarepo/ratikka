import {clamp} from '../../core/route.js'
import {Gait} from '../../core/gait.js'
import type {Look} from './body/look.js'
import {seed} from './kit.js'
import type {Footing,StreetPerson} from './index.js'

/** The player's own figure. It stands and steps as the gait says and looks where the player looks. */
export function playerPose(gait:Gait,{bearing,pitch}:{bearing:number;pitch:number}):
  Pick<StreetPerson,'x'|'y'|'z'|'yaw'|'pose'|'speed'|'look'|'footing'>{
  const {x,z,floor,facing,speed,effort}=gait
  const turn=Math.atan2(Math.sin(-bearing-facing),Math.cos(-bearing-facing))
  // Nobody turns the head right round. Seen from the front, the figure looks ahead. On the way it mostly watches the way.
  const share=clamp((2.5-Math.abs(turn))/.9,0,1)*(1-.6*effort)
  return {x,y:floor,z,yaw:facing,pose:'walk',speed,
    look:[clamp(turn,-1,1)*share,clamp(pitch,-.5,.4)*share],
    footing:stepping(gait,floor)}
}
/** What the body needs to know of a gait, for somebody whose place is drawn at this height. */
export function stepping(gait:Gait,y:number,out:Partial<Footing>={}):Footing{
  const {cycle,effort,run,feet,push,side,rise,floor}=gait
  // The rig counts from the moment the left foot lands, a quarter turn on.
  return Object.assign(out,{phase:2*Math.PI*cycle+Math.PI/2,effort,run,feet,push,side,hips:rise+floor-y})
}

/** Everybody has steps and a stance of their own. Tall people take longer steps, and old people shorter ones. */
export function gaitOf(id:number,{height,age}:Look,{aid}:StreetPerson){
  const a=seed(id+117),b=seed(id+533),own=.93+.14*((a>>>13)%16)/15
  return new Gait(height/.923,1.16*height**.75*own*(1-.16*clamp((age-60)/25,0,1))*(aid?.88:1),.003+.004*(b%6),(a%2?1:-1)*(.03+.008*(b%5)))
}
