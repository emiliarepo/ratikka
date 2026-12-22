import {eastHall,eastLevel,eastPlatform,eastV,kamppiKStair,narinkkaWorld} from './east-fit.js'
import {stationFrame,type Station} from '../../parts/platforms/frame.js'

type XZ=readonly [number,number]
// Current OSM's explicitly paired shafts; selected car is the eastern one.
export const eastLiftU=-91.42607,eastLiftV=eastV+7.21186
export const eastOtherLiftU=-94.35404
export const eastShafts=[eastLiftU,eastOtherLiftU] as const
export const eastLiftDepth=1.166, eastLiftHalf=.975, eastLiftAperture=.596, eastLiftBody=.192
export const eastLiftFace=eastLiftV+eastLiftDepth
export const eastLiftRear=eastLiftV-eastLiftDepth
export const eastLiftK=kamppiKStair.deck
export const eastLiftService=[eastLevel,eastPlatform,eastLiftK] as const
export const eastHallWithLift:readonly XZ[]=[
  ...eastHall.slice(0,4),
  [-96.54,44.24],[-96.54,37.19],[-96.54,eastLiftFace],
  [-88.95,eastLiftFace],[-88.96,37.19],[-67.2,37.31],
  ...eastHall.slice(9,12),[-54,4.62],[0,4.62],[0,7.49],[-46.71,7.49],...eastHall.slice(14),
]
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
