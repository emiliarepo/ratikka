import type {Point} from '../../parts/platforms/frame.js'
import {islandLength,siiliLocal,siiliWorld,siiliThresholds,siiliMainBank,siiliStudyLevels,type SiiliLevels} from './survey.js'

const A_LEFT=-2.0338,A_RIGHT=4.326
const B_LEFT=-8.81,B_RIGHT=10.1
export const aVestibule={start:siiliMainBank.lower,end:49.1,left:A_LEFT,right:A_RIGHT} as const
export const aWings={start:aVestibule.start,end:47.35,left:-8.91,right:10.54} as const
const aStreet=[[A_LEFT,6.383],[-1.34,6.250],[-.60,6.061],[.10,5.929],[.80,5.899],
  [1.43,5.870],[2.10,5.864],[2.80,5.844],[3.54,5.962],[A_RIGHT,6.216]] as const
export const aApronLines=aStreet.map(pair=>pair[0])
// Transfer from the actual vestibule threshold to the recorded dry street
// on the same axis. Outside the sill the paving follows the cross-fall.
export function siiliSillY(x:number,z:number,levels:SiiliLevels){
  const u=siiliThresholds.a.s
  const p=clamp((x-u)/(aVestibule.end-u),0,1)
  if(!p)return levels.a
  const d=clamp(z,A_LEFT,A_RIGHT)
  let i=1
  while(i<aStreet.length-1&&d>aStreet[i][0])i++
  const [a,y]=aStreet[i-1],[b,v]=aStreet[i]
  return levels.a+p*(y+(v-y)*(d-a)/(b-a)-levels.a+.013)
}
export const bApron={start:8.63,end:27.7,left:B_LEFT,right:B_RIGHT} as const
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(v,b))

/** Blend toward the archive's elevated upper apron instead of flattening the bus stop. */
export function siiliApronY(x:number,z:number,levels:SiiliLevels){
  const progress=clamp(x-siiliThresholds.b.walkFrom,0,bApron.end-siiliThresholds.b.walkFrom)
  const span=1-.74*Math.min(1,Math.abs(z-siiliThresholds.b.z)/10)
  const t=clamp((z-3)/(B_RIGHT-3),0,1)
  const street=5.9-.032*Math.max(0,x-24)
  return (levels.b+.023*progress*span)*(1-t)+street*t
}
// A safe public connector uses only the authored, visible floors; the
// unmodelled surrounding slope retains the packed height and wall semantics.
export function siiliPublicFloor(pos:Point,levels:SiiliLevels){
  const [x,,z]=siiliLocal(pos)
  const a=x>=aVestibule.start&&x<=aVestibule.end&&z>=aVestibule.left&&z<=aVestibule.right
  if(a)return siiliSillY(x,z,levels)
  if(x>=aWings.start&&x<=aWings.end&&z>=aVestibule.right&&z<=aWings.right)return levels.a
  const b=x>=siiliThresholds.b.s&&x<=bApron.end&&z>=bApron.left&&z<=bApron.right
  if(b)return siiliApronY(x,z,levels)
}
type Terrain={x:number;z:number;h:Int16Array}

// Keep the original ground material and surrounding terrain. Lower only
// ground triangles above the authored floors, on their 1 m world grid.
// Sampling a common world coordinate gives exactly the same boundary
// vertex whichever adjacent tile supplied it.
export function siiliApronTile<T extends Terrain>(tile:T,levels:SiiliLevels=siiliStudyLevels):T{
  const Size=192,n=Size+1,{x,z,h}=tile
  const {a,b}=siiliThresholds
  const [cx,,cz]=siiliWorld([(a.s+b.s)/2,0,1.3])
  if(x>cx+43||x+Size<cx-43||z>cz+48||z+Size<cz-48||h.length!==n*n)return tile
  const local=(u:number,v:number)=>siiliLocal([x+u,0,z+v])
  const bounds=[local(0,0),local(Size,0),local(0,Size),local(Size,Size)]
  if(bounds.every(p=>p[0]<bApron.start)||bounds.every(p=>p[0]>aVestibule.end)||
      bounds.every(p=>p[2]<aWings.left)||bounds.every(p=>p[2]>aWings.right))return tile
  let next:Int16Array|undefined
  function taper(d:number){
    const t=clamp(d/1.26,0,1)
    return t*t*(3-2*t)
  }
  for(let j=0;j<=Size;j++)for(let i=0;i<=Size;i++){
    const [s,,d]=local(i,j)
    const inside=Math.min(.98,Math.max(0,(47.36-s)*.82))
    const wing=s>aWings.start-.9&&s<aWings.end+.4&&d>aWings.left&&d<aWings.right
    const aEdge=wing?1.26:Math.min(s-(aVestibule.start-3.74),aVestibule.end-s,d-A_LEFT+inside,A_RIGHT+inside-d)
    const liftEdge=Math.min(s-bApron.start,b.walkFrom+.81-s,.894-Math.abs(d-b.z))
    // The metre grid interpolates across the wall footings into the bike shelter.
    const underShelter=s>b.walkFrom-1&&s<bApron.end+1&&d>B_LEFT&&d<8.28&&
      (s>b.walkFrom||Math.abs(d-b.z)>1.9)
    const bEdge=underShelter?1.26:Math.min(s-b.walkFrom,bApron.end-s,d-B_LEFT,B_RIGHT-d)
    if(aEdge<=0&&bEdge<=0&&liftEdge<=0)continue
    const n0=h[i+j*n], aFloor=siiliSillY(s,d,levels), bFloor=siiliApronY(s,d,levels)
    const lower=(floor:number,edge:number)=>Math.round(n0-Math.max(0,n0-(floor-.19)*100)*taper(edge))
    const y=Math.min(lower(aFloor,aEdge),lower(bFloor,Math.max(bEdge,liftEdge)))
    if(y===n0)continue
    if(!next)next=new Int16Array(h)
    next[i+j*n]=y
  }
  return next?{...tile,h:next}:tile
}

export function siiliTerrainTile<T extends Terrain>(tile:T,levels:SiiliLevels=siiliStudyLevels):T{
  const fit=siiliApronTile(tile,levels)
  const {x,z,h}=fit
  const [cx,,cz]=siiliWorld([-islandLength/2,0,0])
  if(cx<x||cx>=x+192||cz<z||cz>=z+192||h.length!==193*193)return fit
  // Rail heads sit 1.10 m below the deck, ballast another 14 cm below the heads.
  const bed=Math.floor((levels.platform-1.10-.14-.05)*100)
  let next:Int16Array|undefined
  for(let i=0;i<h.length;i++){
    if(h[i]<=bed)continue
    const [s,,d]=siiliLocal([x+i%193,0,z+Math.floor(i/193)])
    const edge=Math.min(s+islandLength+2,-s,Math.abs(d)-.81,d+9.84,8.9-d)
    if(edge<=0)continue
    if(!next)next=fit===tile?h.slice():h
    next[i]=Math.round(h[i]-(h[i]-bed)*Math.min(1,edge/1.26))
  }
  return next?{...fit,h:next}:fit
}
