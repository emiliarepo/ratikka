import {record} from '../../../core/rc.js'
import {crossingRows,deckAxis,rows,vertex,type DeckAxis} from '../../bridges/raised/packed.js'

type Place={x:number,y:number,z:number}
type Corner=readonly [x:number,y:number,z:number]
interface Band {x0:number,x1:number,z0:number,z1:number,corners:Corner[]}

// The slab is 15 cm thick, and the wire hangs just below it.
const drop=.23,climb=.045,flat=5,reach=50,free=5.5
// Below a bridge the wire hangs this far under the slab. Its suspension needs more than `airy` over the rails.
const hang=.08,airy=7

/** A bridge that hangs low over the trams, with the height of its underside. */
function lowBridge({axis,outline}:DeckAxis,depth:number){
  const [x0,z0,u,v,length,a=0,b=a,rise=0]=axis
  const away=(x:number,z:number)=>{
    let best=Infinity,inside=false
    for(let i=0,j=outline.length-1;i<outline.length;j=i++){
      const [ax,az]=outline[j],[bx,bz]=outline[i],dx=bx-ax,dz=bz-az
      const t=Math.min(1,Math.max(0,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)))
      best=Math.min(best,Math.hypot(ax+dx*t-x,az+dz*t-z))
      if((az>z)!==(bz>z)&&x<ax+(z-az)/(bz-az)*(bx-ax))inside=!inside
    }
    return inside?0:best
  }
  const under=(x:number,z:number)=>{
    const t=Math.min(1,Math.max(0,((x-x0)*u+(z-z0)*v)/length))
    return a*(1-t)+b*t+4*t*(1-t)*rise-depth
  }
  return {x:x0+u*length/2,z:z0+v*length/2,size:Math.max(...outline.map(p=>Math.hypot(p[0]-x0-u*length/2,p[1]-z0-v*length/2))),away,under}
}

/** Where a railway crosses above a tram tunnel, the compiler lowers its roof. A bridge between low banks
 * hangs low too. The tram's wire follows. */
export function lowRoofs(paths:unknown){
  const bands:Band[]=[],bridges:ReturnType<typeof lowBridge>[]=[]
  for(const d of crossingRows(paths)){
    if(record(d)&&d.wire){
      if(!deckAxis(d)||typeof d.depth!=='number')throw new Error('Bad RC low bridge')
      bridges.push(lowBridge(d,d.depth))
    }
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
  // Other streets can pass over the same railway on a bridge. Every point of the wires asks, so nothing is made for an answer.
  const near=(b:Band,p:Place,by:number)=>p.x>b.x0-by&&p.x<b.x1+by&&p.z>b.z0-by&&p.z<b.z1+by&&b.corners[0][1]>p.y+2
  // Nearly every point is far from every bridge, and comparing one axis is quicker than measuring.
  const over=(b:ReturnType<typeof lowBridge>,p:Place,by:number)=>Math.abs(b.x-p.x)<b.size+by&&Math.hypot(b.x-p.x,b.z-p.z)<b.size+by&&b.under(p.x,p.z)>p.y+2
  return {
    /** Suspension wires and masts need more room than the roof leaves. */
    covered(p:Place){
      for(const b of bands)if(near(b,p,10))for(const c of b.corners)if(Math.hypot(c[0]-p.x,c[2]-p.z)<10)return true
      for(const b of bridges)if(over(b,p,10)&&b.under(p.x,p.z)<p.y+airy&&b.away(p.x,p.z)<10)return true
      return false
    },
    contactHeight(p:Place){
      let h=free
      for(const b of bands)if(near(b,p,reach))for(const c of b.corners)
        h=Math.min(h,c[1]-drop-p.y+climb*Math.max(0,Math.hypot(c[0]-p.x,c[2]-p.z)-flat))
      for(const b of bridges)if(over(b,p,reach))h=Math.min(h,b.under(p.x,p.z)-hang-p.y+climb*Math.max(0,b.away(p.x,p.z)-flat))
      return h
    }
  }
}
