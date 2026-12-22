import {KEILA_B,KEILA_G,KEILANIEMI,keilaShells,slide,type XZ} from './geometry.js'
import type {Tile} from '../../../town/ground/spatial.js'
import {type StreetThreshold} from '../../parts/access/street-portal.js'
import type {Point,Station} from '../../parts/platforms/frame.js'
import {keilaATestedCity} from './a-approach.js'

const shell=keilaShells[KEILA_G]!
const lip:Point=[-6390.143,5.37,-741.960] // n4107581091; fitted sill, original paving +5.36017 m.
const outerA=shell.ring[2],outerB=shell.ring[3] // only the straight G jamb face of bw408848206.
const yaw=Math.atan2(outerB[1]-outerA[1],outerB[0]-outerA[0])
const centre:XZ=[lip[0],lip[2]]
export const keilaGThreshold:StreetThreshold={point:lip,outward:yaw,halfWidth:shell.width}
export function keilaGFits(stations:readonly Station[],manifest:string|undefined){
  const s=stations.find(s=>s.id===KEILANIEMI),e=s?.entrances.find(e=>e.id===KEILA_G)
  return manifest===keilaATestedCity&&stations.length===16&&s?.entrances.length===4&&
    e?.label==='G'&&e.x===-6389&&e.y===5.37&&e.z===-742&&
    s.entrances.some(b=>b.id===KEILA_B&&b.label==='B'&&b.landing.every((p,i)=>p===e.landing[i]))
}
export function fitKeilaGWallTile<T extends Pick<Tile,'key'|'walls'>>(tile:T):T{
  const walls=tile.walls,i=walls?.findIndex(([id])=>id===shell.building)??-1
  if(i<0){if(tile.key==='-34_-4')throw Error('Missing reviewed Keilaniemi G wall');return tile}
  const rings=walls![i][1],ring=rings[0]
  if(rings.length!==1||ring.length!==shell.ring.length||ring.some(([x,z],k)=>x!==shell.ring[k][0]||z!==shell.ring[k][1]))
    throw Error('The reviewed Keilaniemi G wall changed')
  const across=([x,z]:XZ)=>(x-centre[0])*Math.cos(yaw)+(z-centre[1])*Math.sin(yaw)
  const [a,b]=[across(outerA),across(outerB)],w=shell.width
  const edge=(u:number):XZ=>{
    const t=(u-a)/(b-a)
    if(t<=0||t>=1)throw Error('Reviewed G aperture no longer fits the face')
    return [outerA[0]+t*(outerB[0]-outerA[0]),outerA[1]+t*(outerB[1]-outerA[1])]
  }
  const aperture=[...ring.slice(0,3),edge(-w),slide(centre,yaw,-1.7,-w),
    slide(centre,yaw,-1.7,w),edge(w),...ring.slice(3)]
  return {...tile,walls:walls!.map((wall,k)=>k===i?[shell.building,[aperture]]:wall)}
}

/**
 * The pavilion's decorative ground mesh used to span the exact first stair.
 * Keep the vestibule and both sides of the slab, not a false shelf at the
 * original y-level above the treads. Coordinates are across/outdoor-positive.
 */
export function keilaGSlabSections(footprint:readonly XZ[],strip=1.70,firstRiser=-1.55,lift?:readonly [number,number]){
  const clip=(poly:readonly XZ[],axis:0|1,edge:number,sign:1|-1)=>{
    const out:XZ[]=[]
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length]
      const sa=sign*(a[axis]-edge),sb=sign*(b[axis]-edge)
      if(sa>=0)out.push(a)
      if((sa>0&&sb<0)||(sa<0&&sb>0)){
        const t=sa/(sa-sb)
        out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])
      }
    }
    return out
  }
  const interior=clip(footprint,1,firstRiser,-1)
  const sides=[clip(interior,0,-strip,-1),clip(interior,0,strip,1)]
  const vestibule=clip(footprint,1,firstRiser,1)
  if(lift===undefined)return [vestibule,...sides].filter(r=>r.length>=3)
  const sections=sides.flatMap(poly=>{
    const sill=firstRiser-2,front=clip(poly,1,sill,1)
    return [clip(poly,1,sill,-1),clip(front,0,lift[0],-1),clip(front,0,lift[1],1)]
  })
  return [vestibule,...sections]
    .filter(r=>r.length>=3)
}
