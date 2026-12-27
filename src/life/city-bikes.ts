import {bikeStations} from './bike-stations.js'

/** One shared inventory for the map and the street. Leave every third dock free. */
export const stations=bikeStations.map(station=>({
  ...station,
  bikes:Math.round(station.docks*2/3)
}))

export function dockOccupied(index:number,bikes:number,docks:number){
  return Math.round((index+1)*bikes/docks)>Math.round(index*bikes/docks)
}
