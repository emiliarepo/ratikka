import type {Object3D,Vector3} from 'three'
import {clamp} from '../core/route.js'
import {complete,works,type Steps,type Work} from '../core/works.js'
import {M300_WIDTH,trainSteps,type createMetroTrain} from '../vehicles/m300/index.js'
import type {MovingCar} from '../render/optics/velocity.js'
import {createCarriage} from '../life/metro-passengers/index.js'
import type {DirectionId,MetroJourney} from '../travel/metro/journey.js'
import {outOfService,type MetroFrame} from '../travel/metro/service.js'
import type {MetroStock} from '../vehicles/metro-stock.js'
import {metroSpec,pathOfRail,Springs} from '../vehicles/springs.js'
import {heavy,Trackbed} from '../core/trackbed.js'
import {programme} from '../vehicles/metro-screens/programme.js'
import {trainScreens,type TrainScreens} from '../vehicles/metro-screens/index.js'
import type {MetroSoundFrame} from '../audio/metro/index.js'

export interface Car {
  model:ReturnType<typeof createMetroTrain>
  direction:DirectionId
  frame:MetroFrame
  near:boolean
  riders?:ReturnType<typeof createCarriage>
  /** Only a detailed train moves on them. */
  springs?:Springs
  /** Metres from the eye in the last frame. */
  span:number
  /** For the pictures that follow what moves. */
  moving:MovingCar
  /** The shaders of its dark saloon on their way to the graphics card, or whether they are there. */
  shading?:Steps|true
}
interface Making {
  near:boolean
  stock:MetroStock
  span:number
  steps:Work<Car>
  /** The whole train, while it is not yet on screen. */
  made?:Car
  /** Its shaders and pictures on their way to the graphics card. */
  sending?:Steps
}

// Trains are on screen within SHOWN metres, and are made from SOON metres. A train this side of ABRUPT that has
// no model at all is made on the spot, and so is the detail of one that has come within CLOSE.
const SHOWN=310,SOON=450,ABRUPT=200,CLOSE=25
// No train in a tunnel is in sight from BELOW metres above it.
// Detailed within DETAIL metres until DETAIL_END. The making starts LEAD metres before, or as far off as the train
// comes in FRAMES frames when time runs fast.
const BELOW=9,DETAIL=86,DETAIL_END=96,LEAD=44,FRAMES=25

