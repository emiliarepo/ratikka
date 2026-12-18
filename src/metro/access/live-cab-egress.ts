import {Euler,Mesh,Quaternion,Raycaster,Vector3,type PerspectiveCamera,type Scene,type Object3D} from 'three'
import type {MetroSurfaceLease,Session} from '../../core/session.js'
import {createM300CabEgressStudy,cabStudyLayout,type CabStudyBody,type CabStudyInput} from '../m300/cab-egress-study.js'
import type {createM300} from '../m300/index.js'
import type {MetroJourney} from '../journey.js'

type Stock=ReturnType<typeof createM300>
function isMounted(model:Stock,scene:Scene){
  for(let o:Object3D|null=model.group;o;o=o.parent){
    if(!o.visible)return false
    if(o===scene)return true
  }
  return false
}

/** The exact normal controlled stock only, while its actor is borrowed by
 * the actual original Stage draw. Never accepts a fixture stock or camera. */
export function createLiveCabEgress(scene:Scene,camera:PerspectiveCamera,session:Session,j:MetroJourney,lease:MetroSurfaceLease,model:Stock){
  const f=j.train,lead=model.leadCab
  if(!lead||!f||!isMounted(model,scene)||!session.ownsMetroSurface(lease)||
    session.clock!==j.clock||session.rate!==1||!j.stoppedCabEgressReady())return
  const {car,partition}=lead
  model.group.updateWorldMatrix(true,true)
  car.traverse(object=>{if(object instanceof Mesh&&!object.geometry.boundingBox)object.geometry.computeBoundingBox()})
  const initial=car.worldToLocal(camera.position.clone())
  const rotation=new Euler().setFromQuaternion(camera.quaternion,'YXZ')
  // Keep the complete first quaternion; Euler values are only for explicit
  // later looking and input axes, not a first-frame lens recompose.
  const originalQ=camera.quaternion.clone()
  const axis=Math.atan2(-car.matrixWorld.elements[8],car.matrixWorld.elements[10])
  const owners={stage:scene,camera,clock:session,stock:model.group}
  const ray=new Raycaster(),delta=new Vector3(),a=new Vector3(),b=new Vector3()
  function segment(x:number,y:number,z:number,x2:number,y2:number,z2:number){
    car.localToWorld(a.set(x,y,z));car.localToWorld(b.set(x2,y2,z2))
    ray.far=delta.copy(b).sub(a).length()
    if(ray.far<.00001)return []
    ray.near=.000005;ray.set(a,delta.normalize())
    return ray.intersectObject(car,true)
  }
  // The shared fitted collider checks every incremental body segment.
  // Sweep retained mesh fixtures in horizontal/climbing local bands, and
  // require real floor support for each physically advancing footprint.
  let supportedFoot=false
  function contact(previous:Readonly<CabStudyBody>,next:Readonly<CabStudyBody>){
    const before=previous
    if(supportedFoot&&before.x===next.x&&before.z===next.z&&before.footZ===next.footZ&&
      before.torsoLow===next.torsoLow&&before.headY===next.headY)return true
    // No speculative contact cache: a blocked substep can roll back before
    // the stride integrator tries the horizontal axes individually.
    const shell=cabStudyLayout.radius
    for(const [dx,dz] of [[0,0],[-shell,0],[shell,0],[0,-shell],[0,shell]]){
      for(const [y0,y1] of [[before.torsoLow+.016,next.torsoLow+.016],[before.y-.45,next.y-.45],[before.headY-.02,next.headY-.02]]){
        if(segment(before.x+dx,y0,before.z+dz,next.x+dx,y1,next.z+dz).length)return false
      }
    }
    for(const [x,z] of [[0,0],[-.10,0],[.10,0],[0,-.10],[0,.10]]){
      if(!segment(next.x+x,1.26,next.footZ+z,next.x+x,.98,next.footZ+z)
        .some(h=>Math.abs(car.worldToLocal(h.point.clone()).y-cabStudyLayout.floor)<.014))return false
      if(next.phase!=='standing')for(const y of [1.23,1.52])
        if(segment(before.x+x,y,before.footZ+z,next.x+x,y,next.footZ+z).length)return false
    }
    supportedFoot=true
    return true
  }
  const fit=createM300CabEgressStudy({x:initial.x,y:initial.y,z:initial.z,bearing:-rotation.y-axis,pitch:rotation.x},owners,contact)
  if(!fit)return
  const lookQ=new Quaternion(),lookEuler=new Euler(0,0,0,'YXZ'),lookStart=fit.snapshot().body
  const parked=f,motion=fit
  const {run,offset,s}=parked
  let lastClock=j.clock,entered=false,lastPosition=camera.position.clone(),lastRotation=originalQ.clone()
  function frame(dt:number,input:CabStudyInput){
    if(j.train!==parked||parked.run!==run||parked.offset!==offset||parked.s!==s||!isMounted(model,scene)||
      !session.ownsMetroSurface(lease)||session.rate!==1||session.clock!==j.clock||!j.stoppedCabEgressReady()||
      j.handle.brake<.99)return false
    if(dt>0){
      if(j.clock<=lastClock||Math.abs(j.clock-lastClock-dt)>1e-6)return false
      let time=lastClock
      const steps=Math.ceil(dt/.1)
      for(let i=0;i<steps;i++){
        time=i+1===steps?j.clock:time+dt/steps
        const prior=motion.snapshot()
        const next=motion.step({...input,leaveSeat:!entered,partition:i===0&&input.partition},dt/steps,{
          ...owners,time,speed:parked.speed,traction:j.handle.power,brakeSecured:true,outerDoorsLocked:parked.doors===0})
        if(!partition.setAngle(next.doorAngle))return false
        if(prior.body.phase==='driving'&&next.body.phase==='driving')return false
        entered=true
      }
      lastClock=j.clock
      const {body}=motion.snapshot()
      lastPosition=car.localToWorld(new Vector3(body.x,body.y,body.z))
      lastRotation=body.bearing===lookStart.bearing&&body.pitch===lookStart.pitch?originalQ:
        lookQ.setFromEuler(lookEuler.set(body.pitch,-(axis+body.bearing),0)).clone()
    }
    camera.position.copy(lastPosition)
    camera.quaternion.copy(lastRotation)
    camera.updateMatrixWorld(true)
    return true
  }
  return {model,frame,look:motion.look,aisleReceipt:()=>({aisle:motion.aisle,snapshot:motion.snapshot}),get standing(){return motion.snapshot().body.phase==='standing'},
    get aisle(){return !!motion.aisle()},view:()=>motion.snapshot().body}
}
