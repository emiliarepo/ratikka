// Bounded M300 contact for already admitted stopped Manual stock.
// Coordinates are the existing leading M300 car frame, not new world anchors.
import {stepWalker,type WalkInput,type Walker} from '../../core/stride.js'

import {m300CabLayout as cabStudyLayout} from './cab-layout.js'
export {m300CabLayout as cabStudyLayout,nativeWalkEyeHeight} from './cab-layout.js'

const g=cabStudyLayout
const margin=.005, footRadius=.103, freePad=.55, seatSafeX=g.seatX+g.radius+margin
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x))
const smooth=(x:number)=>{const t=clamp(x,0,1);return t*t*(3-2*t)}
const gap=(x:number,min:number,max:number)=>Math.max(min-x,0,x-max)
const hypot=Math.hypot
type Phase='driving'|'supported'|'standing'
export interface CabStudyView extends Walker {y:number;pitch:number}
export interface CabStudyOwners {stage:object;camera:object;clock:object;stock:object}
export interface CabStudySafety extends CabStudyOwners {
  time:number
  speed:number
  traction:number
  brakeSecured:boolean
  outerDoorsLocked:boolean
}
export interface CabStudyBody extends CabStudyView {
  phase:Phase
  torsoLow:number
  footZ:number
  headY:number
}
export interface CabStudyInput extends WalkInput {leaveSeat?:boolean;partition?:boolean}
export type CabStudyContact=(previous:Readonly<CabStudyBody>,next:Readonly<CabStudyBody>)=>boolean

function makeBody(p:CabStudyView,phase:Phase):CabStudyBody{
  if(phase==='standing')return {...p,y:g.standingY,phase,torsoLow:g.floor,footZ:p.z,headY:g.standingY+.15}
  const rise=smooth(Math.abs(p.x)/g.standX)
  const release=smooth((Math.abs(p.x)-Math.max(freePad,seatSafeX))/(g.standX-Math.max(freePad,seatSafeX)))
  const y=g.cabY+(g.standingY-g.cabY)*rise
  return {...p,y,phase,torsoLow:g.floor+(g.seatTop+.014-g.floor)*(1-release),
    footZ:p.z-.30*(1-release),headY:y+.15}
}

function rectDist(x:number,z:number,minX:number,maxX:number,minZ:number,maxZ:number){
  return hypot(gap(x,minX,maxX),gap(z,minZ,maxZ))
}
function clearBody(p:CabStudyBody,angle:number){
  if(Math.abs(p.x)>.90||p.z< -9.68||p.z> -6.75||p.headY>=g.roof-margin)return false
  const torso=(x0:number,x1:number,z0:number,z1:number,y0:number,y1:number)=>
    p.torsoLow<y1+margin&&p.headY>y0-margin&&rectDist(p.x,p.z,x0,x1,z0,z1)<g.radius+margin
  const legs=(x0:number,x1:number,z0:number,z1:number)=>
    // In supported stance the feet are planted ahead of the cushion.
    // The bent legs reach the hips at seat-top height, not through the seat.
    p.phase!=='standing'&&rectDist(p.x,p.footZ,x0,x1,z0,z1)<footRadius+margin
  if(torso(-g.seatX,g.seatX,g.seatZ0,g.seatZ1,1.475,g.seatTop)||
    legs(-g.seatX,g.seatX,g.seatZ0,g.seatZ1)||
    torso(-g.backX,g.backX,g.backZ0,g.backZ1,g.backY0,g.backY1)||
    legs(-g.backX,g.backX,g.backZ0,g.backZ1))return false
  const a=g.partitionZ-g.bulkDepth,b=g.partitionZ+g.bulkDepth
  if(torso(-1.525,g.left,a,b,g.floor,g.roof)||torso(g.right,1.525,a,b,g.floor,g.roof)||
    torso(g.left,g.right,a,b,g.header,g.roof))return false
  const x=p.x-g.left,z=p.z-g.partitionZ,c=Math.cos(angle),s=Math.sin(angle)
  const u=x*c+z*s,v=-x*s+z*c,w=g.right-g.left
  if(rectDist(u,v,0,w,-g.hingeDepth,g.hingeDepth)<g.radius+margin)return false
  const latch=w-g.handleInset
  return rectDist(u,v,latch-.025,latch+.025,-g.hingeDepth-g.handleThrow,g.hingeDepth+g.handleThrow)>=g.radius+margin
}

const owns=(a:CabStudyOwners,b:CabStudyOwners)=>
  a.stage===b.stage&&a.camera===b.camera&&a.clock===b.clock&&a.stock===b.stock

/**
 * This is a proposal for body/camera coordinates, not a mount or mode switch.
 * Authority must already belong to the same actual Stage, camera and stock;
 * this does not acquire it. The retained stock/scene contact must approve all
 * swept movements and is deliberately a required positive predicate.
 */
