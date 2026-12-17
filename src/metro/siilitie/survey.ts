import type {Point} from '../stations/frame.js'

export const SIILITIE='1000110'
export const SIILI_BUILDING='b755883'
export const SIILI_A='n2118430349'
export const SIILI_B='n13070295133'

// ETRS GK25 game coordinates. X grows eastward along the island, Z towards
// the Itäväylä screen. Datum is set by the selected rail/test data, not this frame.
const east=[5472.82421,-3994.46243] as const
const west=[5399.68039,-3877.59429] as const
export const islandLength=Math.hypot(east[0]-west[0],east[1]-west[1])
const tx=(east[0]-west[0])/islandLength,tz=(east[1]-west[1])/islandLength
export const siiliBearing=Math.atan2(tx,-tz)
export const siiliWorld=([x,y,z]:Point):Point=>[east[0]+x*tx-z*tz,y,east[1]+x*tz+z*tx]
export function siiliLocal([x,y,z]:Point):Point{
  const a=x-east[0],b=z-east[1]
  return [a*tx+b*tz,y,-a*tz+b*tx]
}

export function siiliLevels(platform:number,a:number,b:number){
  return {platform,a,b,rise:platform-a,top:platform+3.46}
}
// Not packed levels: the 2011 +12.950 hall and plausible local-datum
// conversion +.305, corroborated for form but not a certified survey.
export const siiliStudyLevels=siiliLevels(13.255,6.11,6.09)
export type SiiliLevels=ReturnType<typeof siiliLevels>
export const siiliThresholds={
  a:{s:47.431088,z:1.428489,glazedPlane:45.97,outside:54.565508},
  b:{s:9.238072,z:-1.268156,lift:8.947917,walkFrom:10.45},
} as const

// Current HSL +1 ticket hall after A's three climbs. These are OSM
// steps with separate conveying tags, not three guessed entrances.
export const siiliMainBank={
  lower:41.696,upper:29.824,centre:1.146,pitch:1.08,
  lanes:[2.226,1.146,.066],inbound:2,
} as const
export const siiliUpper={
  end:30.09,join:0,negative:-2.42,positive:3.26,
  shaft:{s:8.95,z:-1.28,length:1.72,width:1.89},
  kiosk:{s:11.42,z:-1.3,length:1.45,width:1.94},
} as const
export function siiliEdges(x:number){
  // OSM outlines taper near the west end of the island. Packed rail sweeps
  // can supply tighter final edges later; keep both boarding sides explicit.
  const t=Math.max(0,Math.min(1,-x/islandLength))
  return {min:-2.41983-.03922*t,max:2.66939-.06085*t}
}
