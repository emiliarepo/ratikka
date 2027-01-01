import {ShapeUtils,Vector2} from 'three'
import {lerp3,type Batch,type Point} from '../../render/mesh.js'
import {initialLevel} from '../../render/levels.js'
import {heightOn} from './platform-ground.js'
import type {StationBatch} from './station-batch.js'

/** The sides of a platform where trains stop. */
export type Side='north'|'south'|'both'
type Bands=readonly (readonly [near:number,far:number,colour:number])[]
/** From the edge inwards, in metres: white blocks, a dark band, the yellow line and the guide strip. */
const bands:Bands=[[0,.8,0xbcb8ad],[.8,1.15,0x55575a],[1.15,1.27,0xe0ab38],[2.05,2.35,0x8d8f90]]
/** Above the paving, so that the bands do not flicker. */
const LIFT=.012
/** Longer pieces than this would sink into a crease of the paving. */
const PIECE=1
/** Middle, half the width and height of the ribs that a stick finds, in metres. Only Ultra shows them. */
const RIBS={every:.075,half:.016,high:.006}

/** Paint the bands of the new platforms along the track. `points` go round the platform and end where they begin.
 * Name the sides, or tell which points start a piece beside a track. */
export function edgeBands(points:readonly Point[],side:Side|((i:number)=>boolean),height:(x:number,z:number)=>number|undefined,m:Batch,paint:Bands=bands){
  let area=0
  for(let i=1;i<points.length;i++)area+=points[i-1][0]*points[i][2]-points[i][0]*points[i-1][2]
  const turn=Math.sign(area)
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz)
    // Out of the platform. The ends of a platform look east and west.
    const u=turn*dz/l,v=-turn*dx/l
    if(typeof side==='function'?!side(i-1):l<1.5||Math.abs(v)<.8||side!=='both'&&(side==='north')!==(v<0))continue
    const n=Math.ceil(l/PIECE),at=(i:number,d:number):Point=>{
      const [x,y,z]=lerp3(a,b,i/n),e=x-d*u,s=z-d*v
      return [e,(height(e,s)??y)+LIFT,s]
    }
    for(let i=0;i<n;i++)for(const [near,far,colour] of paint){
      m.quad(at(i,near),at(i+1,near),at(i+1,far),at(i,far),colour)
      // The guide strip, inside of the line.
      if(initialLevel.passes!==3||near<1.7||far-near>.4)continue
      const up=([x,y,z]:Point):Point=>[x,y+RIBS.high,z]
      for(let d=near+.04;d<far;d+=RIBS.every){
        const p=at(i,d-RIBS.half),q=at(i+1,d-RIBS.half),r=at(i+1,d+RIBS.half),s=at(i,d+RIBS.half)
        m.quad(up(p),up(q),up(r),up(s),0xc9c6bd)
        m.quad(p,q,up(q),up(p),0x77756f)
        m.quad(up(s),up(r),r,s,0x77756f)
      }
    }
  }
}

/** Paint the edges of a platform where trains stop. */
export function trackBands({points,faces,plain}:{points:Point[],faces?:number[][],plain?:readonly number[]},m:Batch,paint:Bands){
  const rim=points.slice(0,-1),top=heightOn(rim,faces??ShapeUtils.triangulateShape(rim.map(([x,,z])=>new Vector2(x,z)),[]))
  edgeBands(points,i=>!plain?.includes(i),top,m,paint)
}

const POST=2.5,HIGH=1.25,black=0x1f2326
/** A mesh fence between two tracks, or where a platform ends above the ground. */
export function trackFence([a,b]:readonly [Point,Point],m:StationBatch,glass:Batch,colour=black){
  const n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[2]-a[2])/POST)),up=([x,y,z]:Point,h:number):Point=>[x,y+h,z]
  for(let i=0;i<=n;i++){
    const p=lerp3(a,b,i/n)
    m.beam(up(p,-.3),up(p,HIGH),.06,.06,colour)
  }
  for(const h of [.15,HIGH-.05])m.solid.beam(up(a,h),up(b,h),.04,.05,colour)
  glass.quad(up(a,.15),up(b,.15),up(b,HIGH-.05),up(a,HIGH-.05),colour===black?0x11151a:colour)
}

/** Whether a place lies on a platform or within some metres of it. */
export function platformsBeside(islands:readonly {points:readonly Point[]}[]){
  const rims=islands.map(({points})=>({points,x0:Math.min(...points.map(p=>p[0])),x1:Math.max(...points.map(p=>p[0])),z0:Math.min(...points.map(p=>p[2])),z1:Math.max(...points.map(p=>p[2]))}))
  return (x:number,z:number,reach:number)=>rims.some(({points,x0,x1,z0,z1})=>{
    if(x<x0-reach||x>x1+reach||z<z0-reach||z>z1+reach)return false
    let inside=false
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)))
      if(Math.hypot(a[0]+dx*t-x,a[2]+dz*t-z)<reach)return true
      if(a[2]>z!==b[2]>z&&x<a[0]+(z-a[2])*dx/dz)inside=!inside
    }
    return inside
  })
}
