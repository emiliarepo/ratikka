import type {Point,Station} from '../stations/frame.js'
import type {StreetThreshold} from '../access/street-portal.js'
import {escalatorHeight} from '../escalator/index.js'
import {kamppiArchive,kamppiStation,kamppiWestPackMatches} from './west-fit.js'

export {kamppiArchive,kamppiStation}
export const kamppiD='n256267084',nightId='kamppi-narinkka-1'
export const atNarinkka=(id?:string)=>id===kamppiD||id===nightId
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
export const eastV=26.20656, eastHead=-53.234
export const gekkoCove={u:eastHead-1.42,v:eastV,rx:2.18,rz:1.68}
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
  point:[-659.3271557681882,eastLevel,31.880993210246487],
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
  [-40.68,37.28],[-45.1,34.65],[-49.23,31.75],[-49.55,eastV],
]
export const eastHall:readonly XZ[]=[
  [0,eastVestibule-2.38],[0,eastVestibule+2.38],[-8.0,44.22],[-34.25,44.32],
  [-38.95,44.04],[-41.2,40.23],[-46.78,36.17],[-50,35.88],[-65.25,35.88],
  [-67.2,32.42],[-67.2,16.91],[-54,16.91],[-54,10.05],[-46.71,10.05],
  [-46.71,29.48],[-44.46,30.93],[-42.28,32.1],[-39.45,33.52],[-37.30,34.82],[-34.14,36.49],[-8.08,37.90],
]
export function gekkoWidth(d:number,thickness=0){
  const height=eastLevel-eastHeight(d)
  return (eastHalf+thickness)*Math.sqrt(Math.max(0,1-(height/(3.44+thickness))**2))
}
const edge:XZ[]=[]
for(let d=0;gekkoWidth(d)>0;d+=.14)edge.push([eastHead-d,gekkoWidth(d)])
export const gekkoWell:XZ[]=[...edge.map(([u,r]):XZ=>[u,eastV-r]),...edge.reverse().map(([u,r]):XZ=>[u,eastV+r])]
export const terminalBend=-48.7
export const terminalV=(u:number)=>eastV+(13.19-eastV)*Math.max(0,u-terminalBend)/(16.95-terminalBend)
export const kamppiKStair={start:-46.392,end:-33.184,centre:terminalV(-46.71),halfWidth:2.17,
  deck:historicKamppiLevels.K+(eastLevel-historicKamppiLevels.E)} as const

export function inEastHall(u:number,v:number){
  if(u<eastHead&&Math.abs(v-eastV)<gekkoWidth(eastHead-u,.24))return false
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
