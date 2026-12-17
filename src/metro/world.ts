import {eastAccess} from './east-access/contract.js'
import {eastStation} from './east-access/geometry.js'
import * as T from 'three'
import {clamp} from '../core/route.js'
import {HeadBob} from '../view/bob.js'
import {createBores} from './bore/index.js'
import {createCrowd} from './crowd/index.js'
import {createDisplays} from './displays/index.js'
import {createStations} from './stations/index.js'
import {createM300,type M300Pose} from './m300/index.js'
import {M300_PANEL_WIDTH} from './m300/desk.js'
import {createExchange} from './exchange/index.js'
import {createCarriage} from './passengers/index.js'
import {createMetroSound,type MetroSoundFrame} from './sound/index.js'
import {MetroJourney,type DirectionId} from './journey.js'
import type {MetroService,MetroFrame} from './service.js'
import type {MetroData} from './data.js'
import type {Stage} from '../view/stage.js'

type View=MetroSoundFrame['view']
interface Car {
  model:ReturnType<typeof createM300>
  direction:DirectionId
  frame:MetroFrame
  near:boolean
  riders?:ReturnType<typeof createCarriage>
}

export interface MetroSettings {
  fov:number
  quality:number
  muted:boolean
  effects:number
  volume:number
  voices:boolean
  calls:boolean
  speech:number
  captions:boolean
  reduced?:boolean
}

function audioMix(context:AudioContext,caption:(line:string|null)=>void){
  const limiter=context.createDynamicsCompressor()
  const bus=context.createGain(),speech=context.createGain()
  bus.connect(limiter);speech.connect(limiter)
  limiter.connect(context.destination)
  const sound=createMetroSound(context,bus,speech,caption)
  let a=-1,b=-1
  return {context,bus,sound,
    level(settings:MetroSettings){
      const gain=settings.muted?0:settings.volume,world=gain*settings.effects,voice=gain*settings.speech
      if(a!==world)bus.gain.setTargetAtTime(a=world,context.currentTime,.015)
      if(b!==voice)speech.gain.setTargetAtTime(b=voice,context.currentTime,.015)
    },
    dispose(){
      sound.dispose()
      bus.disconnect();speech.disconnect();limiter.disconnect()
    }
  }
}