/** `pace` is how many milliseconds of a frame may go to making trains that are still on their way. */
export function metroFleet(journey:MetroJourney,layer:Object3D,quality:'high'|'light',seed:number,pace=3){
  const cars=new Map<string,Car>()
  const makings=new Map<string,Making>()
  let last:{x:number;z:number}|undefined
  // Sampled track anchors [x, y, z, deepBore] so surface cameras far from open-air or shallow Metro tracks skip timetable scans.
  const anchors:number[]=[]
  const ANCHOR_STEP=100,ANCHOR_REACH2=(SOON+ANCHOR_STEP)**2
  for(const group of journey.service.corridors)for(const route of group){
    const bore=route.direction.bore,tapiolaS=route.tapiola>=0?route.stops[route.tapiola]?.s:undefined
    for(let s=0;s<=route.length+ANCHOR_STEP;s+=ANCHOR_STEP){
      const at=Math.min(s,route.length),p=route.place(at)
      const nearTapiola=tapiolaS!==undefined&&Math.abs(at-tapiolaS)<350
      const deep=bore&&!nearTapiola&&at>bore[0]+310&&at<bore[1]-310?1:0
      anchors.push(p.x,p.y,p.z,deep)
    }
  }
  const trackAnchors=new Float32Array(anchors)
  function nearSurfaceMetro(eye:Vector3){
    const ex=eye.x,ey=eye.y,ez=eye.z
    for(let i=0;i<trackAnchors.length;i+=4){
      const dx=trackAnchors[i]-ex,dz=trackAnchors[i+2]-ez
      if(dx*dx+dz*dz<=ANCHOR_REACH2&&(!trackAnchors[i+3]||ey-trackAnchors[i+1]<=15))return true
    }
    return false
  }
  /** The screens work in the train that the player rides. */
  let screens:{model:Car['model'];run:MetroFrame['run'];boarded:number;show:TrainScreens['show'];dispose():void}|undefined
  function* make(near:boolean,stock:MetroStock,frame:MetroFrame,direction:DirectionId,span:number):Work<Car>{
    const {trip,calls}=frame.run,nonRevenue=outOfService(frame)
    const model=yield* trainSteps({stock,detail:near?'near':'far',line:trip.line,fi:nonRevenue?'Ei liikenteessä':trip.fi,sv:nonRevenue?'Ej i trafik':trip.sv})
    const riders=near&&!nonRevenue?createCarriage(quality,seed+calls[0].depart+direction,stock,calls[0].depart):undefined
    const sections=model.sections.map(({group})=>({group,length:22.1}))
    return {model,direction,frame,near,riders,span,moving:{train:{sections,halfWidth:M300_WIDTH/2},dist:0,entry:{uid:''}},springs:near?new Springs(model.sections,metroSpec(model.geometry)):undefined}
  }
  function entertain({model,frame}:Car){
    if(typeof document==='undefined')return
    const {run,s,next,stop}=frame,route=journey.route,at=stop??next,station=route.stations[at]
    if(!station||outOfService(frame))return
    if(screens?.model!==model){
      screens?.dispose()
      screens={model,run,boarded:stop??next-1,...trainScreens(model.geometry.stock,model.sections)}
    }
    if(screens.run!==run)Object.assign(screens,{run,boarded:stop??next-1})
    screens.show(programme({s,next,stop,stops:route.stops,first:run.first,last:run.last,clock:journey.clock,boarded:screens.boarded}),
      {fi:station.fi,sv:station.sv,here:stop!==undefined,last:at===run.last})
  }
  function discard(car:Car|undefined){
    if(car&&screens?.model===car.model){screens.dispose();screens=undefined}
    if(car?.shading&&car.shading!==true)car.shading.return()
    car?.model.dispose()
  }
  function forget(id:string){
    const making=makings.get(id)
    making?.sending?.return()
    discard(making?.made)
    makings.delete(id)
  }
  /** Darken the saloon of the player's train by so much. In the first tunnel its shaders would stop the picture for up
   * to a second, so they are ordered as soon as the player has a train, and it stays light until they are there. */
  function darken(car:Car,by:number){
    if(!car.shading){
      const shades=quality==='high'&&car.model.saloonShades?.()
      car.shading=shades&&works.prepare?.(shades)||true
    }
    // Behind the loading cover there is nothing to spare.
    if(by&&works.settling&&car.shading!==true){car.shading.return();car.shading=true}
    car.model.saloonLight(car.shading===true?by:0)
  }
  /** Carry on with the player's own train, and then with those that are on their way, nearest first. */
  function work(own?:Car){
    const start=performance.now()
    while(own?.shading&&own.shading!==true){
      const {done,value}=own.shading.next()
      if(done)own.shading=true
      else if(value==='wait')break
      if(performance.now()-start>=pace)return
    }
    for(const making of [...makings.values()].sort((a,b)=>a.span-b.span)){
      while(!making.made){
        const step=making.steps.next()
        if(step.done){
          making.made=step.value
          making.sending=works.prepare?.(step.value.model.group)
        }
        if(performance.now()-start>=pace)return
      }
      while(making.sending){
        const {done,value}=making.sending.next()
        if(done)making.sending=undefined
        else if(value==='wait')break
        if(performance.now()-start>=pace)return
      }
    }
  }
  const beds=[0,1].map(direction=>new Trackbed('metro '+direction,[],heavy))
  /** `dt` is the time since the last picture, and `still` keeps the bodies of the player's train on the track. */
  function updateCars(surfaceEye?:Vector3,dt=0,still=false){
    const visible=new Set<string>(),coming=new Set<string>()
    const {service,train}=journey
    const viewpoint=surfaceEye??(train?(train.path??journey.route).pose(train.s):journey.person)
    // After a jump nothing may come into view late.
    const jumped=!last||Math.hypot(viewpoint.x-last.x,viewpoint.z-last.z)>60
    last={x:viewpoint.x,z:viewpoint.z}
    if(surfaceEye&&!train&&!cars.size&&!makings.size&&!nearSurfaceMetro(surfaceEye)){
      return {own:undefined,nearest:undefined}
    }
    let nearest:Car|undefined,own:Car|undefined,distance=Infinity
    for(const direction of [0,1] as const){
      for(const row of journey.frames(direction)){
        const route=journey.routeFor(direction,row.run)
        const track=row.path??route
        const p=row.path?row.path.pose(row.s):route.place(row.s)
        const span=Math.hypot(viewpoint.x-p.x,viewpoint.z-p.z)
        const player=!!train&&journey.direction===direction&&row.run===train.run&&row.offset===train.offset
        if(!player&&span>SOON)continue
        // The street camera can pass directly over a train. Keep the whole
        // consist and a sightline beyond each daylight portal in range.
        const bore=route.direction.bore
        if(surfaceEye&&!player&&!row.path&&bore&&surfaceEye.y-p.y>15&&
           row.s>bore[0]+310&&row.s<bore[1]-310)continue
        // Whoever comes in from the street stands far above the platform, and sees no train until the way down.
        const below=!player&&!row.path&&!!bore&&row.s>bore[0]&&row.s<bore[1]&&viewpoint.y-p.y>BELOW
        const {trip}=row.run
        const nonRevenue=outOfService(row)
        const id=service.tapiola?.id(row.run)??row.run.id
        const stock=journey.stockFor(row)
        const prior=cars.get(id)
        const near=player||span<(prior?.near?DETAIL_END:DETAIL)
        const right=prior?.near===near&&prior.model.geometry.stock===stock
        const closing=prior?prior.span-span:0
        const soon=right&&!near&&(makings.has(id)?closing>=0||span<DETAIL+LEAD:
          closing>0&&span<DETAIL+Math.max(LEAD,FRAMES*closing))
        let car=prior
        if(!right||soon){
          const detail=near||soon
          let making=makings.get(id)
          if(making&&(making.near!==detail||making.stock!==stock)){forget(id);making=undefined}
          if(!making)makings.set(id,making={near:detail,stock,span,steps:make(detail,stock,row,direction,span)})
          making.span=span
          coming.add(id)
          const same=prior?.model.geometry.stock===stock
          if(!right&&!below&&(player||jumped&&span<=SHOWN||(same?near&&span<CLOSE:span<=ABRUPT))){
            making.made??=complete(making.steps)
            making.sending?.return()
            making.sending=undefined
          }
          if(!right&&making.made&&!making.sending&&span<=SHOWN){
            discard(prior)
            car=making.made
            makings.delete(id)
            layer.add(car.model.group)
            cars.set(id,car)
          }
        }
        if(!car)continue
        if(!player&&span>SHOWN){
          // It may come back, so keep it as one that is on its way.
          if(right&&!near){
            cars.delete(id)
            car.model.group.removeFromParent()
            makings.set(id,{near,stock,span,steps:make(near,stock,row,direction,span),made:car})
            coming.add(id)
          }
          continue
        }
        visible.add(id)
        car.span=span
        if(car.frame.run!==row.run||outOfService(car.frame)!==nonRevenue){
          if(car.riders&&nonRevenue)car.riders=undefined
          if(car.near&&!nonRevenue)car.riders=createCarriage(quality,seed+row.run.calls[0].depart+direction,stock,row.run.calls[0].depart)
          car.model.setDestination(trip.line,nonRevenue?'Ei liikenteessä':trip.fi,nonRevenue?'Ej i trafik':trip.sv)
          car.direction=direction
        }
        car.frame=row
        const {springs}=car
        springs?.clear()
        car.model.update(track,row.s,row.doors,route.stops[row.stop??row.next]?.side??'left',
          springs&&(()=>springs.ride(pathOfRail(track),beds[direction],{s:row.s,facing:1,speed:row.speed},dt,still&&player)))
        if(player){
          own=car
          entertain(car)
          car.model.leadCab?.partition.setAngle((journey.crossing??journey.settling?.movement)?.angle??0)
        }
        if(span<distance){nearest=car;distance=span}
      }
    }
    for(const [id,car] of cars)if(!visible.has(id)){
      discard(car)
      cars.delete(id)
    }
    for(const id of makings.keys())if(!coming.has(id))forget(id)
    work(own)
    return {own,nearest}
  }
  function desk(own:Car,view:MetroSoundFrame['view'],dt:number,previousSpeed:number,darkness=0){
    const j=journey
    const f=own.frame,index=f.stop??f.next
    const eyeS=f.s+(view==='cab'?42:26)
    const stop=j.route.stops[index]
    const acceleration=dt?(f.speed-previousSpeed)/dt:0
    const auto={power:clamp(acceleration/1.2,0,1),brake:clamp(-acceleration/1.2,0,1)}
    if(stop)own.model.desk({speed:f.speed,limit:j.route.limit(f.s),distance:Math.max(0,stop.s-f.s),
      clock:j.clock,stop:j.route.stations[index].fi,doors:f.doors,...(j.mode==='drive'?j.handle:auto),
      ready:!f.doors&&(f.stop===undefined||index<j.route.stops.length-1&&j.seconds(f,index)<=0)},darkness)
    else if(j.turning)own.model.desk({speed:f.speed,limit:14,distance:0,clock:j.clock,stop:'Tapiola',
      doors:0,power:auto.power,brake:auto.brake,ready:false},darkness)
    const delta=j.turning?Infinity:Math.min(...j.route.stops.map(stop=>Math.abs(stop.s-eyeS)))
    return clamp((80-delta)/31,0,1)
  }
  function dispose(){
    for(const car of cars.values())discard(car)
    for(const id of makings.keys())forget(id)
    cars.clear()
  }
  return {cars,updateCars,desk,darken,dispose}
}
