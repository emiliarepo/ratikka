import type {Route} from '../../core/route.js'
import type {MetroRoute} from '../../travel/metro/service.js'
import {STRIDE} from './glow.js'

export type Colour=readonly [number,number,number]
export const colours={tram:[.004,.9,.2],light:[.012,.5,.62],metro:[1,.21,.006],train:[.46,.045,.95]} as const satisfies Record<string,Colour>
/** Metres between two points, and the height at which lines run above the ground. */
const STEP=10,HEIGHT=3
interface Call {s:number;name:string}
/** The track of one line and direction, with a point every few metres. */
export interface Way {
  key:string
  line?:string
  destination?:string
  colour:Colour
  /** Metres from the front of a vehicle to its end. */
  vehicle:number
  length:number
  step:number
  points:Float32Array<ArrayBuffer>
  stops:readonly Call[]
  bridges:readonly {name:string;a:number;b:number}[]
}

function sampled(length:number,at:(s:number)=>readonly [number,number,number]){
  const n=Math.max(1,Math.ceil(length/STEP)),points=new Float32Array(3*(n+1))
  for(let i=0;i<=n;i++)points.set(at(i*length/n),3*i)
  return {length,step:length/n,points}
}

export function wayOf(route:Route):Way{
  const {points:own,step}=route,ground=(s:number)=>own.at(Math.max(0,Math.min(own.length-1,Math.round(s/step))))
  const bridges=route.bridgeRanges.map(({name='',a,b})=>({name,a,b}))
  const arcs=bridges.map(({a,b})=>({a,b,from:ground(a)[1],to:ground(b)[1]}))
  const train=route.vehicle==='sm5'
  return {key:route.key,line:route.line,destination:route.destination,colour:train?colours.train:route.line==='15'?colours.light:colours.tram,
    vehicle:train?route.far?150:75:route.line==='15'?34:28,
    ...sampled(route.length,s=>{
      const [x,y,z]=ground(s)
      // The map is flat. A bridge keeps the part that rises above its own ends.
      let lift=0
      for(const {a,b,from,to} of arcs)if(s>a&&s<b)lift=Math.max(lift,y-(from+(to-from)*(s-a)/(b-a)))
      return [x,HEIGHT+lift,z]
    }),stops:route.stops.flatMap(({s,name})=>name?[{s,name}]:[]),bridges}
}
export function metroWay({id,direction,length,stops,stations,place}:MetroRoute,key:string):Way{
  return {key,destination:stations[stations.length-1].fi,colour:colours.metro,vehicle:88,
    ...sampled(length,s=>{const {x,z}=place(s);return [x,HEIGHT,z]}),
    stops:stops.map(({s},i)=>({s,name:stations[i].fi})),bridges:[]}
}

/** Where a vehicle is, written into `out` at `at`. */
export function along({points,step}:Way,s:number,out:{[i:number]:number},at=0){
  const last=points.length/3-1,t=Math.max(0,Math.min(last,s/step)),i=Math.min(last-1,Math.floor(t)),u=t-i,j=3*i
  for(let k=0;k<3;k++)out[at+k]=points[j+k]+(points[j+k+3]-points[j+k])*u
}

/** Points of a run that a straight line would miss by more than `tolerance` metres. */
function bends(p:Float32Array,first:number,last:number,tolerance:number,take:(i:number)=>void){
  const [ax,ay,az]=p.subarray(3*first),x=p[3*last]-ax,y=p[3*last+1]-ay,z=p[3*last+2]-az,l=x*x+y*y+z*z||1
  let most=tolerance,far=-1
  for(let i=first+1;i<last;i++){
    const u=p[3*i]-ax,v=p[3*i+1]-ay,w=p[3*i+2]-az,t=Math.max(0,Math.min(1,(u*x+v*y+w*z)/l))
    const d=Math.hypot(u-t*x,v-t*y,w-t*z)
    if(d>most){most=d;far=i}
  }
  if(far<0)return
  bends(p,first,far,tolerance,take)
  take(far)
  bends(p,far,last,tolerance,take)
}

/** The lines as rods of light. Where lines of one colour share a street or run side by side, only the first is drawn. */
export function network(ways:readonly Way[]){
  const rods:number[]=[],taken=new Map<Colour,Set<number>>(),CELL=7
  const id=(x:number,z:number)=>Math.floor(x/CELL)*100003+Math.floor(z/CELL)
  for(const {points:p,colour} of ways){
    const mine:number[]=[]
    let seen=taken.get(colour)
    if(!seen)taken.set(colour,seen=new Set())
    const count=p.length/3
    const free=(i:number)=>{
      for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)if(seen.has(id(p[3*i]+a*CELL,p[3*i+2]+b*CELL)))return false
      return true
    }
    for(let i=0;i<count;){
      if(!free(i)){i++;continue}
      let end=i
      while(end+1<count&&free(end+1))end++
      // Reach the line that it leaves and joins.
      const first=Math.max(0,i-1),last=Math.min(count-1,end+1),kept=[first]
      bends(p,first,last,.8,k=>kept.push(k))
      kept.push(last)
      for(let k=1;k<kept.length;k++){
        const a=3*kept[k-1],b=3*kept[k]
        if(a===b)continue
        rods.push(p[a],p[a+1],p[a+2],.6,p[b],p[b+1],p[b+2],.6,...colour,.95)
      }
      // Tracks at an angle or a little apart are close to these cells as well.
      for(let k=i;k<=end;k++)mine.push(id(p[3*k],p[3*k+2]))
      i=end+1
    }
    for(const cell of mine)seen.add(cell)
  }
  if(rods.length%STRIDE)throw Error('Uneven rods')
  return new Float32Array(rods)
}
