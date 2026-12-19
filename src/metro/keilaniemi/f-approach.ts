import {KEILA_A,KEILA_F,KEILANIEMI,keilaShells,slide,type XZ} from './geometry.js'
import type {Tile} from '../../core/spatial.js'
import {crossedStreetPortal,type StreetThreshold} from '../access/street-portal.js'
import type {Point,Station} from '../stations/frame.js'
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
const foot:XZ=[-6490.8649,-491.22406] // original setts on the signed F footway w489569063
export const keilaFThreshold:StreetThreshold={point:lip,outward:yaw,halfWidth:shell.width}
export const keilaFPavement={x:foot[0],z:foot[1],bearing:Math.atan2(lip[0]-foot[0],foot[1]-lip[2])}
export const keilaFCrossed=(from:Point,to:Point)=>crossedStreetPortal(keilaFThreshold,from,to,true)
export function localKeilaFApproach({hostname,search}:Pick<Location,'hostname'|'search'>){
  const flags=new URLSearchParams(search)
  return ['localhost','127.0.0.1','[::1]'].includes(hostname)&&flags.has('qa')&&flags.has('keilaniemi-f-street')
}
export function keilaFFits(stations:readonly Station[],manifest:string|undefined){
  const s=stations.find(s=>s.id===KEILANIEMI),e=s?.entrances.find(e=>e.id===KEILA_F)
  return manifest===keilaATestedCity&&stations.length===16&&s?.entrances.length===4&&
    e?.label==='F'&&e.x===-6492&&e.y===6.33&&e.z===-492&&
    s.entrances.some(a=>a.id===KEILA_A&&a.label==='A'&&a.landing.every((p,i)=>p===e.landing[i]))
}

// Stage contact and Metro admission must consume the very same selection.
// The generic StreetPortal QA admission is a separate subsystem; using it as
// a second F flag can draw a mouth without installing its physical opening.
export function reviewedKeilaFStation(location:Pick<Location,'hostname'|'search'>,stations:readonly Station[],manifest:string|undefined,signedOwner?:Station){
  if(!keilaFFits(stations,manifest))return
  const station=stations.find(s=>s.id===KEILANIEMI)
  // Ordinary nonpublic packages can nominate only their exact original
  // station object after all scoped raw assets and all corridor mates fit.
  const signedLocal=!!signedOwner&&signedOwner===station&&location.hostname==='127.0.0.1'&&!location.search
  return signedLocal||localKeilaFApproach(location)?station:undefined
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

// Render only: remove the outside cap directly above the existing first runs
// and keep adjacent setts, other cabinet walls and all physical terrain.
export function keilaFTerrainCut(x?:number,z?:number,size=0){
  if(x!==undefined&&z!==undefined&&(x> -6488||x+size< -6500||z> -491||z+size< -504))return ''
  const ring=shell.ring.map(([a,b]):XZ=>[a-centre[0],b-centre[1]])
  const sign=ring.reduce((v,p,i)=>{const q=ring[(i+1)%ring.length];return v+p[0]*q[1]-p[1]*q[0]},0)>0?1:-1
  const literal=(n:number)=>n.toFixed(8)
  const walls=ring.map(([a,b],i)=>{
    const q=ring[(i+1)%ring.length],dx=(q[0]-a)*sign,dz=(q[1]-b)*sign
    return `dot(kf-vec2(${literal(a)},${literal(b)}),vec2(${literal(-dz)},${literal(dx)}))>0.`
  }).join('&&')
  return `{vec2 kf=worldPos.xz-vec2(${literal(centre[0])},${literal(centre[1])});
    float along=dot(kf,vec2(${literal(Math.sin(yaw))},${literal(-Math.cos(yaw))})),
      lateral=dot(kf,vec2(${literal(Math.cos(yaw))},${literal(Math.sin(yaw))}));
    float halfMouth=mix(1.24,1.70,clamp(-along/1.55,0.,1.));
    if(along<-.035&&abs(lateral)<halfMouth&&worldPos.y>5.26&&worldPos.y<6.92&&${walls})discard;}`
}