export function createM300CabEgressStudy(original:CabStudyView,expected:CabStudyOwners,contact:CabStudyContact){
  if(![original.x,original.y,original.z,original.bearing,original.pitch].every(Number.isFinite)||
    hypot(original.x-g.cabX,original.y-g.cabY,original.z-g.cabZ)>1e-6)return undefined
  const owners={stage:expected.stage,camera:expected.camera,clock:expected.clock,stock:expected.stock}
  if(Object.values(owners).some(value=>!value||typeof value!=='object'))return undefined
  let body=makeBody(original,'driving'),angle=0,target=0,lastTime=-Infinity
  const velocity={x:0,z:0}
  let seatVelocity=0
  const snapshot=()=>({body:{...body},doorAngle:angle,owners:{...owners}})
  function stop(){seatVelocity=velocity.x=velocity.z=0}
  function move(next:CabStudyBody){
    const distance=Math.max(hypot(next.x-body.x,next.z-body.z),Math.abs(next.y-body.y),Math.abs(next.footZ-body.footZ))
    const count=Math.max(1,Math.ceil(distance/.018))
    let last=body
    for(let i=1;i<=count;i++){
      const f=i/count
      const partial=i===count?next:makeBody({
        x:body.x+(next.x-body.x)*f,z:body.z+(next.z-body.z)*f,
        y:body.y,bearing:next.bearing,pitch:next.pitch,
      },body.phase)
      if(!clearBody(partial,angle)||contact(last,partial)!==true)return false
      last=partial
    }
    body=next
    return true
  }
  function step(input:CabStudyInput,dt:number,safety:CabStudySafety){
    if(!owns(owners,safety)||!safety.brakeSecured||!safety.outerDoorsLocked||
      safety.speed!==0||safety.traction!==0||!Number.isFinite(safety.time)||safety.time<=lastTime||
      !Number.isFinite(dt)||dt<=0||dt>.125||
      ![input.forward??0,input.right??0,input.turn??0].every(Number.isFinite)){
      stop()
      return snapshot()
    }
    lastTime=safety.time
    const turn=clamp(input.turn??0,-Math.PI*2,Math.PI*2)
    if(body.phase==='driving'){
      if(input.leaveSeat)move(makeBody(body,'supported'))
      return snapshot()
    }
    if(body.phase==='supported'){
      // Driver decides when/how to leave. Backward input cannot drag a leg
      // through the seat; only left/right can move the seated support.
      const right=clamp(input.right??0,-1,1)
      // As weight moves off the cushion, give the feet time to come
      // underneath rather than dragging them at the initial strafe speed.
      const pace=.88-.56*smooth((Math.abs(body.x)-.37)/.17)
      seatVelocity+=(right*pace-seatVelocity)*(-Math.expm1(-dt*22))
      seatVelocity=clamp(seatVelocity,-pace,pace)
      if(Math.abs(seatVelocity)<.003)seatVelocity=0
      const x=clamp(body.x+seatVelocity*dt,-g.standX,g.standX)
      const phase=Math.abs(x)>=g.standX?'standing':'supported'
      const moved=move(makeBody({...body,x,bearing:body.bearing+turn*dt},phase))
      if(!moved)seatVelocity=0
      else if(phase==='standing')stop()
      return snapshot()
    }
    if(input.partition&&hypot(body.x-g.right,body.z-g.partitionZ)<.72)
      target=target===0?g.fullOpen:0
    if(angle!==target){
      const next=angle+clamp(target-angle,-dt*2.1,dt*2.1)
      const steps=Math.max(1,Math.ceil(Math.abs(next-angle)/.033))
      for(let i=1,start=angle;i<=steps;i++){
        const a=start+(next-start)*i/steps
        if(!clearBody(body,a))break
        angle=a
      }
    }
    const p:Walker={x:body.x,z:body.z,bearing:body.bearing}
    stepWalker(p,velocity,{right:clamp(input.right??0,-1,1),forward:clamp(input.forward??0,-1,1),turn},dt,{
      move:(w,dx,dz)=>{
        if(!move(makeBody({...body,x:w.x+dx,z:w.z+dz,bearing:w.bearing},'standing')))return false
        w.x=body.x;w.z=body.z;return true
      },
    })
    body={...body,bearing:p.bearing}
    return snapshot()
  }
  if(!clearBody(body,angle)||contact(body,body)!==true)return undefined
  function aisle(){
    if(body.phase!=='standing'||body.z< -6.95||angle<g.fullOpen-.02)return
    return {body:{...body},velocity:{...velocity},clock:lastTime}
  }
  const look=(dx:number,dy:number)=>{
    if(body.phase!=='driving'&&[dx,dy].every(Number.isFinite))
      body={...body,bearing:body.bearing+dx,pitch:clamp(body.pitch-dy,-1.24,1.24)}
  }
  return {snapshot,step,aisle,look}
}
