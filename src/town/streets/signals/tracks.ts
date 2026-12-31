import {Points,type RouteData} from '../../../core/route.js'

/** Metres between two samples of a track. */
const STEP=1.5
/** How far past the edge of a tile a track still matters to it. */
const EDGE=16
/** Signals that trams really obey have their junction to themselves within this many metres. */
export const REAL=45

/** What belongs to the trams in and round a tile: tracks as rows of x, z and the way that trams run there, and the
 * signals that they obey as rows of x and z. */
export interface TramWays {tracks:Float32Array;heads:Float32Array;/** What the ground may not move away from. Without it the ground stays as surveyed. */moorings?:Float32Array}

export function trackFinder(routes:Readonly<Record<string,Pick<RouteData,'length'|'points'>>>,size:number,
  signals:readonly {x:number;z:number}[]=[]){
  const lines=Object.entries(routes).filter(([key])=>/^\d/.test(key)).map(([,{length,points}])=>{
    const all=Points.of(points)
    return {points:all,step:length/(all.length-1)}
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
    return {tracks:Float32Array.from(rows),heads:Float32Array.from(heads)}
  }
}