export function underground(data:MetroData,service:MetroService,settings:MetroSettings,context:AudioContext|undefined,
                            caption:(line:string|null)=>void,seed:number,stage:Stage){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,1,.045,8000)
  const dark=new T.Color(0x030407)
  scene.background=dark
  const fill=new T.HemisphereLight(0xfffaff,0x9398a1,1.75)
  const key=new T.DirectionalLight(0xfff3dd,2.08)
  key.position.set(6,7,-4)
  const quality=settings.quality>0?'high':'light'
  const atlas=eastAccess(data)
  const stations=createStations(atlas?data.stations.filter(s=>!eastStation(s.id)):data.stations,
    quality,!!data.helmakuja)
  const east=atlas?.scene(quality)
  if(east){
    scene.add(east.group)
    stations.obstacles.push(...east.obstacles)
  }
  if(stage.city.kalasatama)stations.obstacles.push(...stage.city.kalasatama.obstacles)
  if(stage.city.kulosaari)stations.obstacles.push(...stage.city.kulosaari.obstacles)
  const tunnels=createBores(data.directions,data.stations,quality)
  const crowd=createCrowd(data.stations,stations.obstacles,quality,seed)
  const journey=new MetroJourney(service,stations.obstacles,atlas&&{
    pack:atlas.pack,supports:(id,deck)=>atlas.routes.some(r=>r.id===id&&r.deck===deck),
    platform:(id,dir,foot,to)=>!!east?.platform(id,dir,foot,to),
  })
  const exchange=createExchange(service,quality,seed)
  const mix=context?audioMix(context,caption):undefined
  const displays=createDisplays(journey.service,quality)
  scene.add(fill,key,stations.group,tunnels.group,crowd.group,displays.group,exchange.group)
  let walking:MetroJourney['access']|MetroJourney['eastWalk']
  const cars=new Map<string,Car>()
  let selected:View='saloon',yaw=0,pitch=0,zoom=1
  let previousSpeed=0
  const bob=new HeadBob()
  let wasWalking=false,lastWalkX=0,lastWalkZ=0,walkFov=0
  const screenSize=new T.Vector2()
  const landingPlane=new T.Plane()
  const landingClip=[landingPlane]
  function look(dx:number,dy:number){
    const p=journey.person
    if(journey.walking){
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
    previousSpeed=journey.train?.speed??0
    wasWalking=false;walkFov=0;bob.reset()
    mix?.sound.reset()
  }
  function cabin(p:M300Pose,startYaw:number,startPitch:number){
    camera.position.set(p.x,p.y,p.z)
    camera.rotation.set(startPitch+pitch,Math.atan2(-p.tx,-p.tz)+startYaw-yaw,0,'YXZ')
  }
  function cab(model:Car['model'],retreat:number){
    const p=model.cab()
    cabin({...p,x:p.x-retreat*p.tx,z:p.z-retreat*p.tz},0,-.12)
  }
  function compose(retreat:number,own:Car|undefined,dt:number,paused:boolean):View{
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
      eye.set(p.x+gait.side*Math.cos(p.bearing),p.y+1.66+gait.y,p.z+gait.side*Math.sin(p.bearing))
      camera.rotation.set(p.pitch+gait.pitch,-p.bearing,gait.roll,'YXZ')
      return 'platform'
    }
    wasWalking=false;walkFov=0
    if(own&&journey.train){
      if(selected==='cab')cab(own.model,retreat)
      else if(selected==='saloon')cabin(own.model.seat('left'),.47,-.09)
      else{
        const route=journey.route,f=journey.train
        // At a platform, look along the train from a point on the island.
        // Fall back to the cab in narrow tunnel bores.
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
  // Private through-track tails keep their real destination and onboard
  // passengers. Tapiola sidings remain non-revenue movements. Neither
  // path type exposes a player boarding or teleport target.
  function deadhead(frame:MetroFrame){
    return !!frame.path&&!('fitTail' in frame&&frame.fitTail===true)
  }
  function updateCars(){
    const visible=new Set<string>()
    const {service,train}=journey
    const viewpoint=train?journey.route.pose(train.s):journey.person
    let nearest:Car|undefined,own:Car|undefined,distance=Infinity
    for(const direction of [0,1] as const){
      const route=service.routes[direction]
      for(const row of journey.frames(direction)){
        const track=row.path??route
        const p=track.pose(row.s)
        const span=Math.hypot(viewpoint.x-p.x,viewpoint.z-p.z)
        const player=!row.path&&!!train&&journey.direction===direction&&row.run===train.run
        if(!player&&span>310)continue
        const {trip}=row.run
        const nonRevenue=deadhead(row)
        const id=service.tapiola?.id(row.run)??row.run.id
        const prior=cars.get(id)
        const near=player||span<(prior?.near?96:86)
        if(prior&&prior.near!==near){
          prior.riders?.dispose()
          prior.model.dispose()
          cars.delete(id)
        }
        let car=cars.get(id)
        if(!car){
          const model=createM300({detail:near?'near':'far',line:trip.line,fi:nonRevenue?'Ei liikenteessä':trip.fi,sv:nonRevenue?'Ej i trafik':trip.sv})
          scene.add(model.group)
          const riders=near&&!nonRevenue?createCarriage(quality,seed+row.run.calls[0].depart+direction):undefined
          if(riders)scene.add(riders.group)
          car={model,direction,frame:row,near,riders}
          cars.set(id,car)
        }
        visible.add(id)
        if(car.frame.run!==row.run||deadhead(car.frame)!==nonRevenue){
          if(car.riders&&nonRevenue){car.riders.dispose();car.riders=undefined}
          if(!car.riders&&near&&!nonRevenue){
            car.riders=createCarriage(quality,seed+row.run.calls[0].depart+direction)
            scene.add(car.riders.group)
          }
          car.model.setDestination(trip.line,nonRevenue?'Ei liikenteessä':trip.fi,nonRevenue?'Ej i trafik':trip.sv)
          car.direction=direction
        }
        car.frame=row
        car.model.update(track,row.s,row.doors,route.stops[row.stop??row.next]?.side??'left')
        if(player)own=car
        if(span<distance){nearest=car;distance=span}
      }
    }
    for(const [id,car] of cars)if(!visible.has(id)){
      car.riders?.dispose()
      car.model.dispose()
      cars.delete(id)
    }
    return {own,nearest}
  }
  function withEastRail<A>(indoor:boolean,draw:()=>A){
    const borrowed:{mesh:T.Group;street:T.Object3D}[]=[]
    if(indoor)for(const obj of [stage.city.eastTrack,stage.city.eastLining]){
      const mesh=obj?.group,street=mesh?.parent
      if(mesh&&street){borrowed.push({mesh,street});scene.add(mesh)}
    }
    try{return draw()}
    finally{for(const {mesh,street} of borrowed)street.add(mesh)}
  }
  function render(display:T.WebGLRenderer,dt:number,paused:boolean){
    const j=journey
    const access=j.access
    const connector=access??j.eastWalk
    if(connector!==walking){
      walking=connector
      if(connector)silence()
    }
    const platform=!access||access.s>=access.route.length-9
    const {own,nearest}=platform?updateCars():{own:undefined,nearest:undefined}
    const aspect=display.getSize(screenSize).x/screenSize.y
    // The four-bay desk sits about one metre ahead of the eye. Fit its
    // real width plus a small margin for grades, first retreating above
    // the seat, then widening the lens only on narrower viewports.
    const halfPanel=M300_PANEL_WIDTH*.53
    const retreat=clamp(halfPanel/(aspect*Math.tan(38*Math.PI/180))-1,0,.4)
    const view=compose(retreat,own,dt,paused)
    const eye=camera.position
    const near=[...cars.values()].filter(car=>car.near)
    for(const car of near)car.riders?.update(car.model,j.clock,car.frame.doors,car===own&&view==='saloon')
    exchange.update(j.clock,eye,near)
    const minFov=view==='cab'?2*Math.atan(halfPanel/((1+retreat)*aspect))*180/Math.PI:0
    const fov=clamp(Math.max(minFov,settings.fov+(aspect<.82?10:0)+walkFov)/zoom,32,view==='cab'?114:105)
    if(camera.aspect!==aspect||camera.fov!==fov){
      camera.aspect=aspect;camera.fov=fov;camera.updateProjectionMatrix()
    }
    if(access&&!platform&&!access.route.lift){
      const street=access.s<8
      if(street){
        // Return views begin beyond the façade at the end of the hall.
        const near=camera.near
        camera.near=Math.max(near,access.s+.08)
        camera.updateProjectionMatrix()
        try{stage.surface(camera,j.clock,paused?0:dt,true)}
        finally{camera.near=near;camera.updateProjectionMatrix()}
      }
      return
    }
    let light=1
    if(own){
      const f=own.frame,index=f.stop??f.next
      const eyeS=f.s+(view==='cab'?42:26)
      const stop=j.route.stops[index]
      const acceleration=dt?(f.speed-previousSpeed)/dt:0
      const auto={power:clamp(acceleration/1.2,0,1),brake:clamp(-acceleration/1.2,0,1)}
      if(stop)own.model.desk({speed:f.speed,limit:j.route.limit(f.s),distance:Math.max(0,stop.s-f.s),
        clock:j.clock,stop:j.route.stations[index].fi,doors:f.doors,...(j.mode==='drive'?j.handle:auto),
        ready:!f.doors&&(f.stop===undefined||index<j.route.stops.length-1&&j.seconds(f,index)<=0)})
      const delta=Math.min(...j.route.stops.map(stop=>Math.abs(stop.s-eyeS)))
      light=clamp((80-delta)/31,0,1)
    }
    // Warm the same city tiles used by trams while the train is still
    // in the bore. Use the actual eye when it passes the portal.
    const {surface,underpass,corridorSections}=data.directions[j.direction]
    let daylight=-Infinity
    let cover=0
    let eastCoveredRail=false
    if(surface){
      const portal=surface[j.direction]
      const sign=j.direction===0?1:-1
      const along=sign*((j.train?.s??j.route.stops[j.index()].s)-portal)
      if(Math.abs(along)<120){
        const p=j.route.pose(portal)
        daylight=sign*((eye.x-p.x)*p.tx+(eye.z-p.z)*p.tz)
      }else daylight=along
      if(underpass&&j.train){
        const middle=(underpass[0]+underpass[1])/2
        if(Math.abs(j.train.s-middle)<120){
          const p=j.route.pose(middle)
          const eyeS=middle+(eye.x-p.x)*p.tx+(eye.z-p.z)*p.tz
          cover=clamp((Math.min(eyeS-underpass[0],underpass[1]-eyeS)+5)/12,0,1)
        }
      }
    }
    if(corridorSections){
      const s=j.train?.s??j.route.stops[j.index()].s
      const pose=j.route.pose(s),along=s+clamp((eye.x-pose.x)*pose.tx+(eye.z-pose.z)*pose.tz,-90,90)
      const span=corridorSections.find(p=>p.fromS<=along&&along<=p.toS)
      if(span){
        // Covered profiles keep the stage's geometry and depth, but not a
        // manufactured skyline under the surveyed/declared roof. Open
        // tracks and bridge approaches use the existing surface lighting.
        if(span.kind==='covered'){daylight=-165;cover=1;eastCoveredRail=true}
        else {daylight=170;cover=0}
      }
      const gate=j.eastWalk?.route.street
      if(gate&&Math.abs(j.person.y-gate[1])<.24&&Math.hypot(j.person.x-gate[0],j.person.z-gate[2])<4.2){
        daylight=100;cover=0
      }
    }
    if(access?.route.lift&&access.s<1.6)daylight=0
    const outside=daylight>=-150&&(!access?.route.lift||access.s<1.6)
    const aperture=eastCoveredRail&&!outside&&!connector?stage.city.eastTrack?.westSightline(camera):undefined
    const drawExterior=outside||!!aperture
    display.info.reset()
    if(daylight>=-350){
      const front=access?.route.lift?stage.city.tapiola:undefined
      front?.showFront(false)
      let night:number
      const exterior=stage.city.east?.group
      const old=exterior?.visible
      if(exterior)exterior.visible=false
      const clip=display.clippingPlanes
      if(aperture)display.clippingPlanes=aperture
      try{night=withEastRail(!!aperture,()=>stage.surface(camera,j.clock,paused?0:dt,drawExterior))}
      finally{
        display.clippingPlanes=clip
        front?.showFront(true)
        if(exterior)exterior.visible=!!old
      }
      const sun=clamp((daylight+26)/32,0,1)
      light=light*(1-sun)+sun*((1-night*.72)*(1-cover)+.16*cover)
    }
    for(const car of near)car.model.saloonLight(
      car===own&&quality==='high'&&view==='saloon'?1-light:0)
    fill.intensity=.68+light*1.07
    key.intensity=.42+light*1.66
    tunnels.update(eye);stations.update(eye)
    east?.visible(eye)
    east?.animate(j.clock)
    stations.tapiola?.update(j.clock)
    stations.tapiola?.moveLift?.(access?.liftPose())
    displays.update(eye,j.clock,j.changes)
    const stops=[...cars.values()].flatMap(({frame,direction})=>{
      if(frame.path)return []
      const r=j.service.routes[direction]
      const i=frame.stop??frame.next,call=frame.run.calls[i]
      if(!call)return []
      return [{station:r.stations[i].id,direction,doors:frame.doors,seconds:j.seconds(frame,i)}]
    })
    const audible=!connector&&!paused&&!settings.muted&&!!settings.volume
    crowd.update({clock:j.clock,eye,inside:!!own&&view!=='exterior',stops,
      audio:audible&&settings.effects&&settings.voices?mix:undefined})
    if(mix){
      mix.level(settings)
      const car=own??nearest
      if(car&&!paused){
        const {direction,frame:f}=car
        const r=j.service.routes[direction]
        const path=f.path??r
        const a=path.pose(f.s-5),b=path.pose(f.s+5),p=path.pose(f.s)
        const dx=p.x-eye.x,dz=p.z-eye.z
        const u=clamp(dx*p.tx+dz*p.tz,-44,44)
        const dist=Math.hypot(dx-u*p.tx,dz-u*p.tz)
        const pan=clamp(((dx-u*p.tx)*Math.cos(camera.rotation.y)-(dz-u*p.tz)*Math.sin(camera.rotation.y))/Math.max(dist,1),-1,1)
        mix.sound.update({clock:j.clock,dt,view,speed:f.speed,doors:f.doors,muted:!audible,
          acceleration:dt>0?clamp((f.speed-previousSpeed)/dt,-1.6,1.6):0,curvature:Math.hypot(a.tx-b.tx,a.tz-b.tz)/10,
          station:light,distance:own?0:Math.max(0,dist-1.6),pan:own?0:pan,manualDoors:j.mode==='drive',
          calls:!!own&&settings.calls&&settings.speech>0,next:own&&f.stop===undefined?r.stops[f.next]?.code:undefined})
      }else mix.sound.silence()
    }
    previousSpeed=(own??nearest)?.frame.speed??0
    // Keep street depth and draw the metro with its own station lighting.
    // Both passes share the eye, near/far planes and logarithmic depth.
    scene.background=drawExterior?null:dark
    const clear=display.autoClear,exposure=display.toneMappingExposure
    // Keep an earlier surface time or weather from tinting the next ride.
    display.toneMappingExposure=1
    display.autoClear=!drawExterior
    // The decorative stair bank occupies part of the walkable passage.
    // Draw only the platform side of the doorway behind the passage layer.
    const clip=display.clippingPlanes
    if(access&&!access.route.lift){
      const end=access.route.sample(access.route.length)
      const normal=landingPlane.normal.set(Math.sin(end.bearing),0,-Math.cos(end.bearing))
      landingPlane.constant=-(normal.x*end.x+normal.z*end.z)+.01
      display.clippingPlanes=landingClip
    }
    // The undrawn exterior still streams city and rail geometry above.
    // Share its exact proven rail and terminal lining ONLY while in the
    // covered eastern pass. Do not expose the surface, redraw a second
    // train, or replace its opacity witness with fog/dark background.
    try{withEastRail(eastCoveredRail&&!outside,()=>display.render(scene,camera))}
    finally{
      display.clippingPlanes=clip
      display.toneMappingExposure=exposure
      display.autoClear=clear
    }
  }
  function silence(){
    crowd.silence()
    mix?.sound.silence()
    caption(null)
  }
  function dispose(){
    silence()
    east?.dispose();stations.dispose();tunnels.dispose();crowd.dispose();displays.dispose();exchange.dispose();mix?.dispose()
    for(const car of cars.values()){car.riders?.dispose();car.model.dispose()}
    cars.clear();scene.clear()
  }
  return {journey,scene,camera,render,look,reset,choose,silence,dispose,east,
    get view():View{return journey.walking?'platform':selected},
    zoom(delta:number){zoom=clamp(zoom*Math.exp(-delta*.001),.75,2)}
  }
}
export type Underground=ReturnType<typeof underground>
