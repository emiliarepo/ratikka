import {m300DoorFrame} from '../../web/vehicles/m300/geometry.js'
import {stockGeometry} from '../../web/vehicles/metro-stock.js'
import type {DirectionId,MetroJourney} from '../../web/travel/metro/journey.js'

/** Walk the passenger's crossing of a door sill, cab door or aisle to its end. */
export function settle(j:MetroJourney){
  for(let n=0;n<600&&j.crossing;n++)j.advance(1/60,{})
  return !j.crossing
}

/** Put the walker on the platform in front of the nearest usable open door, on one track if given. */
export function standAtDoor(j:MetroJourney,track?:DirectionId){
  if(j.canBoard()&&(track??j.nearerTrack())===j.nearerTrack())return true
  const {person}=j,feet={...person},spots:{x:number;z:number;distance:number}[]=[]
  for(const direction of track===undefined?[0,1] as const:[track])for(const f of j.frames(direction)){
    if(f.stop===undefined)continue
    const route=j.routeFor(direction,f.run),geometry=stockGeometry(j.stockFor(f))
    if(route.stops[f.stop].station!==j.station.id)continue
    for(const k of geometry.doors.keys()){
      const door=m300DoorFrame(f.path??route,f.s,k,route.stops[f.stop].side,f.doors,geometry)
      if(!door)continue
      const {x,z}=door.sill.addScaledVector(door.out,1.08)
      spots.push({x,z,distance:Math.hypot(x-feet.x,z-feet.z)})
    }
  }
  for(const {x,z} of spots.sort((a,b)=>a.distance-b.distance)){
    Object.assign(person,{x,z})
    if(j.canBoard())return true
  }
  Object.assign(person,feet)
  return false
}

export const board=(j:MetroJourney)=>standAtDoor(j)&&j.board()&&settle(j)
export const alight=(j:MetroJourney)=>j.alight()&&settle(j)
export const takeOver=(j:MetroJourney)=>j.takeOver()&&settle(j)
