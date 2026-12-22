import type {Entrance,Point} from '../../parts/platforms/frame.js'

export type WestExit='D'|'E'

// Local u runs towards Finnoo and v towards the north side of the island.
// Origin is the mapped crossway 5396172665. See docs/metro-stations-west.md.
const c=Math.cos(Math.PI/8),s=Math.sin(Math.PI/8)
export function westWorld([u,y,v]:Point):Point{
  return [-11544.699-c*u-s*v,y,1131.155+s*u-c*v]
}
// Skewed edge of the packed island in the western hall frame.
export const westEdge=(v:number)=>1.69810+(v+7.85229)*(2.89446-1.69810)/(7.37311+7.85229)
export const westLevels=[-20,-10.48,.28,8.6] as const
const [platform,turn,hall,street]=westLevels
const landing=westWorld([0,platform,0])
const doors={
  D:{id:'n7896284964',door:[-11659.147,8.67147,1152.559],outside:[-11665.221,8.68358,1155.042]},
  E:{id:'n7883434396',door:[-11650.229,8.50687,1162.444],outside:[-11649.058,8.44538,1165.468]},
} satisfies Record<WestExit,{id:string;door:Point;outside:Point}>
const heading=(a:Point,b:Point)=>Math.atan2(b[0]-a[0],a[2]-b[2])
export const westDoors=(['D','E'] as const).map(label=>{
  const {id,door,outside}=doors[label], [x,y,z]=door
  const entrance:Entrance={id,label,x,y,z,landing}
  return {entrance,point:{station:'2000106',entrance:id,label,x:outside[0],y:outside[1],z:outside[2],
    bearing:heading(door,outside),key:'15-0'}}
})

// The mapped axis is the centre tread. The walk follows the divider
// between the opposing lanes, leaving the third ascending lane to its north.
export const westBanks=[
  {from:6.16,to:27.94,v:-3.04,low:platform,high:turn},
  {from:39.09,to:63.52,v:24.19,low:turn,high:hall},
  {from:85.39,to:104.63,v:23.94,low:hall,high:street},
]
export const westLifts=[
  [{u:28.34,v:3.97},{u:28.39,v:1.31}],
  [{u:103.96,v:19},{u:103.95,v:16.62}],
] as const

// Clear spans at the hotel wall, continued through the outer frontage.
export const westMouths={
  D:{left:21.14,right:26.74,lip:113.93,end:118.27,grade:8.68,y:doors.D.door[1]},
  E:{left:107.1,right:111.85,lip:11.48,end:9,grade:8.46,y:doors.E.door[1]},
}
export function westPlan(x:number,z:number):[number,number]{
  const [a,,b]=westWorld([0,0,0])
  return [-(x-a)*c+(z-b)*s,-(x-a)*s-(z-b)*c]
}
