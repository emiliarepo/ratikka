import {initialLevel} from '../../render/levels.js'
import {bodyOf,sculptOf,sizesOf} from '../../vehicles/cars/coachwork.js'
import type {StreetVehicle} from '../people/index.js'
import {seed} from '../people/kit.js'
import {STEAMING,steaming} from '../../render/frost.js'
import type {Puffs} from './puffs.js'

/** Metres within which exhausts steam, and how many at once. */
const REACH=45,MOST=8
/** The sculpted body without an engine. */
const ELECTRIC=7

/** Below about 5 degrees of frost the warm damp air out of the pipe of a car freezes at once, thinly at first. It hangs behind one that waits, and is torn away behind one that drives. */
export function exhaustAll(puffs:Puffs,cars:readonly StreetVehicle[],eye:{x:number;z:number},before:number,now:number){
  const cold=steaming.value/STEAMING
  if(!initialLevel.deep||cold<=0)return
  let count=0
  for(const a of cars){
    if(count>=MOST)return
    if(a.type!=='car'||a.plough||(a.x-eye.x)**2+(a.z-eye.z)**2>REACH**2)continue
    const h=seed(a.id+311),shape=bodyOf(h>>>9)
    if(sculptOf(shape,h)===ELECTRIC)continue
    // An engine that has run for a while leaves hardly anything behind on the road, and little at the lights.
    if(h>>>4&3&&(a.speed>1||h>>>6&1))continue
    count++
    const pace=.34+(h&7)*.02
    if(Math.floor(now/pace+h%97/97)===Math.floor(before/pace+h%97/97))continue
    const {l,clear}=sizesOf(shape),bx=Math.sin(a.yaw),bz=Math.cos(a.yaw),x=-.45,drift=a.speed>1?0:.5
    puffs.add('breath',now,a.x+bx*l+bz*x,a.y+clear+.04,a.z+bz*l-bx*x,bx*drift,.22,bz*drift,a.speed>1?.7:1.9,.09,a.speed>1?.45:.8,(a.speed>1?.2:.34)*(.45+.55*cold))
  }
}
