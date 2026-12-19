import * as T from 'three'
import {clamp} from '../core/route.js'
import {HeadBob} from '../view/bob.js'
import {nativeWalkEyeHeight} from './m300/cab-layout.js'
import type {M300Pose} from './m300/index.js'
import {cabPanels,M300_PANEL_WIDTH} from './m300/desk.js'
import type {MetroJourney} from './journey.js'
import type {Car} from './fleet.js'
import type {MetroSoundFrame} from './sound/index.js'

type View=MetroSoundFrame['view']

export function metroCamera(journey:MetroJourney,camera:T.PerspectiveCamera,settings:{fov:number;reduced?:boolean},streetCamera=camera){
  let selected:View='saloon',yaw=0,pitch=0,zoom=1
  let nativeRiderLook:{door:NonNullable<MetroJourney['nativeRideDoor']>;yaw:number;pitch:number}|undefined
  const enteringEye=new T.Euler(0,0,0,'YXZ')
  const bob=new HeadBob()
  let wasWalking=false,lastWalkX=0,lastWalkZ=0,walkFov=0
  function look(dx:number,dy:number){
    const p=journey.person
    if(journey.rider&&(journey.crossing||journey.changingEnds||selected==='saloon')){
      const r=journey.rider
      r.bearing+=dx;r.pitch=clamp(r.pitch-dy,-1.34,1.34)
    }else if(journey.walking){
      p.bearing+=dx;p.pitch=clamp(p.pitch-dy,-1.34,1.34)
    }else{
      yaw+=dx;pitch=clamp(pitch-dy,-1.24,1.24)
    }
  }
  function choose(view:View){
    selected=view
    yaw=0;pitch=0;zoom=1
  }
  function reset(){
    choose(journey.mode==='drive'?'cab':'saloon')
    wasWalking=false;walkFov=0;bob.reset()
  }
  function cabin(p:M300Pose,startYaw:number,startPitch:number){
    camera.position.set(p.x,p.y,p.z)
    camera.rotation.set(startPitch+pitch,Math.atan2(-p.tx,-p.tz)+startYaw-yaw,0,'YXZ')
  }
  function cab(model:Car['model'],retreat:number){
    const p=model.cab()
    cabin({...p,x:p.x-retreat*p.tx,z:p.z-retreat*p.tz},0,-.12)
  }
  function compose(retreat:number,own:Car|undefined,dt:number,paused:boolean,manualPlatform=false):View{
    const eye=camera.position
    if(journey.walking){
      const p=journey.person
      const step=paused?0:dt
      let vx=0,vz=0
      const cut=!wasWalking||!(step>0&&step<=.4)||Math.hypot(p.x-lastWalkX,p.z-lastWalkZ)>10*step+.05
      if(!cut){
        vx=(p.x-lastWalkX)/step
        vz=(p.z-lastWalkZ)/step
      }
      wasWalking=true;lastWalkX=p.x;lastWalkZ=p.z
      const gait=bob.sample(step,vx,vz,p.bearing,!!settings.reduced,cut)
      walkFov=gait.fov
      eye.set(p.x+gait.side*Math.cos(p.bearing),p.y+(manualPlatform?nativeWalkEyeHeight:1.66)+gait.y,p.z+gait.side*Math.sin(p.bearing))
      camera.rotation.set(p.pitch+gait.pitch,-p.bearing,gait.roll,'YXZ')
      return 'platform'
    }
    wasWalking=false;walkFov=0
    if(own&&journey.train){
      const rider=journey.rider
      if(rider&&(journey.crossing||journey.changingEnds||selected==='saloon')){
        const p=own.model.aisleEye(rider.x,rider.z,journey.crossing?.eye??nativeWalkEyeHeight)
        camera.position.set(p.x,p.y,p.z)
        camera.rotation.set(rider.pitch,Math.atan2(-p.tx,-p.tz)-rider.bearing,0,'YXZ')
        return 'saloon'
      }
      if(selected==='cab')cab(own.model,retreat)
      else if(selected==='saloon'){
        const door=journey.nativeRideDoor,slot=door?own.model.geometry.doors.indexOf(door.door):-1
        if(door&&slot>=0){
          const p=own.model.passengerDoorEye(slot)
          if(nativeRiderLook?.door!==door){
            enteringEye.setFromQuaternion(streetCamera.quaternion,'YXZ')
            nativeRiderLook={door,yaw:enteringEye.y-Math.atan2(-p.tx,-p.tz),pitch:enteringEye.x}
          }
          cabin(p,nativeRiderLook.yaw,nativeRiderLook.pitch)
        }else cabin(own.model.seat('left'),.47,-.09)
      }
      else{
        const route=journey.route,f=journey.train
        const stop=route.stops.find(stop=>Math.abs(stop.s-f.s)<46)
        if(!stop){
          cab(own.model,retreat)
          return 'cab'
        }
        else{
          const p=route.pose(stop.s+43),side=stop.side==='left'?1:-1
          const offset=side===1?5.25:-4.68
          eye.set(p.x+offset*p.tz,p.y+2.81,p.z-offset*p.tx)
          camera.rotation.set(pitch-.07,Math.atan2(p.tx+side*.38*p.tz,p.tz-side*.38*p.tx)-yaw,0,'YXZ')
        }
      }
    }
    return selected
  }
  function frame(aspect:number,own:Car|undefined,dt:number,paused:boolean,
    options:{retreat?:boolean;manualPlatform?:boolean;retainLens?:boolean;sill?:boolean}={}){
    const panel=cabPanels[own?.model.geometry.stock??'M300']
    const classic=panel!==cabPanels.M300
    const halfPanel=classic?.65:M300_PANEL_WIDTH*.53
    const distance=classic?panel.distance:1
    const retreat=options.retreat?clamp(halfPanel/(aspect*Math.tan(38*Math.PI/180))-distance,0,.4):0
    const view=options.sill?(camera.copy(streetCamera,false),'saloon' as const):compose(retreat,own,dt,paused,options.manualPlatform)
    if(options.retainLens)return view
    const fit=2*Math.atan(halfPanel/((distance+retreat)*aspect))*180/Math.PI
    const minFov=view==='cab'?Math.max(fit,classic?65:0):0
    const maxFov=view==='cab'?(classic?130:114):105
    const fov=clamp(Math.max(minFov,settings.fov+(aspect<.82?10:0)+walkFov)/zoom,32,maxFov)
    if(camera.aspect!==aspect||camera.fov!==fov){
      camera.aspect=aspect;camera.fov=fov;camera.updateProjectionMatrix()
    }
    return view
  }
  return {frame,choose,reset,look,
    stepOff:()=>journey.alight(yaw,pitch-.12),
    reverse:()=>journey.reverse(yaw,pitch-.12),
    seated(rider:{bearing:number;pitch:number}){yaw=rider.bearing;pitch=rider.pitch+.12},
    leaveDoor(){nativeRiderLook=undefined},
    get view():View{return journey.walking?'platform':journey.changingEnds?'saloon':selected},
    zoom(delta:number){zoom=clamp(zoom*Math.exp(-delta*.001),.75,2)}
  }
}
