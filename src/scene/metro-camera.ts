import * as T from 'three'
import {clamp,mix} from '../core/route.js'
import {HeadBob} from './bob.js'
import {nativeWalkEyeHeight} from '../vehicles/m300/cab-layout.js'
import type {M300Pose} from '../vehicles/m300/index.js'
import {saloonFor} from '../vehicles/m300/saloon.js'
import {saloonEye} from '../vehicles/saloon/camera.js'
import {cabPanels,M300_PANEL_WIDTH} from '../vehicles/m300/desk.js'
import type {MetroJourney} from '../travel/metro/journey.js'
import type {Car} from './metro-fleet.js'
import type {MetroSoundFrame} from '../audio/metro/index.js'

type View=MetroSoundFrame['view']

export function metroCamera(journey:MetroJourney,camera:T.PerspectiveCamera,settings:{fov:number;reduced?:boolean}){
  let selected:View='saloon',yaw=0,pitch=0,zoom=1
  const bob=new HeadBob()
  let wasWalking=false,lastWalkX=0,lastWalkZ=0,walkFov=0,floor=0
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
    const seated=journey.settling?.rider
    if(seated){yaw=seated.bearing;pitch=seated.pitch+.12}
    wasWalking=false;walkFov=0;bob.reset()
  }
  function cabin(p:M300Pose,startYaw:number,startPitch:number){
    camera.position.set(p.x,p.y,p.z)
    camera.rotation.set(startPitch+pitch,Math.atan2(-p.tx,-p.tz)+startYaw-yaw,0,'YXZ')
  }
  function compose(own:Car|undefined,dt:number,paused:boolean):View{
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
      // Steps and landings pass smoothly, as in the street.
      floor=cut?p.y:mix(floor,p.y,-Math.expm1(-15*step))
      eye.set(p.x+gait.side*Math.cos(p.bearing),floor+1.66+gait.y,p.z+gait.side*Math.sin(p.bearing))
      camera.rotation.set(p.pitch+gait.pitch,-p.bearing,gait.roll,'YXZ')
      return 'platform'
    }
    wasWalking=false;walkFov=0
    if(own&&journey.train){
      const rider=journey.rider
      if(rider&&(journey.crossing||journey.changingEnds||selected==='saloon')){
        const room=saloonFor(own.model.geometry.stock)
        saloonEye(camera,own.model,room,room.standing(rider),(journey.crossing?.eye??nativeWalkEyeHeight)-nativeWalkEyeHeight)
        return 'saloon'
      }
      if(selected==='cab'){
        const at=journey.settling
        if(at){
          const room=saloonFor(own.model.geometry.stock)
          // Only the place moves. The driver's view is already there.
          saloonEye(camera,own.model,room,{...room.standing(at.rider),yaw:-yaw,pitch:pitch-.12},at.movement.eye-nativeWalkEyeHeight)
        }else cabin(own.model.cab(),0,-.12)
      }else if(selected==='saloon')cabin(own.model.seat('left'),.47,-.09)
      else{
        const route=journey.route,f=journey.train
        const stop=route.stops.find(stop=>Math.abs(stop.s-f.s)<46)
        if(!stop){
          cabin(own.model.cab(),0,-.12)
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
  function frame(aspect:number,own:Car|undefined,dt:number,paused:boolean){
    const panel=cabPanels[own?.model.geometry.stock??'M300']
    const classic=panel!==cabPanels.M300
    const halfPanel=classic?.65:M300_PANEL_WIDTH*.53
    const distance=classic?panel.distance:1
    const view=compose(own,dt,paused)
    const fit=2*Math.atan(halfPanel/(distance*aspect))*180/Math.PI
    const minFov=view==='cab'?Math.max(fit,classic?65:0):0
    const maxFov=view==='cab'?(classic?130:114):105
    const wide=settings.fov+(aspect<.82?10:0)+walkFov
    const settled=mix(Math.max(minFov,wide),wide,journey.settling?.movement.left??0)
    const fov=clamp(settled/zoom,32,maxFov)
    // The street view before this one may have cut away half a metre in front of the eye.
    const near=journey.walking?.14:view==='cab'||view==='saloon'?.065:.4
    if(camera.aspect!==aspect||camera.fov!==fov||camera.near!==near){
      camera.aspect=aspect;camera.fov=fov;camera.near=near;camera.updateProjectionMatrix()
    }
    return view
  }
  return {frame,choose,reset,look,
    stepOff:()=>journey.alight(yaw,pitch-.12),
    reverse:()=>journey.reverse(yaw,pitch-.12),
    get view():View{return journey.walking?'platform':journey.changingEnds?'saloon':selected},
    zoom(delta:number){zoom=clamp(zoom*Math.exp(-delta*.001),.75,2)}
  }
}
