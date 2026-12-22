import {KEILA_A,KEILA_F,KEILANIEMI,keilaShells,slide,type XZ} from './geometry.js'
import type {Tile} from '../../../town/ground/spatial.js'
import {type StreetThreshold} from '../../parts/access/street-portal.js'
import type {Point,Station} from '../../parts/platforms/frame.js'
import {keilaATestedCity} from './a-approach.js'

const shell=keilaShells[KEILA_F]!
const [outerA,outerB]=[shell.ring[4],shell.ring[5]]
const yaw=Math.atan2(outerB[1]-outerA[1],outerB[0]-outerA[0])
// Real Keilasatama cabinet, OSM n4107580278: align the millimetric plan
// offset with the retained straight face. +6.33 is a fit to original setts,
// not an independently surveyed station elevation.
const c:XZ=[-6492.6019,-493.0870]
const u=((c[0]-outerA[0])*Math.cos(yaw)+(c[1]-outerA[1])*Math.sin(yaw))
const centre=slide(outerA,yaw,0,u)
const lip:Point=[centre[0],6.33,centre[1]]
export const keilaFThreshold:StreetThreshold={point:lip,outward:yaw,halfWidth:shell.width}
export function keilaFFits(stations:readonly Station[],manifest:string|undefined){
  const s=stations.find(s=>s.id===KEILANIEMI),e=s?.entrances.find(e=>e.id===KEILA_F)
  return manifest===keilaATestedCity&&stations.length===16&&s?.entrances.length===4&&
    e?.label==='F'&&e.x===-6492&&e.y===6.33&&e.z===-492&&
    s.entrances.some(a=>a.id===KEILA_A&&a.label==='A'&&a.landing.every((p,i)=>p===e.landing[i]))
}

export function fitKeilaFWallTile<T extends Pick<Tile,'key'|'walls'>>(tile:T):T{
  if(tile.key!=='-34_-3')return tile
  const walls=tile.walls,i=walls?.findIndex(([id])=>id===shell.building)??-1
  if(i<0)throw Error('Missing reviewed Keilaniemi F wall')
  const rings=walls![i][1],ring=rings[0]
  if(rings.length!==1||ring.length!==shell.ring.length||ring.some(([x,z],k)=>x!==shell.ring[k][0]||z!==shell.ring[k][1]))
    throw Error('The reviewed Keilaniemi F wall changed')
  const w=shell.width,faceLength=Math.hypot(outerB[0]-outerA[0],outerB[1]-outerA[1])
  if(u-w<=0||u+w>=faceLength)throw Error('The reviewed F aperture no longer fits the face')
  const aperture=[...ring.slice(0,5),slide(centre,yaw,0,-w),slide(centre,yaw,-1.7,-w),
    slide(centre,yaw,-1.7,w),slide(centre,yaw,0,w),...ring.slice(5)]
  return {...tile,walls:walls!.map((wall,k)=>k===i?[shell.building,[aperture]]:wall)}
}
