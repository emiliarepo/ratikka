import {finite,list,numbers,record} from '../web/core/rc.js'

/** Lines in metres of the world, five numbers each: from x, z to x, z, and how far around it the ground stays as surveyed. */
export type Moorings=Float32Array
/** Metres around the edge of a deck, the bed of a track, a stair of the railway and the door of a station. */
const DECK=5,TRACK=4,ACCESS=8,DOOR=45,HALL=60

type Line=readonly (readonly number[])[]
interface Built {
  crossings?:readonly {readonly outline:Line}[]
  bridges?:readonly {readonly points:Line;readonly left:number;readonly right:number}[]
  platforms?:readonly {readonly points:Line;readonly width:number}[]
  rata?:unknown
}
const spot=(v:unknown):v is number[]=>numbers(v)&&v.length>=3
/** Every built thing that brings its own height and meets the ground: bridges, platforms, tracks and stations. */
export function moor(paths:Built,doors:readonly {x:number;z:number}[],size:number){
  const cells=new Map<string,number[]>()
  const add=(a:number,b:number,c:number,d:number,r:number)=>{
    for(let i=Math.floor((Math.min(a,c)-r)/size);i<=Math.floor((Math.max(a,c)+r)/size);i++)for(let k=Math.floor((Math.min(b,d)-r)/size);k<=Math.floor((Math.max(b,d)+r)/size);k++){
      const key=i+'_'+k,rows=cells.get(key)
      if(rows)rows.push(a,b,c,d,r)
      else cells.set(key,[a,b,c,d,r])
    }
  }
  const line=(points:unknown,r:number)=>{if(list(points))points.forEach((p,i)=>{
    const q=points[Math.min(i+1,points.length-1)]
    if(spot(p)&&spot(q))add(p[0],p[2],q[0],q[2],r)
  })}
  for(const {outline} of paths.crossings??[])outline.forEach(([x,z],i)=>{const [u,v]=outline[(i+1)%outline.length];add(x,z,u,v,DECK)})
  for(const {points,left,right} of paths.bridges??[])line(points,Math.max(left,right)+DECK)
  for(const {points,width} of paths.platforms??[])line(points,width+DECK)
  for(const {x,z} of doors)add(x,z,x,z,DOOR)
  const {rata}=paths
  if(record(rata)){
    for(const name of ['lines','islands','access'])for(const row of list(rata[name])?rata[name]:[])
      if(record(row))line(row.points,name==='access'?ACCESS:name==='islands'?DECK*2:TRACK)
    for(const name of ['footbridge','rockStation','points','kivisto'])if(list(rata[name]))
      for(const row of rata[name])if(spot(row))add(row[0],row[2],row[0],row[2],name==='points'?TRACK:HALL/2);else line(row,HALL/3)
    for(const name of ['dixi','myyrmaki','lift']){
      const place=rata[name],hall=record(place)&&record(place.hall)?place.hall:place
      if(record(hall)&&numbers(hall.center)&&finite(hall.center[0]))add(hall.center[0],hall.center[hall.center.length-1],hall.center[0],hall.center[hall.center.length-1],HALL)
    }
  }
  return (key:string):Moorings=>Float32Array.from(cells.get(key)??[])
}
