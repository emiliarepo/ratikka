import type {Station} from '../stations/index.js'
import type {Point} from '../stations/frame.js'

export interface CorridorSection {fromS:number;toS:number;kind:'covered'|'open'|'bridge';way?:number}

export interface Direction {
  id:0|1
  bore?:readonly [number,number]
  surface?:readonly [number,number]
  underpass?:readonly [number,number]
  bridge?:readonly [number,number]
  corridorSections?:CorridorSection[]
  points:[number,number,number,number][]
  stops:{station:string;s:number}[]
}

export function alignment({points,id,stops,bore}:Direction,stations:readonly Station[],opposite?:Point){
  const end=points.at(-1)![0]
  const [start,limit]=bore??[0,end]
  const daylight=(s:number)=>Math.min(start>0?s-start:Infinity,limit<end?limit-s:Infinity)
  function pose(s:number){
    let lo=0,hi=points.length-1
    while(hi-lo>1){
      const mid=(lo+hi)>>1
      if(points[mid][0]<s)lo=mid
      else hi=mid
    }
    const [a,x,y,z]=points[lo],[b,u,v,w]=points[hi],t=(s-a)/(b-a)
    return {x:x+(u-x)*t,y:y+(v-y)*t,z:z+(w-z)*t}
  }
  function world([s,h,r]:Point):Point{
    const p=pose(s),a=pose(s-1),b=pose(s+1)
    // The outdoor rails end square to the common mouth, slightly skew to each track.
    if(opposite&&daylight(s)===0){
      const dx=p.x-opposite[0],dz=p.z-opposite[2],k=r/Math.hypot(dx,dz)
      return [p.x+dx*k,p.y+h,p.z+dz*k]
    }
    const dx=b.x-a.x,dz=b.z-a.z,k=r/Math.hypot(dx,dz)
    return [p.x-dz*k,p.y+h,p.z+dx*k]
  }

  // The island end plane can be skew to the rails. Preserve its actual outward edge direction.
  function portal(corners:Point[],i:number,stop:number){
    const [x,y,z]=corners[i],[u,,v]=corners[3-i]
    const len=Math.hypot(x-u,z-v),rx=(x-u)/len,rz=(z-v)/len
    let s=stop
    for(let n=0;n<5;n++){
      const p=pose(s)
      s-=(p.x-x)*rz-(p.z-z)*rx
    }
    return {s,point:(h:number,r:number):Point=>[x+rx*r,y-1.1+h,z+rz*r]}
  }
  const halls=stops.filter(stop=>stop.s>=start&&stop.s<=limit).map(stop=>{
    const corners=stations.find(station=>station.id===stop.station)!.platform
    return {station:stop.station,entry:portal(corners,2*id,stop.s),exit:portal(corners,2*id+1,stop.s)}
  })
  return {start,limit,daylight,end,pose,world,halls}
}
