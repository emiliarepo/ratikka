// Prams and wheelchairs in the Metro. Every station has a lift down to its platforms, so wheels can reach all of them.
import {seed as hash} from '../people/kit.js'
import {cleared} from '../people/clear.js'
import {close,figure,floorFor,placeAt,settle,somebody,visit,waitingAt,type Frame,type Place,type Room,type Seat,type Shown} from '../walkers/rollers.js'
import {rigs} from '../metro-crowd/rig.js'
import type {Bodies} from '../metro-crowd/bodies.js'
import type {createMetroTrain} from '../../vehicles/m300/index.js'
import {M300_DOORS,M300_WIDTH,m300Side,type M300Pose} from '../../vehicles/m300/geometry.js'
import type {MetroStock} from '../../vehicles/metro-stock.js'
import {ITAKESKUS} from '../../stations/metro/itakeskus/layout.js'
import type {Obstacle,Point,Station} from '../../stations/parts/platforms/frame.js'
import {dropOffOnly,outOfService,type MetroFrame,type MetroService} from '../../travel/metro/service.js'

type Train=Pick<ReturnType<typeof createMetroTrain>,'door'>&{geometry:{stock:MetroStock}}
interface Car {direction:0|1;frame:MetroFrame;model:Train}
type End=1|-1

/** One door in the rear car and one in the front car. Their bays are on the way to the middle of the train. */
export const wheelDoors=[{door:2,end:-1},{door:9,end:1}] as const
const sill=M300_WIDTH/2
/** An M300 has no seats at one side here. The older trains are free from wall to wall, with glass by the doors of the M200. */
export const bayOf=(stock:MetroStock,end:End):Room=>({sill,mid:0,past:.9,...stock==='M300'?{x:-end*1.02,z:end*1.46}:{x:-end*.5,z:end*1.75}})

const frameOf=({x,y,z,tx,tz}:M300Pose,right:number,climb=0):Frame=>({x:x+tz*right,y,z:z-tx*right,tx,tz,climb})
/** The middle of a car at one of its doors, with its slope from the next door of the car. */
function carFrame(train:Train,door:number,end:End):Frame{
  const p=train.door(door,'right'),q=train.door(door+end,'right')
  return frameOf(p,sill,end*(q.y-p.y)/Math.hypot(q.x-p.x,q.z-p.z))
}

/** Says whether these circles on a platform are free. Not known until the station is built. */
export type Free=(station:string,direction:number,room:readonly {x:number;z:number;r:number}[])=>boolean|undefined
/** The floor of a station without its furniture, scenes and the feet of its stairs. */
export function freeFloor(stations:readonly Station[],fixtures:readonly Obstacle[],
    deferred:ReadonlyMap<string,{fixtures?:readonly Obstacle[]}>,places:readonly {station:string;at:Point;direction?:0|1}[]):Free{
  return (id,direction,room)=>{
    // People walk right behind the edge of this narrow platform.
    if(id===ITAKESKUS&&direction===0)return false
    const own=deferred.get(id)
    if(own&&!own.fixtures)return
    const taken=[...fixtures,...own?.fixtures??[]].filter(o=>o.stationId===id)
    for(const {station,at:[x,,z],direction} of places)if(station===id&&direction!==undefined)taken.push({stationId:id,x,z,radius:.81})
    for(const e of stations.find(s=>s.id===id)?.entrances??[])for(const at of e.landings??[e.landing])
      if(at)taken.push({stationId:id,x:at[0],z:at[2],radius:1})
    return room.every(p=>taken.every(o=>Math.hypot(o.x-p.x,o.z-p.z)>o.radius+p.r))
  }
}

