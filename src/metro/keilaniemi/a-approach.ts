import {KEILA_A,KEILA_F,KEILANIEMI,keilaShells,slide,type XZ} from './geometry.js'
import type {Tile} from '../../core/spatial.js'
import {crossedStreetPortal,type StreetThreshold} from '../access/street-portal.js'
import type {Point,Station} from '../stations/frame.js'

// Read from OSM n4107557023/w489569062 on the south pavilion and the exact
// packed city. 6.72 is the existing fitted simulator level, not a surveyed
// door height; the compiled pavement at the mapped X/Z is +6.736 m.
const raw:Point=[-6501.327,6.72,-581.251]
const pavement=[-6495.026,-581.502] as const
const pathBearing=Math.atan2(pavement[0]-raw[0],raw[2]-pavement[1])
export const keilaATestedCity='8e65766c25c7d3fd07bb1ece2af05d1f5ee5e4807c45da8d596291ed87e8ff9f'
export const keilaAThreshold:StreetThreshold={point:raw,outward:keilaShells[KEILA_A]!.outward,halfWidth:1.17}
export const keilaAPavement={x:pavement[0],z:pavement[1],bearing:pathBearing+Math.PI}
export function localKeilaAApproach({hostname,search}:Pick<Location,'hostname'|'search'>){
  const flags=new URLSearchParams(search)
  return ['localhost','127.0.0.1','[::1]'].includes(hostname)&&flags.has('qa')&&flags.has('keilaniemi-a-street')
}
export function keilaAFits(stations:readonly Station[]){
  const s=stations.find(s=>s.id===KEILANIEMI),e=s?.entrances.find(e=>e.id===KEILA_A)
  return stations.length===16&&s?.entrances.length===4&&!!e&&e.label==='A'&&e.x===-6501&&e.y===6.72&&e.z===-580&&
    s.entrances.some(f=>f.id===KEILA_F&&f.label==='F'&&f.landing.every((p,i)=>p===e.landing[i]))
}
export function keilaACrossed(from:Point,to:Point){
  return crossedStreetPortal(keilaAThreshold,from,to,true)
}

// The reviewed door sits above this thin ordinary terrain sheet. Clip
// only raised terrain poking through the existing inside slab; keep the
// outside paving, tile heights, collision data and all other doors intact.
export function keilaAVestibuleCut(x?:number,z?:number,size=0){
  if(x!==undefined&&z!==undefined&&(x> -6499||x+size< -6513||z> -579||z+size< -590))return ''
  const a=keilaAThreshold.outward, sin=Math.sin(a).toFixed(8), cos=Math.cos(a).toFixed(8)
  return `{vec2 k=worldPos.xz-vec2(-6501.327,-581.251);
    float v=dot(k,vec2(${sin},${(-Math.cos(a)).toFixed(8)}));
    float u=dot(k,vec2(${cos},${sin}));
    if(v<-.035&&v> -11.20&&abs(u)<2.26&&worldPos.y>6.745&&worldPos.y<7.22)discard;}`
}

// The artwork already has a door, but the original, otherwise useful
// wall polygon places its continuous shoulder across A. Only replace its
// exact tip with a concave notch between the modeled jambs. Ground keeps
// its normal 32 cm capsule, ordinary paving and unrelated building walls.
export function fitKeilaAWallTile<T extends Pick<Tile,'key'|'walls'>>(tile:T):T{
  const shell=keilaShells[KEILA_A]!,i=tile.walls?.findIndex(([id])=>id===shell.building)??-1
  if(i<0){if(tile.key==='-34_-4')throw Error('Missing reviewed Keilaniemi A wall');return tile}
  const walls=tile.walls!,rings=walls[i][1],ring=rings[0]
  if(rings.length!==1||ring.length!==shell.ring.length||ring.some(([x,z],k)=>x!==shell.ring[k][0]||z!==shell.ring[k][1]))
    throw Error('The reviewed Keilaniemi A wall changed')
  const a=keilaAThreshold.outward,centre:[number,number]=[raw[0],raw[2]]
  const across=([x,z]:XZ)=>(x-centre[0])*Math.cos(a)+(z-centre[1])*Math.sin(a)
  const tip=ring[4],left=ring[3],right=ring[5],w=shell.width,depth=-1.85
  function edgeAt(p:XZ,u:number):XZ{
    const t=(u-across(tip))/(across(p)-across(tip))
    return [tip[0]+t*(p[0]-tip[0]),tip[1]+t*(p[1]-tip[1])]
  }
  const aperture=[...ring.slice(0,4),edgeAt(left,-w),slide(centre,a,depth,-w),
    slide(centre,a,depth,w),edgeAt(right,w),...ring.slice(5)]
  return {...tile,walls:walls.map((r,k)=>k===i?[shell.building,[aperture]]:r)}
}
