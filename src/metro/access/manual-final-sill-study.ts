// Source-only physical composition. Not a Manual registry entry or a fallback.
import {Euler,Raycaster,Vector3,type Group,type PerspectiveCamera,type Scene} from 'three'
import {stepWalker,type Walker,type WalkInput} from '../../core/stride.js'
import type {MetroSurfaceLease,Pedestrian,Session} from '../../core/session.js'
import {maxStep,radius} from '../../core/walls.js'
import type {MetroData} from '../data.js'
import type {MetroJourney,MetroStart} from '../journey.js'
import {M300_WIDTH,m300DoorFrame,m300Side} from '../m300/geometry.js'
import {nativeWalkEyeHeight,type createM300CabEgressStudy} from '../m300/cab-egress-study.js'
import type {Point} from '../stations/frame.js'
import {exactOrdinaryManualLaunch} from './ordinary-manual-stage.js'
import type {LocalCorridorSeal} from './signed-local-corridor.js'
import {publicManualRemediationPermit} from './public-manual-remediation-permit.js'

type Egress=Pick<NonNullable<ReturnType<typeof createM300CabEgressStudy>>,'aisle'|'snapshot'>
export type ManualSillLaunch=NonNullable<ReturnType<typeof exactOrdinaryManualLaunch>>
export interface ManualSillScope {
  seal:LocalCorridorSeal; data:MetroData
  scene:Scene;outer:Scene;camera:PerspectiveCamera;session:Session
  room:Group;stock:Group;car:Group
  floor(x:number,z:number):number|undefined
  bodyClear(from:Point,to:Point):boolean
  stockClear(from:Point,to:Point):boolean
  ownsFrame?():boolean
  promote?(lease:MetroSurfaceLease,walker:Pedestrian,velocity:{x:number;z:number}):boolean
}
const slot=11
const mounted=(p:Group,parent:Scene,wrong:Scene)=>{
  for(let a:Group|Scene|typeof p.parent=p;a;a=a.parent){
    if(!a.visible||a===wrong)return false
    if(a===parent)return true
  }
  return false
}
const d3=(p:Point)=>new Vector3(...p)
/** Retained stock contact in the actual two-bogie car axes. */
export function m300SillBodySweep(car:Group){
  const cast=new Raycaster(),delta=new Vector3()
  return (from:Point,to:Point)=>{
    const along=new Vector3(0,0,1).transformDirection(car.matrixWorld)
    for(const h of [.17,.55,1.10,1.64,1.77])for(const band of [-radius,0,radius]){
      const a=new Vector3(from[0],from[1]+h,from[2]).addScaledVector(along,band)
      const b=new Vector3(to[0],to[1]+h,to[2]).addScaledVector(along,band)
      cast.far=delta.copy(b).sub(a).length()
      if(cast.far<.00001)continue
      cast.near=.000005;cast.set(a,delta.normalize())
      if(cast.intersectObject(car,true).length)return false
    }
    return true
  }
}
export function prepareManualFinalSillStudy(s:ManualSillScope,j:MetroJourney,start:MetroStart){
  const launch=exactOrdinaryManualLaunch(s.data,j,start)
  return launch&&bindManualFinalSill(s,j,launch)
}
export function bindManualFinalSill(s:ManualSillScope,j:MetroJourney,launch:ManualSillLaunch){
  const cameraCurrent=()=>s.ownsFrame?s.ownsFrame():s.camera.parent===s.scene
  if(!publicManualRemediationPermit(s.seal)||s.scene===s.outer||!mounted(s.room,s.scene,s.outer)||
    !mounted(s.stock,s.scene,s.outer)||s.car.parent!==s.stock||!cameraCurrent())return
  const dir=launch.direction,route=j.route,stopIndex=route.stops.length-1,stop=route.stops[stopIndex]
  if(dir===0?(stop.code!=='H0035'||stop.side!=='right'):(stop.code!=='E0006'||stop.side!=='left'))return
  const side=stop.side,sign=m300Side(side),level=route.stations[stopIndex].platform[0][1]
  const world=(x:number,y:number,z:number)=>s.car.localToWorld(new Vector3(x,y,z))
  function valid(){
    const f=j.train
    return f&&j.route===route&&j.mode==='drive'&&j.direction===dir&&j.station===route.stations[stopIndex]&&f.run===launch!.run&&f.offset===launch!.offset&&!f.path&&!f.fitTail&&
      f.stop===stopIndex&&f.next===stopIndex&&f.speed===0&&j.handle.power===0&&j.handle.brake>=.99&&
      Math.abs(f.s-stop.s)<1e-6&&s.session.clock===j.clock&&s.session.rate===1&&
      cameraCurrent()&&mounted(s.stock,s.scene,s.outer)&&mounted(s.room,s.scene,s.outer)&&s.car.parent===s.stock?f:undefined
  }
  /** This experiment covers only the nominal actual lead slot in each
   * direction, not the wider berth window or other genuine door slots. */
  let claimed=false
  function startFromAisle(egress:Egress,lease:MetroSurfaceLease){
    const f=valid(),arrival=egress.aisle(),owners=egress.snapshot().owners
    if(claimed||!f||!s.session.ownsMetroSurface(lease)||s.session.walker||!arrival||f.doors!==0||
      arrival.clock!==j.clock||owners.stage!==s.scene||owners.camera!==s.camera||
      owners.stock!==s.stock||owners.clock!==s.session)return
    const {body,velocity}=arrival
    const original=world(body.x,body.y,body.z)
    if(s.camera.position.distanceTo(original)>.00001)return
    claimed=true
    const local:Walker={x:body.x,z:body.z,bearing:body.bearing},v={...velocity}
    const yaw=Math.atan2(s.car.matrixWorld.elements[8]*-1,s.car.matrixWorld.elements[10])
    const pose=():Pedestrian=>{
      const feet=world(local.x,1.10,local.z)
      const y=Math.abs(local.x)>M300_WIDTH*.5?s.floor(feet.x,feet.z)??feet.y:feet.y
      return {x:feet.x,y,z:feet.z,bearing:yaw+local.bearing,pitch:body.pitch}
    }
    const walker=pose()
    let promoted=false,clock=j.clock,attemptedExit=false,lookX=0,lookY=0
    let cameraQ=s.camera.quaternion.clone()
    const angles=new Euler(0,0,0,'YXZ')
    const speedWorld=()=>{
      const p=world(0,0,0),q=world(v.x,0,v.z).sub(p)
      return {x:q.x,z:q.z}
    }
    const native=(candidate:Pedestrian)=>j.nativePlatformFoot(dir,stopIndex,[candidate.x,candidate.y,candidate.z])
    function step(dt:number,input:WalkInput,chosen:typeof side){
      const f=valid()
      if(promoted||!f||!s.session.ownsMetroSurface(lease)||chosen!==side||!Number.isFinite(dt)||dt<=0||dt>.4||
        !(j.clock>clock)||Math.abs(j.clock-clock-dt)>1e-6||![input.forward??0,input.right??0,input.turn??0].every(Number.isFinite))return false
      if(!s.camera.quaternion.equals(cameraQ)||s.camera.position.distanceTo(
        new Vector3(walker.x,walker.y+nativeWalkEyeHeight,walker.z))>.003)return false
      clock=j.clock
      const door=m300DoorFrame(route,f.s,slot,side,f.doors)
      if(!door)return false
      const priorBearing=local.bearing,priorPitch=walker.pitch
      local.bearing+=lookX
      const newPitch=Math.max(-1.24,Math.min(1.24,priorPitch-lookY))
      lookX=lookY=0
      const controls={forward:Math.max(-1,Math.min(1,input.forward??0)),right:Math.max(-1,Math.min(1,input.right??0)),
        turn:Math.max(-Math.PI*2,Math.min(Math.PI*2,input.turn??0))}

      const steps=Math.ceil(dt/.10)
      for(let i=0;i<steps;i++)stepWalker(local,v,controls,dt/steps,{move:(p,dx,dz)=>{
        const u=p.x+dx,w=p.z+dz,near=sign*u>M300_WIDTH*.5-radius
        if(Math.abs(u)>2.50||w< -7.03||w> -5.80||sign*u<-.98)return false
        const before=world(p.x,1.10,p.z),feet=world(u,1.10,w)
        const across=feet.clone().sub(door.sill).dot(door.out)
        const along=feet.clone().sub(door.sill).dot(door.forward)
        if(near){
          attemptedExit=true
          if(f.doors<.94||Math.abs(along)+radius>door.clearHalf||Math.abs(door.sill.y-level)>.18)return false
          // Verify the real floor just beyond the rail gap in all three
          // body bands. The gap never becomes an invisible walking slab.
          for(const band of [-radius,0,radius]){
            const point=door.sill.clone().addScaledVector(door.forward,along+band).addScaledVector(door.out,maxStep)
            const contact=s.floor(point.x,point.z)
            if(contact===undefined||Math.abs(contact-level)>.025)return false
          }
          const p0:Point=[before.x,walker.y,before.z],p1:Point=[feet.x,level,feet.z]
          if(!s.bodyClear(p0,p1))return false
          const support=s.floor(feet.x,feet.z)
          if(across>maxStep&&(support===undefined||Math.abs(support-level)>.025))return false
        }
        if(!s.stockClear(before.toArray(),feet.toArray()))return false
        p.x=u;p.z=w
        return true
      }})
      Object.assign(walker,pose(),{pitch:newPitch})
      s.camera.position.set(walker.x,walker.y+nativeWalkEyeHeight,walker.z)
      if(local.bearing!==priorBearing||newPitch!==priorPitch){
        s.camera.quaternion.setFromEuler(angles.set(walker.pitch,-walker.bearing,0))
        cameraQ=s.camera.quaternion.clone()
      }
      const fromSill=d3([walker.x,walker.y,walker.z]).sub(door.sill)
      const floor=s.floor(walker.x,walker.z)
      if(fromSill.dot(door.out)>=radius&&attemptedExit&&f.doors>=.94&&floor!==undefined&&
        Math.abs(floor-walker.y)<=.025&&native(walker)){
        const speed=speedWorld()
        if(s.promote){
          if(!s.promote(lease,walker,speed))return false
        }else{
          if(!s.session.completeMetroSurfaceWalk(lease,j.clock,walker,speed))return false
          j.person=walker
        }
        promoted=true
      }
      return true
    }
    const look=(dx:number,dy:number)=>{if(Number.isFinite(dx)&&Number.isFinite(dy)){lookX+=dx;lookY+=dy}}
    return {step,look,get walker(){return walker},get promoted(){return promoted},get velocity(){return speedWorld()}}
  }
  return {startFromAisle,side,slot}
}
