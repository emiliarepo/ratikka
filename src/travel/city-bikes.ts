import {bikeStations} from './bike-stations.js'

/** One shared inventory for the map and the street. Leave every third dock free. */
export const stations=bikeStations.map(station=>({
  ...station,
  bikes:Math.round(station.docks*2/3)
}))

export function dockOccupied(index:number,bikes:number,docks:number){
  return Math.round((index+1)*bikes/docks)>Math.round(index*bikes/docks)
}

type Station=typeof stations[number]
const changed=new WeakMap<Station,boolean[]>()
export let inventoryRevision=0
export function occupied(station:Station,index:number){
  return changed.get(station)?.[index]??dockOccupied(index,station.bikes,station.docks)
}

/** A transfer changes only the closest available dock. Other bikes stay where they were. */
export function changeStock(station:Station,delta:1|-1,near:number){
  if(station.bikes+delta<0||station.bikes+delta>station.docks)return
  let row=changed.get(station)
  if(!row){
    row=Array.from({length:station.docks},(_,i)=>occupied(station,i))
    changed.set(station,row)
  }
  let index=-1
  for(let i=0;i<row.length;i++){
    if(row[i]!==(delta<0))continue
    if(index<0||Math.abs(i-near)<Math.abs(index-near))index=i
  }
  if(index<0)return
  row[index]=delta>0
  station.bikes+=delta
  inventoryRevision++
  return index
}
