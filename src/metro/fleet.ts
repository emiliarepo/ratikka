import type {Object3D,Vector3} from 'three'
import {clamp} from '../core/route.js'
import {createMetroTrain} from './m300/index.js'
import {createCarriage} from './passengers/index.js'
import type {DirectionId,MetroJourney} from './journey.js'
import {outOfService,type MetroFrame} from './service.js'
import type {MetroSoundFrame} from './sound/index.js'

export interface Car {
  model:ReturnType<typeof createMetroTrain>
  direction:DirectionId
  frame:MetroFrame
  near:boolean
  riders?:ReturnType<typeof createCarriage>
}

export function metroFleet(journey:MetroJourney,layer:Object3D,quality:'high'|'light',seed:number){
  const cars=new Map<string,Car>()
  function updateCars(surfaceEye?:Vector3){
    const visible=new Set<string>()
    const {service,train}=journey
    const viewpoint=surfaceEye??(train?(train.path??journey.route).pose(train.s):journey.person)
    let nearest:Car|undefined,own:Car|undefined,distance=Infinity
    for(const direction of [0,1] as const){
      for(const row of journey.frames(direction)){
        const route=journey.routeFor(direction,row.run)
        const track=row.path??route
        const p=track.pose(row.s)
        const span=Math.hypot(viewpoint.x-p.x,viewpoint.z-p.z)
        const player=!!train&&journey.direction===direction&&row.run===train.run&&row.offset===train.offset
        if(!player&&span>310)continue
        // The street camera can pass directly over a train. Keep the whole
        // consist and a sightline beyond each daylight portal in range.
        const bore=route.direction.bore
        if(surfaceEye&&!player&&!row.path&&bore&&surfaceEye.y-p.y>15&&
           row.s>bore[0]+310&&row.s<bore[1]-310)continue
        const {trip}=row.run
        const nonRevenue=outOfService(row)
        const id=service.tapiola?.id(row.run)??row.run.id
        const prior=cars.get(id)
        const stock=journey.stockFor(row)
        const near=player||span<(prior?.near?96:86)
        if(prior&&(prior.near!==near||prior.model.geometry.stock!==stock)){
          prior.riders?.dispose()
          prior.model.dispose()
          cars.delete(id)
        }
        let car=cars.get(id)
        if(!car){
          const model=createMetroTrain({stock,detail:near?'near':'far',line:trip.line,fi:nonRevenue?'Ei liikenteessä':trip.fi,sv:nonRevenue?'Ej i trafik':trip.sv})
          layer.add(model.group)
          const riders=near&&!nonRevenue?createCarriage(quality,seed+row.run.calls[0].depart+direction,stock):undefined
          if(riders)layer.add(riders.group)
          car={model,direction,frame:row,near,riders}
          cars.set(id,car)
        }
        visible.add(id)
        if(car.frame.run!==row.run||outOfService(car.frame)!==nonRevenue){
          if(car.riders&&nonRevenue){car.riders.dispose();car.riders=undefined}
          if(!car.riders&&near&&!nonRevenue){
            car.riders=createCarriage(quality,seed+row.run.calls[0].depart+direction,stock)
            layer.add(car.riders.group)
          }
          car.model.setDestination(trip.line,nonRevenue?'Ei liikenteessä':trip.fi,nonRevenue?'Ej i trafik':trip.sv)
          car.direction=direction
        }
        car.frame=row
        car.model.update(track,row.s,row.doors,route.stops[row.stop??row.next]?.side??'left')
        if(player){
          own=car
          car.model.leadCab?.partition.setAngle((journey.crossing??journey.settling?.movement)?.angle??0)
        }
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
  function desk(own:Car,view:MetroSoundFrame['view'],dt:number,previousSpeed:number){
    const j=journey
    const f=own.frame,index=f.stop??f.next
    const eyeS=f.s+(view==='cab'?42:26)
    const stop=j.route.stops[index]
    const acceleration=dt?(f.speed-previousSpeed)/dt:0
    const auto={power:clamp(acceleration/1.2,0,1),brake:clamp(-acceleration/1.2,0,1)}
    if(stop)own.model.desk({speed:f.speed,limit:j.route.limit(f.s),distance:Math.max(0,stop.s-f.s),
      clock:j.clock,stop:j.route.stations[index].fi,doors:f.doors,...(j.mode==='drive'?j.handle:auto),
      ready:!f.doors&&(f.stop===undefined||index<j.route.stops.length-1&&j.seconds(f,index)<=0)})
    else if(j.turning)own.model.desk({speed:f.speed,limit:14,distance:0,clock:j.clock,stop:'Tapiola',
      doors:0,power:auto.power,brake:auto.brake,ready:false})
    const delta=j.turning?Infinity:Math.min(...j.route.stops.map(stop=>Math.abs(stop.s-eyeS)))
    return clamp((80-delta)/31,0,1)
  }
  function dispose(){
    for(const car of cars.values()){car.riders?.dispose();car.model.dispose()}
    cars.clear()
  }
  return {cars,updateCars,desk,dispose}
}
