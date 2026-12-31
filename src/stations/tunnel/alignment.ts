import {M300_LENGTH} from '../../vehicles/m300/geometry.js'
import type {TapiolaPocket,PocketPoint} from '../../travel/metro/tapiola-service.js'
import type {Station} from '../parts/platforms/index.js'
import type {Point} from '../parts/platforms/frame.js'
import {homeOf} from '../../core/tuck.js'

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

/** Metres, x, y and z of every point in a row. Dozens of builders follow the same few tracks. */
const flats=new WeakMap<object,Float64Array>()
function flatten(points:Direction['points']){
  const home=homeOf(points)
  let flat=flats.get(home)
  if(!flat){
    flat=new Float64Array(points.length*4)
    for(const [i,point] of points.entries())flat.set(point,i*4)
    flats.set(home,flat)
  }
  return flat
}

export function alignment({points,id,stops,bore}:Direction,stations:readonly Station[],opposite?:Point){
  return along(flatten(points),id,stops,bore,stations,opposite)
}
function along(points:Float64Array,id:Direction['id'],stops:Direction['stops'],bore:Direction['bore'],stations:readonly Station[],opposite?:Point){
  const count=points.length/4,end=points[count*4-4]
  const [start,limit]=bore??[0,end]
  const daylight=(s:number)=>Math.min(start>0?s-start:Infinity,limit<end?limit-s:Infinity)
  function pose(s:number){
    let lo=0,hi=count-1
    while(hi-lo>1){
      const mid=(lo+hi)>>1
      if(points[mid*4]<s)lo=mid
      else hi=mid
    }
    const i=lo*4,j=hi*4,a=points[i],x=points[i+1],y=points[i+2],z=points[i+3]
    const b=points[j],u=points[j+1],v=points[j+2],w=points[j+3],t=(s-a)/(b-a)
    return {x:x+(u-x)*t,y:y+(v-y)*t,z:z+(w-z)*t}
  }
  function railPose(s:number){
    const p=pose(s),a=pose(s-1),b=pose(s+1)
    const dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz)
    return {...p,tx:dx/n,tz:dz/n}
  }
  // Consecutive strips alternate between the same two cross sections.
  function crossSection(s:number){
    const p=pose(s),a=pose(s-1),b=pose(s+1)
    const dx=b.x-a.x,dz=b.z-a.z
    return {s,p,dx,dz,length:Math.hypot(dx,dz)}
  }
  let current:ReturnType<typeof crossSection>|undefined,previous:typeof current
  function world([s,h,r]:Point):Point{
    if(current?.s!==s){
      const next=previous?.s===s?previous:crossSection(s)
      previous=current
      current=next
    }
    const {p,dx,dz,length}=current
    // The outdoor rails end square to the common mouth, slightly skew to each track.
    if(opposite&&daylight(s)===0){
      const dx=p.x-opposite[0],dz=p.z-opposite[2],k=r/Math.hypot(dx,dz)
      return [p.x+dx*k,p.y+h,p.z+dz*k]
    }
    const k=r/length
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
  return {start,limit,daylight,end,pose,railPose,world,halls}
}

export function pocketRails(pocket:TapiolaPocket){
  const approach=alignment({id:1,points:pocket.west,stops:[]},[])
  const sharedTail=M300_LENGTH/2
  const points:PocketPoint[]=[]
  for(let i=pocket.west.length-1;i>=0;i--){
    const [s,x,y,z]=pocket.west[i],r=approach.end-s
    if(r>sharedTail)break
    points.push([r,x,y,z])
  }
  for(const sample of pocket.east){
    const [s,x,y,z]=sample
    if(s<=sharedTail)continue
    if(s>=2*sharedTail){points.push(sample);continue}
    const p=approach.pose(approach.end-s),t=(s-sharedTail)/sharedTail
    const a=t*t*(3-2*t)
    points.push([s,p.x+a*(x-p.x),p.y+a*(y-p.y),p.z+a*(z-p.z)])
  }
  const departure=alignment({id:0,points,stops:[]},[])
  return {approach,departure,sharedTail}
}

/** Where the Metro runs over open ground: a line along each side of every track. Trains keep their bed of stones bare, so nothing may grow
 * between these lines or two metres beside them. The stones lie a little below the survey. */
export function bareBeds(directions:readonly Pick<Direction,'points'>[]){
  const beds:Record<string,{points:number[][];vehicle:string}>={}
  for(const [i,{points}] of directions.entries())for(const side of [-1.4,1.4])beds[`metro ${i} ${side}`]={vehicle:'sm5',points:points.map(([,x,y,z],k)=>{
    const [,a,,b]=points[Math.max(0,k-1)],[,c,,d]=points[Math.min(points.length-1,k+1)],far=Math.hypot(c-a,d-b)||1
    return [x+(d-b)/far*side,y-.5,z-(c-a)/far*side]
  })}
  return beds
}
