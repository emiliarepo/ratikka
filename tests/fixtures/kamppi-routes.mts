import {eastHall,eastHead,eastHeight,eastV,eastVestibule,gekkoWidth,narinkkaWorld} from '../../web/stations/metro/kamppi/east-fit.js'
import {eastLiftFace,eastLiftRear,eastLiftService,eastLiftU,eastLiftV,eastOtherLiftU} from '../../web/stations/metro/kamppi/east-lift-fit.js'
import {westStepY as height} from '../../web/stations/metro/kamppi/west-bank.js'
import {westBank} from '../../web/stations/metro/kamppi/west-fit.js'
import type {Point} from '../../web/stations/parts/platforms/frame.js'

type XZ=readonly [number,number]
export const narinkkaOwner='b739782'
export const eastPath=(d:number,lane=0):Point=>narinkkaWorld([eastHead-d,eastHeight(d),eastV+lane])
// Section plate E (+98), HSL 2026 and w474617813 → w23654320 →
// w23654331. Sampled central path follows actual concourse junctions.
export const eastHallPath:readonly XZ[]=[
  [1.95,eastVestibule],[-.86,eastVestibule],[-10.2,40.98],[-27.2,40.78],[-36.412,40.538],
  [-40.68,37.28],[-45.1,34.65],[-49.23,31.75],[-49.55,eastV],
]
export function inEastHall(u:number,v:number){
  if(u<eastHead&&Math.abs(v-eastV)<gekkoWidth(eastHead-u,.24))return false
  return eastHall.reduce((inside,[x,z],i)=>{
    const [a,b]=eastHall[(i+1)%eastHall.length]
    return inside!==((z>v)!==(b>v)&&u<(a-x)*(v-z)/(b-z)+x)
  },false)
}

export const eastLiftEWay:readonly XZ[]=[
  [-35.4,40.58],[-49.814,40.523],[-59.705,40.409],[-64.212,40.344],[-79.2,40.08],[-92.881,39.860],
  [-92.893,eastLiftFace+2.54],[-92.893,eastLiftFace+1.47],[eastLiftU,eastLiftFace+.72],
]
export const eastLiftKWay:readonly XZ[]=[[-92.888,eastLiftRear-.28],[eastOtherLiftU,eastLiftRear-.45]]
export const eastLiftEntry=(level:0|1|2)=>narinkkaWorld([eastLiftU,eastLiftService[level],level===2?eastLiftRear-.61:eastLiftFace+.61])
export const eastLiftCentre=(level:0|1|2)=>narinkkaWorld([eastLiftU,eastLiftService[level],eastLiftV])

export const kamppiWestWalk=(s:number,d=westBank.lane):Point=>westBank.world([s,height(s),d])
