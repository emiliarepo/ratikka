import {clamp} from '../../core/route.js'
import type {XY} from './data.js'

/** A stop on the screen. `u0` and `v0` say where it really is. */
export interface Dot {name:string;u:number;v:number;priority:number;u0?:number;v0?:number}

/** Pixels between two stops: a finger's worth close up, a dot's worth when a whole line fits the screen. */
export const stopGap=(k:number)=>clamp(k*160,5,16)

/** Platforms of one stop share a dot until they are far enough apart to be drawn. Different
 * stops never do: they move apart, by at most `reach` pixels, and the busier one moves less. */
export function spreadStops<T extends Dot>(stops:readonly T[],gap:number,reach=12):T[]{
  const kept:T[]=[]
  for(const s of stops.toSorted((a,b)=>b.priority-a.priority)){
    if(!kept.some(o=>o.name===s.name&&Math.hypot(o.u-s.u,o.v-s.v)<gap*1.5))kept.push({...s,u0:s.u,v0:s.v})
  }
  for(let round=0;round<24;round++){
    let moved=false
    for(let i=0;i<kept.length;i++)for(let j=i+1;j<kept.length;j++){
      const a=kept[i],b=kept[j],du=b.u-a.u,dv=b.v-a.v
      if(Math.abs(du)>=gap||Math.abs(dv)>=gap)continue
      const d=Math.hypot(du,dv)
      if(d>=gap-.25)continue
      // Two stops on the same pixel part in a direction of their own.
      const angle=d<.01?i*2.4+j:Math.atan2(dv,du),push=gap-d
      const share=a.priority===b.priority?.5:.25
      a.u-=Math.cos(angle)*push*share;a.v-=Math.sin(angle)*push*share
      b.u+=Math.cos(angle)*push*(1-share);b.v+=Math.sin(angle)*push*(1-share)
      moved=true
    }
    for(const s of kept){
      const du=s.u-s.u0!,dv=s.v-s.v0!,far=Math.hypot(du,dv)
      if(far>reach){s.u=s.u0!+du*reach/far;s.v=s.v0!+dv*reach/far}
    }
    if(!moved)break
  }
  return kept
}

/** The stop under a finger, or `near` when it falls between two and the map should come closer. */
export function under<T extends Dot>(stops:readonly T[],u:number,v:number,reach=22):{stop?:T;near?:boolean}{
  const found=stops.map(stop=>({stop,d:Math.hypot(u-stop.u,v-stop.v)})).filter(s=>s.d<reach).sort((a,b)=>a.d-b.d)
  if(!found.length)return {}
  const [first,second]=found
  return second&&second.d-first.d<4&&second.stop.name!==first.stop.name?{near:true}:{stop:first.stop}
}

/** Every `step` pixels along a line, measured from its start so that a place holds while the
 * map moves: the place, and the direction across the line. `seen` picks the part in view. */
export function along(points:readonly XY[],seen:(at:XY)=>boolean,step=24){
  const out:{at:XY;across:XY}[]=[]
  let left=step/2
  for(let i=1;i<points.length;i++){
    const [x,y]=points[i-1],[a,b]=points[i],d=Math.hypot(a-x,b-y)
    for(;left<=d;left+=step){
      const at:XY=[x+(a-x)*left/d,y+(b-y)*left/d]
      if(seen(at))out.push({at,across:[(y-b)/d,(a-x)/d]})
    }
    left-=d
  }
  return out
}
/** Places beside a line for a number that has no room on it: the nearest first, and straight
 * out from the line before slanted. */
export function* beside(places:ReturnType<typeof along>,gaps=[20,28,38,50,64,80]){
  for(const gap of gaps)for(const turn of [0,.8,-.8])for(const {at,across:[u,v]} of places)for(const side of [gap,-gap]){
    const c=Math.cos(turn)*side,s=Math.sin(turn)*side
    yield {at:[at[0]+u*c-v*s,at[1]+v*c+u*s] as XY,from:at}
  }
}
