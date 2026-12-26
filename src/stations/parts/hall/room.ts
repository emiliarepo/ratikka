import type {Group} from 'three'
import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import {orientedLift} from '../access/lift-car.js'
import type {Station} from '../platforms/frame.js'
import type {HallAxis} from './axis.js'

type CarSpec=Parameters<typeof orientedLift>[0]
/** A lift in a hall. Its lower doors face the start of the axis and it waits below. */
export function hallLift(axis:HallAxis,u:number,v:number,
  spec:Omit<CarSpec,'cx'|'cz'|'upperSide'|'atBottom'>&Partial<Pick<CarSpec,'upperSide'>>,
  direction:readonly [number,number]=[axis.dx,axis.dz]){
  const [x,,z]=axis.world(u,0,v)
  return orientedLift({cx:0,cz:0,upperSide:1,atBottom:true,...spec},[x,z],direction)
}

interface PlatformLifts {
  cars:readonly number[]
  width:number
  depth:number
  door:number
  hall:number
  platform:number
  travel:number
  station:string
  destination:string
}

export function platformLifts(axis:HallAxis,u:number,plan:PlatformLifts){
  const {cars,width,depth,door,hall,platform,travel,station,destination}=plan
  return cars.map(v=>hallLift(axis,u,v,{width,depth,door,levels:[hall,platform],travel,glazed:true,
    name:station+' · Hissi',cab:'Hissikori',destinations:['1 · '+destination,'M · Metro']}))
}

interface Hall {
  readonly group:Group
  readonly walk:MappedStationWalk
  readonly residency?:(eye:{x:number;z:number},seconds:number)=>void
  update(seconds:number):void
  dispose():void
}
/** A hall that rests while the player is far from it. Its street doors stay closed. */
export function hallRoom(station:Station,{group,walk,residency,update,dispose}:Hall,
  [x,,z]:readonly number[]=station.platform[1]){
  return {station:station.id,group,walk,residency,dispose,crossing:()=>undefined,streetSight:()=>false,
    update(eye:{x:number;z:number},seconds:number){
      group.visible=Math.hypot(eye.x-x,eye.z-z)<300
      if(group.visible)update(seconds)
    }}
}

export function requireStation(stations:readonly Station[],id:string,name:string){
  const station=stations.find(s=>s.id===id)
  if(!station)throw Error('Missing '+name+' platform')
  return station
}
