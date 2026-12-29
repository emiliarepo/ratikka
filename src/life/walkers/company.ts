import {clamp} from '../../core/route.js'
import type {Upright} from '../../town/ground/solids.js'
import {BODY,sidestep} from './manners.js'

/** How somebody keeps up with whom they walk with. They change places as people do: a few short steps to the side
 * while they walk on, and never faster across the way than a calm sidestep. */

interface Planar {x:number;z:number}
/** Metres a second along the way and across it to the right. */
export interface Company {on:number;over:number}

/** How much faster or slower than the other they walk to get to their place, how fast they step aside, and how soon they are at speed. */
const CATCH=.5,WAIT=.45,ASIDE=.5,PUSH=1.6
/** Where `m` is after `dt`, on the way from `was` to `goal` beside somebody who walks along `d` at `speed`. */
export function keep(m:Company,was:Planar,goal:Planar,d:Planar,speed:number,dt:number):Planar{
  const x=goal.x-was.x,z=goal.z-was.z,ahead=x*d.x+z*d.z,right=z*d.x-x*d.z
  const wish=Math.max(0,speed+clamp(1.3*ahead,-WAIT,CATCH))
  m.on+=clamp(wish-m.on,-PUSH*dt,PUSH*dt)
  // Whoever hardly walks shuffles to the side.
  m.over=sidestep(m.over,right,Math.min(ASIDE,.15+.5*m.on),dt)
  return {x:was.x+(d.x*m.on-d.z*m.over)*dt,z:was.z+(d.z*m.on+d.x*m.over)*dt}
}
/** `goal` on the side of each post on which somebody at `was` is now, as long as it stands before them. */
export function past(goal:Planar,was:Planar,d:Planar,uprights:readonly Upright[]):Planar{
  const right=(goal.z-was.z)*d.x-(goal.x-was.x)*d.z
  let to=right
  for(const {ahead,across,along,wide} of uprights)if(ahead-along<3.4){
    const room=wide+BODY
    if(Math.abs(across)>.05?across<0:right>across)to=Math.max(to,across+room)
    else to=Math.min(to,across-room)
  }
  return {x:goal.x-d.z*(to-right),z:goal.z+d.x*(to-right)}
}
/** Whether two who go on as they do come closer than `room` within so many seconds. */
export function meets(a:Planar,u:Planar,b:Planar,v:Planar,room:number,seconds:number){
  const x=b.x-a.x,z=b.z-a.z,dx=v.x-u.x,dz=v.z-u.z,t=clamp(-(x*dx+z*dz)/(dx*dx+dz*dz||1),0,seconds)
  return (x+dx*t)**2+(z+dz*t)**2<room*room
}
