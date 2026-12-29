import {BRIDGE,ONEWAY,TUNNEL,type Net} from '../../life/traffic/flow/net.js'
import type {Lanes} from '../../render/trails.js'

/** Roads with fewer cars in a day than this stay dark from above. */
const QUIET=2500
/** Metres that a side of the road keeps from its middle, and that the lamps are above it. */
const ASIDE=2.1,ABOVE=1.1,DECK=4

/** Both sides of every busy road within `reach`, for the light of its cars. */
export function lanes({points,first,rank,flags,daily,from,to}:Net,x:number,z:number,reach:number,relief:(x:number,z:number)=>number|undefined):Lanes{
  const a:number[]=[],b:number[]=[],flow:number[]=[]
  for(let e=0;e<rank.length;e++){
    if(daily[e]<QUIET||flags[e]&TUNNEL)continue
    const p=first[e],q=first[e+1]-1
    if(Math.hypot(points[2*p]-x,points[2*p+1]-z)>reach||q<=p)continue
    const bridge=flags[e]&BRIDGE,over=!!(flags[e]&ONEWAY),ends=[relief(points[2*p],points[2*p+1]),relief(points[2*q],points[2*q+1])]
    let s=0,long=0
    for(let i=p;i<q;i++)long+=Math.hypot(points[2*i+2]-points[2*i],points[2*i+3]-points[2*i+1])
    const spot=(i:number,along:number)=>{
      const u=points[2*i],v=points[2*i+1],ground=relief(u,v)
      if(!bridge)return ground
      const [low=0,high=0]=ends
      return Math.max(ground??0,low+(high-low)*along/long,3)+DECK
    }
    // The number of a road keeps the streams of two roads apart, and joins those that lead into each other.
    const seed=((from[e]*31+to[e]*17)%997)/997,width=over?0:ASIDE*(rank[e]>3?2.4:1)
    for(let i=p;i<q;i++){
      const u=points[2*i],v=points[2*i+1],w=points[2*i+2],h=points[2*i+3],d=Math.hypot(w-u,h-v)
      const y0=spot(i,s),y1=spot(i+1,s+d)
      if(y0!==undefined&&y1!==undefined&&d>.5){
        // People drive on the right.
        const nx=-(h-v)/d*width,nz=(w-u)/d*width,cars=Math.min(1,daily[e]/(over?22000:36000))
        a.push(u+nx,y0+ABOVE,v+nz,s);b.push(w+nx,y1+ABOVE,h+nz,s+d);flow.push(cars,seed)
        if(!over){a.push(w-nx,y1+ABOVE,h-nz,long-s-d);b.push(u-nx,y0+ABOVE,v-nz,long-s);flow.push(cars,(seed+.5)%1)}
      }
      s+=d
    }
  }
  return {count:flow.length/2,from:new Float32Array(a),to:new Float32Array(b),flow:new Float32Array(flow)}
}
