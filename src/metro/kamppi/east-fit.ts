import type {Point,Station} from '../stations/frame.js'
import type {StreetThreshold} from '../access/street-portal.js'
import {escalatorHeight} from '../escalator/index.js'
import {kamppiArchive,kamppiStation,kamppiWestPackMatches} from './west-fit.js'

export {kamppiArchive,kamppiStation}
export const kamppiD='n256267084'
export const narinkkaOwner='b739782'
// Same surveyed axes already used by the hand-modelled Kamppi facade.
const origin=[-682.27,-2.10] as const
export const narinkkaYaw=Math.atan2(44.48,65.88)
const c=Math.cos(narinkkaYaw),s=Math.sin(narinkkaYaw)
export const narinkkaAxis={x:c,z:-s}
export const narinkkaWorld=([u,h,v]:Point):Point=>[
  origin[0]+u*c+v*s,h,origin[1]-u*s+v*c,
]
export const narinkkaLocal=([x,y,z]:Point):Point=>[
  (x-origin[0])*c-(z-origin[1])*s,y,(x-origin[0])*s+(z-origin[1])*c,
]
type XZ=readonly [number,number]
export const eastV=13.925, eastHead=-53.234
export const oldEastToe=-86.671
export const photographEastLower=-91.016
// Relative length is constrained by the designers' printed section and
// both documented deck elevations, not by the much shorter OSM proxy.
export const eastRun=44.78,eastToe=eastHead-eastRun
export const eastLevel=10.335,eastPlatform=-15
export const historicKamppiLevels={E:9.80,K:3.50,M:-13.50} as const
export const eastLane=1.63,eastHalf=2.57
export const eastDeckJoin=eastRun+3.51
export const eastVestibule=41.001,eastVestibuleHalf=1.96
export const narinkkaDoor:StreetThreshold={
  point:narinkkaWorld([0,eastLevel,eastVestibule]),
  outward:.9769319620532637,halfWidth:eastVestibuleHalf,
}
export const narinkkaStart=narinkkaWorld([2.47,10.082,eastVestibule])
export const eastDistance=(u:number)=>eastHead-u
export const eastHeight=(d:number)=>eastPlatform+escalatorHeight(
  eastRun-Math.max(0,Math.min(eastRun,d)),eastRun,eastLevel-eastPlatform,
)
export const eastPath=(d:number,lane=0):Point=>narinkkaWorld([eastHead-d,eastHeight(d),eastV+lane])

// Section plate E (+98), HSL 2026 and w474617813 → w23654320 →
// w23654331. Sampled central path follows actual concourse junctions.
export const eastHallPath:readonly XZ[]=[
  [1.95,eastVestibule],[-.86,eastVestibule],[-10.2,40.98],[-27.2,40.78],[-36.412,40.538],
  [-38.948,35.014],[-43.33,30.55],[-47.54,26.551],[-49.55,17.82],[-49.55,eastV],
]
export const eastHall:readonly XZ[]=[
  [0,eastVestibule-2.38],[0,eastVestibule+2.38],[-8.0,44.22],[-34.25,44.32],
  [-38.95,44.04],[-41.2,40.23],[-46.78,36.17],[-50.0,34.88],[-53.23,27.5],
  [-53.66,20.45],[-53.45,18.13],[eastHead,eastV+2.58],[eastHead,eastV-2.58],
  [-51.32,10.89],[-46.71,10.63],[-46.71,17.20],[-44.46,22.18],[-42.28,25.97],
  [-39.45,30.24],[-37.30,33.02],[-34.14,36.49],[-8.08,37.90],
]
// The visitor may look toward the intercity stair, not cross over it.
// It is opposite Gekko, its own authored and guarded side of this pilot.
export const kamppiKStair={start:-46.392,end:-33.184,centre:13.928,halfWidth:2.17,
  deck:historicKamppiLevels.K+(eastLevel-historicKamppiLevels.E)} as const

export function inEastHall(u:number,v:number){
  return eastHall.reduce((inside,[x,z],i)=>{
    const [a,b]=eastHall[(i+1)%eastHall.length]
    return inside!==((z>v)!==(b>v)&&u<(a-x)*(v-z)/(b-z)+x)
  },false)
}
export function eastApron(u:number,v:number){
  if(u<-.23||u>1.16||Math.abs(v-eastVestibule)>=eastVestibuleHalf+.07)return
  return eastLevel-(eastLevel-10.167)*Math.max(0,Math.min(1,u/1.14))
}

export function kamppiEastPackMatches(station:Station){
  if(!kamppiWestPackMatches(station))return false
  const row=station.entrances.find(e=>e.id===kamppiD&&e.label==='D')
  // The archived waypoint is a historical curb proxy, not an authority
  // for the public door plane. Match both its head neighbourhood and toe.
  return !!row&&Math.hypot(row.x+658.77,row.z-31.503)<2.4
}
