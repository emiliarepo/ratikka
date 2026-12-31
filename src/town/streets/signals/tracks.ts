import {Points,type RouteData} from '../../../core/route.js'

/** Metres between two samples of a track. */
const STEP=1.5
/** How far past the edge of a tile a track still matters to it. */
const EDGE=16
/** Signals that trams really obey have their junction to themselves within this many metres. */
export const REAL=45

/** What belongs to the trams in and round a tile: tracks as rows of x, z and the way that trams run there, and the
 * signals that they obey as rows of x and z. `platforms` has places along the edges of the train platforms there, as rows of x and z. `decks` are the outlines of the bridges over it. */
export interface TramWays {tracks:Float32Array;heads:Float32Array;platforms?:Float32Array;decks?:readonly Outline[]}
type Outline=readonly (readonly [x:number,z:number])[]

export function trackFinder(routes:Readonly<Record<string,Pick<RouteData,'length'|'points'>>>,size:number,
  signals:readonly {x:number;z:number}[]=[],platforms:readonly {points:readonly (readonly number[])[]}[]=[],bridges:readonly {outline:Outline}[]=[]){
  const lines=Object.entries(routes).filter(([key])=>/^\d/.test(key)).map(([,{length,points}])=>{
    const all=Points.of(points)
    return {points:all,step:length/(all.length-1)}
  })
  const edges=Float32Array.from(platforms.flatMap(({points})=>points.slice(1).flatMap((b,i)=>{
    const a=points[i],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/STEP))
    return Array.from({length:n},(_,k)=>[a[0]+(b[0]-a[0])*k/n,a[2]+(b[2]-a[2])*k/n]).flat()
  })))
  const spans=bridges.map(({outline})=>{
    const xs=outline.map(p=>p[0]),zs=outline.map(p=>p[1])
    return {outline,west:Math.min(...xs),east:Math.max(...xs),north:Math.min(...zs),south:Math.max(...zs)}
  })
  return (x:number,z:number):TramWays=>{
    const rows:number[]=[],seen=new Set<string>(),reach=size/2+EDGE,cx=x+size/2,cz=z+size/2
    for(const {points,step} of lines){
      const next=Math.max(1,Math.round(STEP/step)),last=points.length-1-next
      for(let i=0;i<=last;){
        const px=points.x(i),pz=points.z(i),far=Math.max(Math.abs(px-cx),Math.abs(pz-cz))-reach
        // No track gets there sooner than in a straight line.
        if(far>0){i+=Math.max(next,Math.floor(far/step));continue}
        const dx=points.x(i+next)-px,dz=points.z(i+next)-pz,d=Math.hypot(dx,dz)||1
        const key=Math.round(px)+','+Math.round(pz)+','+Math.round(Math.atan2(dz,dx)*2)
        if(!seen.has(key)){seen.add(key);rows.push(px,pz,dx/d,dz/d)}
        i+=next
      }
    }
    const heads=signals.filter(h=>Math.max(Math.abs(h.x-cx),Math.abs(h.z-cz))<reach+REAL).flatMap(h=>[h.x,h.z])
    const rims:number[]=[]
    for(let i=0;i<edges.length;i+=2)if(Math.abs(edges[i]-cx)<reach&&Math.abs(edges[i+1]-cz)<reach)rims.push(edges[i],edges[i+1])
    const decks=spans.filter(d=>d.east>x&&d.west<x+size&&d.south>z&&d.north<z+size).map(d=>d.outline)
    return {tracks:Float32Array.from(rows),heads:Float32Array.from(heads),...rims.length&&{platforms:Float32Array.from(rims)},...decks.length&&{decks}}
  }
}