export function createWheels(service:MetroService,seed:number,bodies:Bodies,free?:Free){
  const routes=service.corridors.flat()
  const platforms=routes.map(route=>route.stops.map(({s,side},i)=>{
    const station=route.stations[i],level=(station.platforms?.[route.id]??station.platform)[0][1]
    return wheelDoors.map(({door})=>({station:station.id,direction:route.id%2,
      place:placeAt({...frameOf(route.pose(s+M300_DOORS[door]),0),y:level},m300Side(side),sill,seed+route.id*128+i*16+door+90001,.24)}))
  }))
  const count=40,batch=rigs(count,false,[0,0,0],[0,0,0],bodies),{group}=batch
  group.name='Metro wheels'
  for(const mesh of group.children)mesh.frustumCulled=false
  const trains=new Map<string,Seat[]>()
  let previous=-Infinity,shadows=0

  function check({station,direction,place}:{station:string;direction:number;place:Place}){
    if(!place.checked&&free)for(const lane of [1,-1] as const){
      const room=free(station,direction,floorFor(place,bayOf('M300',1),lane))
      if(room===undefined)return
      if(!room)close(place,lane)
    }
    place.checked=true
  }
  function update(clock:number,eye:{x:number;y:number;z:number},cars:readonly Car[],season='autumn'){
    function draw(shown:Shown|undefined){
      if(!shown)return
      const {actor,load}=figure(shown,sill),{x,y,z,yaw}=actor
      if(cleared(x,y,z)||eye.y>y&&eye.y<y+2&&Math.hypot(eye.x-x,eye.z-z)<.4)return
      bodies.draw(actor,clock,season,shown.rider.way,eye)
      const pram=shown.rider.aid==='pram'
      for(const [p,turn,w,d] of [[load,load.yaw,pram?.33:.4,pram?.56:.52],...pram?[[actor,yaw,.3,.24]] as const:[]] as const)if(shadows<count){
        shadows++
        batch.stand([p.x,p.y,p.z],turn)
        batch.shadow(0,0,w,d)
      }
    }
    let dt=Math.max(0,clock-previous)
    previous=clock
    // After a jump in time everybody is where they were going, and nothing starts from it.
    if(dt>3){
      for(const seats of trains.values())seats.forEach(settle)
      dt=0
    }
    batch.begin()
    shadows=0
    const active=new Set<string>()
    for(const {model,direction,frame:f} of cars){
      if(outOfService(f))continue
      const shared=f.stop!==undefined&&routes[direction].stops[f.stop].station===routes[direction+2]?.stops[f.stop].station
      const track=shared?direction:routes.findIndex(r=>r.id===direction&&r.runs[f.run.order]===f.run)
      const key=direction+'/'+f.run.id+'/'+f.offset,id=hash(f.run.calls[0].depart+direction*7+seed+4001)
      active.add(key)
      let seats=trains.get(key)
      if(!seats){
        const empty=f.run.trip.tapiolaCall==='pick-up only'&&f.stop===0
        seats=wheelDoors.map(({door})=>({aboard:empty?undefined:somebody(id+door,.32),open:0}))
        trains.set(key,seats)
      }
      for(const [j,seat] of seats.entries()){
        const {door,end}=wheelDoors[j],here=f.stop===undefined?undefined:platforms[track]?.[f.stop]?.[j]
        if(here)check(here)
        const ends=f.stop===f.run.last
        draw(visit(seat,{dt,at:carFrame(model,door,end),bay:bayOf(model.geometry.stock,end),place:here?.place,doors:f.doors,
          empty:ends||dropOffOnly(f.run,f.stop),ends,key:id+j}))
      }
    }
    for(const [key,seats] of trains)if(!active.has(key)){
      seats.forEach(settle)
      trains.delete(key)
    }
    for(const [k,route] of platforms.entries())for(const [i,places] of route.entries()){
      if(k>=2&&routes[k].stops[i].station===routes[k-2].stops[i].station)continue
      for(const here of places){
        const {at}=here.place
        if(Math.abs(eye.y-at.y)>14||Math.hypot(eye.x-at.x,eye.z-at.z)>245)continue
        check(here)
        waitingAt(here.place).forEach(draw)
      }
    }
    batch.finish()
  }
  function dispose(){
    group.removeFromParent()
    trains.clear()
    batch.dispose()
  }
  return {group,update,dispose}
}
