import {clamp} from '../../core/route.js'
import {footRise} from '../walkers/pose.js'
import {Gait} from '../../core/gait.js'
import type {Look} from './body/look.js'
import {seed} from './kit.js'
import type {Footing,StreetPerson} from './index.js'

/** The player's own figure. It stands and steps as the gait says and looks where the player looks. */
export function playerPose(gait:Gait,{bearing,pitch}:{bearing:number;pitch:number}):
  Pick<StreetPerson,'x'|'y'|'z'|'yaw'|'pose'|'speed'|'look'|'footing'>{
  const {x,z,floor,facing,speed,effort,wary}=gait
  const turn=Math.atan2(Math.sin(-bearing-facing),Math.cos(-bearing-facing))
  // Nobody turns the head right round. Seen from the front, the figure looks ahead. On the way it mostly watches the way.
  const share=clamp((2.5-Math.abs(turn))/.9,0,1)*(1-.6*effort)
  return {x,y:floor,z,yaw:facing,pose:'walk',speed,
    look:[clamp(turn,-1,1)*share,clamp(pitch,-.5,.4)*share-.3*wary],
    footing:stepping(gait,floor)}
}
/** What the body needs to know of a gait, for somebody whose place is drawn at this height. */
export function stepping(gait:Gait,y:number,out:Partial<Footing>={}):Footing{
  const {cycle,effort,run,feet,push,side,rise,floor,facing,trunk,tired,breath}=gait
  // The trunk goes on when the feet have stopped, and heaves after a run.
  const c=Math.cos(facing),s=Math.sin(facing),ahead=-trunk.x*s-trunk.z*c,aside=trunk.x*c-trunk.z*s
  // The rig counts from the moment the left foot lands, a quarter turn on.
  return Object.assign(out,{phase:2*Math.PI*cycle+Math.PI/2,effort,run,feet,hips:rise+floor-y,
    // Into the start and back at the stop, and into a turn.
    bow:clamp(push*.011,-.09,.13)+clamp(ahead*1.6,-.1,.12)+tired*(.05+.035*Math.sin(breath))*(1-.6*effort),lean:clamp(side*.006+aside*.5,-.05,.05)})
}

/** Everybody has steps and a stance of their own. Tall people take longer steps, and old people shorter ones. */
export function gaitOf(id:number,{height,age,legs,manner:{step,track,lift,bounce,limp}}:Look,{aid}:StreetPerson){
  const a=seed(id+117),b=seed(id+533),own=.93+.14*((a>>>13)%16)/15
  // A short build, a shuffle and snow can all shorten the same step.
  // At a fixed walking speed let the shortest strides stretch a little
  // instead of making the feet race to keep up.
  const stride=height**.75*own*step*(1-.1*clamp((age-60)/25,0,1))
  const long=legs&&(age<18||age>60)&&stride<.8?.8-(.8-stride)*.35:stride
  return new Gait({size:height*(legs??1)/.923,long:long*(aid?.88:1),wide:.003+.004*(b%6),split:(a%2?1:-1)*(.03+.008*(b%5)),
    track,lift,spring:bounce,limp})
}

/** The doorway is described in the passenger's frame. The gait samples
 * the world under each heel and toe, including the next landing. */
export function doorFloor(person:StreetPerson){
  if(!person.sill)return
  const {x,y,z,yaw,sill}=person
  const c=Math.cos(yaw),s=Math.sin(yaw)
  return (u:number,v:number)=>y+footRise(sill,1,c*(u-x)-s*(v-z),s*(u-x)+c*(v-z))
}
