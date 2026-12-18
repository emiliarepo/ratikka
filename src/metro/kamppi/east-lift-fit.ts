import {eastHall,eastLevel,eastPlatform,historicKamppiLevels,narinkkaWorld} from './east-fit.js'
import {stationFrame,type Point,type Station} from '../stations/frame.js'

type XZ=readonly [number,number]
export const eastLiftIdentity={node:'n3044084671',partner:'n14307369039',id:'KP-030-H',serial:'H72153',
  sourceLevels:['M','K','E'],capacity:1900,persons:25} as const
// Current OSM's explicitly paired shafts; selected car is the eastern one.
export const eastLiftU=-91.42607,eastLiftV=21.13686
export const eastOtherLiftU=-94.35404
export const eastShafts=[eastLiftU,eastOtherLiftU] as const
export const eastLiftDepth=1.166, eastLiftHalf=.975, eastLiftAperture=.596, eastLiftBody=.192
export const eastLiftFace=eastLiftV+eastLiftDepth
export const eastLiftService=[eastLevel,eastPlatform] as const
// Real separate terminal floor, deliberately not a playable transfer.
export const eastLiftK=eastLevel+historicKamppiLevels.K-historicKamppiLevels.E
export const eastLiftEWay:readonly XZ[]=[
  [-35.4,40.58],[-49.814,40.523],[-59.705,40.409],[-64.212,40.344],[-79.2,40.08],[-92.881,39.860],
  [-92.893,33.55],[-92.893,27.2],[-92.893,23.75],[eastLiftU,eastLiftFace+.72],
]
export const eastLiftKWay:readonly XZ[]=[[-92.888,19.690],[-94.35,20.14]]
export const eastHallWithLift:readonly XZ[]=[
  ...eastHall.slice(0,4),
  [-94.63,43.17],[-96.73,41.55],[-96.54,eastLiftFace],
  [-88.95,eastLiftFace],[-88.96,37.19],[-66.54,37.31],[-54.06,37.21],[-49.88,35.81],
  ...eastHall.slice(7),
]
export const eastLiftEntry=(level:0|1)=>narinkkaWorld([eastLiftU,eastLiftService[level],eastLiftFace+.61])
export const eastLiftCentre=(level:0|1)=>narinkkaWorld([eastLiftU,eastLiftService[level],eastLiftV])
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
