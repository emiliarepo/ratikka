import {record} from '../../../core/rc.js'
import {crossingRows,rows,vertex} from '../../bridges/raised/packed.js'

type Place={x:number,y:number,z:number}
type Corner=readonly [x:number,y:number,z:number]
interface Band {x0:number,x1:number,z0:number,z1:number,corners:Corner[]}

// The slab is 15 cm thick, and the wire hangs just below it.
const drop=.23,climb=.045,flat=5,reach=50,free=5.5

/** Where a railway crosses above a tram tunnel, the compiler lowers its roof. The tram's wire follows. */
export function lowRoofs(paths:unknown){
  const bands:Band[]=[]
  for(const d of crossingRows(paths)){
    if(!record(d)||typeof d.way!=='string'||!d.way.endsWith('/tracks'))continue
    const corners=new Map<string,Corner>()
    if(!rows(d.faces,Array.isArray))throw new Error('Bad RC lowered roof')
    for(const [,,face] of d.faces)if(Array.isArray(face))for(let i=0;i<face.length;i+=3){
      const corner:unknown=face.slice(i,i+3)
      if(!vertex(corner))throw new Error('Bad RC lowered roof')
      corners.set(corner.join(),[corner[0],corner[1],corner[2]])
    }
    const list=[...corners.values()],xs=list.map(p=>p[0]),zs=list.map(p=>p[2])
    if(list.length)bands.push({x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs),corners:list})
  }
  // Other streets can pass over the same railway on a bridge.
  const near=(p:Place,by:number)=>bands.filter(b=>p.x>b.x0-by&&p.x<b.x1+by&&p.z>b.z0-by&&p.z<b.z1+by&&b.corners[0][1]>p.y+2)
  return {
    /** Suspension wires and masts need more room than the roof leaves. */
    covered:(p:Place)=>near(p,10).some(b=>b.corners.some(c=>Math.hypot(c[0]-p.x,c[2]-p.z)<10)),
    contactHeight(p:Place){
      let h=free
      for(const b of near(p,reach))for(const [x,y,z] of b.corners)
        h=Math.min(h,y-drop-p.y+climb*Math.max(0,Math.hypot(x-p.x,z-p.z)-flat))
      return h
    }
  }
}
