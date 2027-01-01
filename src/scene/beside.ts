import type {Route} from '../core/route.js'

type Place=Readonly<{x:number;z:number}>
interface Door {readonly station:string;readonly threshold:{readonly point:readonly [number,number,number]}}

/** Metres from the line, or from the eye, within which a phone builds a Metro station. Nobody gets to its doors in less than a minute
 * then, also on a city bike. Tiles come from 235 m ahead and can be 270 m across,
 * and a station shows from `PHONE.reach` in `nearby.ts`. */
export const BESIDE=650
/** Metres around a tile within which a station can change its ground. `tests/late-stations.test.mts` measures the built ones. */
export const AROUND_TILE=220
const STRIDE=40

const near=({threshold:{point:[x,,z]}}:Door,p:Place,reach:number)=>(x-p.x)**2+(z-p.z)**2<reach**2

/** The stations with a street door beside a tram line, which has the same streets in both directions. */
export function stationsBeside(key:string,routes:Readonly<Record<string,Pick<Route,'length'|'pose'>>>,doors:readonly Door[]):Set<string>{
  const found=new Set<string>(),line=key.replace(/-[01]$/,'')
  for(const route of [routes[line+'-0'],routes[line+'-1']]){
    if(!route)continue
    for(let s=0;s<route.length+STRIDE;s+=STRIDE){
      const p=route.pose(Math.min(s,route.length))
      for(const door of doors)if(!found.has(door.station)&&near(door,p,BESIDE))found.add(door.station)
    }
  }
  return found
}

/** The stations with a door within reach, the nearest first. */
export function stationsWithin(at:Place,reach:number,doors:readonly Door[]):string[]{
  const far=new Map<string,number>()
  for(const {station,threshold:{point:[x,,z]}} of doors){
    const d=Math.hypot(x-at.x,z-at.z)
    if(d<Math.min(reach,far.get(station)??Infinity))far.set(station,d)
  }
  return [...far].sort((a,b)=>a[1]-b[1]).map(([station])=>station)
}

/** The stations whose doors stand in a tile or close to it. */
export const stationsAt=({x,z}:Place,size:number,doors:readonly Door[]):Set<string>=>new Set(doors.filter(({threshold:{point:[a,,b]}})=>
  a>x-AROUND_TILE&&a<x+size+AROUND_TILE&&b>z-AROUND_TILE&&b<z+size+AROUND_TILE).map(d=>d.station))
