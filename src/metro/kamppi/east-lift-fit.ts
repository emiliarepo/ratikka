import {eastHall,eastLevel,eastPlatform,eastV,kamppiKStair,narinkkaWorld} from './east-fit.js'
import {stationFrame,type Station} from '../stations/frame.js'

type XZ=readonly [number,number]
export const eastLiftIdentity={node:'n3044084671',partner:'n14307369039',id:'KP-030-H',serial:'H72153',
  sourceLevels:['M','K','E'],capacity:1900,persons:25} as const
// Current OSM's explicitly paired shafts; selected car is the eastern one.
export const eastLiftU=-91.42607,eastLiftV=eastV+7.21186
export const eastOtherLiftU=-94.35404
export const eastShafts=[eastLiftU,eastOtherLiftU] as const
export const eastLiftDepth=1.166, eastLiftHalf=.975, eastLiftAperture=.596, eastLiftBody=.192
export const eastLiftFace=eastLiftV+eastLiftDepth
export const eastLiftRear=eastLiftV-eastLiftDepth
export const eastLiftK=kamppiKStair.deck
export const eastLiftService=[eastLevel,eastPlatform,eastLiftK] as const
export const eastLiftEWay:readonly XZ[]=[
  [-35.4,40.58],[-49.814,40.523],[-59.705,40.409],[-64.212,40.344],[-79.2,40.08],[-92.881,39.860],
  [-92.893,eastLiftFace+2.54],[-92.893,eastLiftFace+1.47],[eastLiftU,eastLiftFace+.72],
]
export const eastLiftKWay:readonly XZ[]=[[-92.888,eastLiftRear-.28],[eastOtherLiftU,eastLiftRear-.45]]
export const eastHallWithLift:readonly XZ[]=[
  ...eastHall.slice(0,4),
  [-96.54,44.24],[-96.54,37.19],[-96.54,eastLiftFace],
  [-88.95,eastLiftFace],[-88.96,37.19],[-67.2,37.31],
  ...eastHall.slice(9,12),[-54,4.62],[0,4.62],[0,7.49],[-46.71,7.49],...eastHall.slice(14),
]
export const eastLiftEntry=(level:0|1|2)=>narinkkaWorld([eastLiftU,eastLiftService[level],level===2?eastLiftRear-.61:eastLiftFace+.61])
export const eastLiftCentre=(level:0|1|2)=>narinkkaWorld([eastLiftU,eastLiftService[level],eastLiftV])
export function eastHallContains(plan:readonly XZ[],u:number,v:number){
  return plan.reduce((inside,[x,z],i)=>{
    const [a,b]=plan[(i+1)%plan.length]
    return inside!==((z>v)!==(b>v)&&u<(a-x)*(v-z)/(b-z)+x)
  },false)
}
export function eastLiftFits(station:Station){
  const f=stationFrame(station)
  for(const center of eastShafts)for(const u of [center-eastLiftHalf,center,center+eastLiftHalf]){
    for(const v of [eastLiftV-eastLiftDepth,eastLiftV,eastLiftFace,eastLiftFace+1.47]){
      const [x,y,z]=f.local(narinkkaWorld([u,eastPlatform,v]))
      if(Math.abs(y)>.012||x<1||x>f.length-8||Math.abs(z)>f.half(x)-2.5)return false
    }
  }
  return true
}
