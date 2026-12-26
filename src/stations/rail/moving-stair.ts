import type {Group} from 'three'
import {xyz,type LinePose,type Point} from '../../render/mesh.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../parts/escalator/index.js'
import type {Escalator} from './coast-plan.js'
import {across,along} from './station-frame.js'
import type {Walk} from './access.js'
import {wellPose} from './stairwell.js'

/** Across an escalator, and across its opening in the paving. */
export const BELT=1.42,SLOT=1.9
/** Between the middles of two escalators that stand side by side. */
const PITCH=1.6
export type Walker={x:number,y:number,z:number}
/** A moving stair that carries whoever stands on it. In a pair people ride on the right, up and down. */
export function moving({id,up,open}:Pick<Escalator,'id'|'open'>&{up:boolean|'pair'},foot:Point,head:Point,root:Group){
  const {pose,length:run}=wellPose({points:[foot,head]}),rise=head[1]-foot[1],pair=up==='pair'
  const bank=createEscalator({run,rise,width:pair?2*PITCH:BELT,quality:'light',lanes:pair?2:1,singleDirection:up?1:-1})
  const speed=escalatorSpeed(run,rise),lanes=pair?[{r:-PITCH/2,way:-1},{r:PITCH/2,way:1}]:[{r:0,way:up?1:-1}]
  bank.group.position.set(...foot)
  bank.group.rotation.y=Math.atan2(-pose.tz,pose.tx)
  root.add(bank.group)
  const frame=(x:number,z:number)=>({s:(x-foot[0])*pose.tx+(z-foot[2])*pose.tz,r:(z-foot[2])*pose.tx-(x-foot[0])*pose.tz})
  const on=({x,y,z}:Walker)=>{
    const {s,r}=frame(x,z),lane=lanes.find(l=>Math.abs(r-l.r)<=(pair?PITCH:BELT)/2)
    return lane&&s>=0&&s<=run&&Math.abs(foot[1]+escalatorHeight(s,run,rise)-y)<.62?{s,way:lane.way,side:Math.abs(r-lane.r)}:undefined
  }
  return {bank,
    surface(x:number,z:number,y:number){
      const step=on({x,y,z})
      if(step)return {x,z,y:foot[1]+escalatorHeight(step.s,run,rise),blocked:step.side>BELT/2-.14,kind:'steps',id,object:pose}
      // Railings stand around the opening above.
      const q=frame(x,z),r=Math.abs(q.r)
      if(open&&Math.abs(y-head[1])<.6&&r<SLOT/2+.25&&q.s>run-open-.25&&q.s<run-.05)return {x,z,y:head[1],blocked:true,kind:'steps',id}
      return undefined
    },
    ride(w:Walker,dt:number){
      const step=on(w)
      if(!step)return
      const by=speed*step.way*dt
      w.x+=pose.tx*by
      w.z+=pose.tz*by
      w.y=foot[1]+escalatorHeight(Math.max(0,Math.min(run,step.s+by)),run,rise)
    }}
}

/** Escalators on the Ring Rail Line. A single belt has stairs beside it.
 * A pair has a central divider and a handrail at each edge. */
export function ringEscalators(root:Group,walks:Walk[],reach:number){
  const banks:ReturnType<typeof createEscalator>[]=[],rides:((walker:Walker,dt:number)=>void)[]=[]
  function add(id:string,p:LinePose,r:number,start:number,run:number,rise:number,way:-1|1|'pair'){
    const pair=way==='pair',width=pair?2.48:BELT
    const bank=createEscalator({run,rise,width,quality:'light',lanes:pair?2:1,singleDirection:pair?1:way})
    bank.group.position.set(...xyz(p,r,0,start))
    bank.group.rotation.y=Math.atan2(-p.tz,p.tx)
    root.add(bank.group)
    banks.push(bank)
    const speed=escalatorSpeed(run,rise),height=(s:number)=>p.y+escalatorHeight(s,run,rise)
    function lane(x:number,z:number,y:number){
      const s=along(p,x,z)-start
      if(s<0||s>run)return
      const offset=across(p,x,z)-r,edge=Math.abs(offset)
      if(edge>width/2)return
      if(pair?Math.abs(height(s)-y)>.62:Math.abs(y-p.y-escalatorHeight(s,run,rise))>=.62)return
      const blocked=pair&&(edge<.16||edge>1.09)
      return {s,blocked,direction:pair?Math.sign(offset):way}
    }
    walks.push((x,z,y)=>{
      const hit=lane(x,z,y)
      return hit?{x,z,y:height(hit.s),blocked:hit.blocked,kind:'steps',id,object:p}:null
    })
    rides.push((w,dt)=>{
      const hit=lane(w.x,w.z,w.y)
      if(!hit||hit.blocked)return
      const ds=hit.direction*speed*dt
      w.x+=p.tx*ds
      w.z+=p.tz*ds
      w.y=height(hit.s+ds)
    })
  }
  return {add,
    advance(w:Walker,dt:number,clock:number){
      for(const bank of banks)if(Math.abs(w.z-bank.group.position.z)<reach)bank.update(clock)
      for(const ride of rides)ride(w,dt)
    },
    dispose(){for(const bank of banks)bank.dispose()}
  }
}
