import type {Group} from 'three'
import type {Point} from '../../render/mesh.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../parts/escalator/index.js'
import type {Escalator} from './coast-plan.js'
import {wellPose} from './stairwell.js'

/** Across an escalator, and across its opening in the paving. */
export const BELT=1.42,SLOT=1.9
export type Walker={x:number,y:number,z:number}
/** A moving stair that carries whoever stands on it. */
export function moving({id,up,open}:Pick<Escalator,'id'|'up'|'open'>,foot:Point,head:Point,root:Group){
  const {pose,length:run}=wellPose({points:[foot,head]}),rise=head[1]-foot[1]
  const bank=createEscalator({run,rise,width:BELT,quality:'light',lanes:1,singleDirection:up?1:-1}),speed=escalatorSpeed(run,rise)*(up?1:-1)
  bank.group.position.set(...foot)
  bank.group.rotation.y=Math.atan2(-pose.tz,pose.tx)
  root.add(bank.group)
  const frame=(x:number,z:number)=>({s:(x-foot[0])*pose.tx+(z-foot[2])*pose.tz,r:Math.abs((z-foot[2])*pose.tx-(x-foot[0])*pose.tz)})
  const on=({x,y,z}:Walker)=>{
    const {s,r}=frame(x,z)
    return s>=0&&s<=run&&r<=BELT/2&&Math.abs(foot[1]+escalatorHeight(s,run,rise)-y)<.62?s:undefined
  }
  return {bank,
    surface(x:number,z:number,y:number){
      const s=on({x,y,z})
      if(s!==undefined)return {x,z,y:foot[1]+escalatorHeight(s,run,rise),blocked:frame(x,z).r>BELT/2-.14,kind:'steps',id,object:pose}
      // Railings stand around the opening above.
      const q=frame(x,z)
      if(open&&Math.abs(y-head[1])<.6&&q.r<SLOT/2+.25&&q.s>run-open-.25&&q.s<run-.05)return {x,z,y:head[1],blocked:true,kind:'steps',id}
      return undefined
    },
    ride(w:Walker,dt:number){
      const s=on(w)
      if(s===undefined)return
      const to=s+speed*dt
      w.x+=pose.tx*speed*dt
      w.z+=pose.tz*speed*dt
      w.y=foot[1]+escalatorHeight(Math.max(0,Math.min(run,to)),run,rise)
    }}
}
