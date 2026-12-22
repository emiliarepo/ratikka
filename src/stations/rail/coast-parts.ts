import {lerp3,xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import type {Canopy} from './canopy.js'
import {glowing,type StationBatch} from './station-batch.js'
import {wellPose,type Well} from './stairwell.js'

const navy=0x1c2c52,steel=0x3b4247,pipe=0xa9b0b3,pane=0xb9ced2,white=0xe3e6e5
/** Above the paving. */
const UNDER=3.45
/** Metres between the bars under the glass, and bars between two posts. */
const BAR=2.5,BAYS=4

/** A roof of glass sheets on one row of posts. It follows the platform. */
export function glassRoof({axis:[a,b],width}:Canopy,m:StationBatch,glass:Batch,wells:readonly Well[]=[]){
  const {pose,length}=wellPose({points:[a,b]}),half=width/2,rise=(b[1]-a[1])/length
  const at=(r:number,h:number,s:number):Point=>xyz(pose,r,a[1]+rise*s+h,s)
  const bars=Math.max(1,Math.round(length/BAR)),step=length/bars
  // The glass falls a little from both eaves to the spine, where the water runs off.
  const lift=(r:number)=>UNDER+.12+.3*Math.abs(r)/half
  for(let i=0;i<=bars;i++){
    const s=i*step
    for(const e of [-1,1])m.beam(at(0,lift(0)-.02,s),at(e*half,lift(half)-.02,s),.07,.12,steel)
  }
  for(const e of [-1,1]){
    glass.quad(at(0,lift(0)+.06,0),at(e*half,lift(half)+.06,0),at(e*half,lift(half)+.06,length),at(0,lift(0)+.06,length),pane)
    m.beam(at(e*half,lift(half),0),at(e*half,lift(half),length),.06,.16,navy)
    m.beam(at(e*half*.55,lift(half*.55)-.12,0),at(e*half*.55,lift(half*.55)-.12,length),.09,.12,navy)
  }
  m.beam(at(0,UNDER-.05,0),at(0,UNDER-.05,length),.2,.26,navy)
  const houses=wells.map(w=>({w,at:wellPose(w).at}))
  const housed=(s:number)=>{
    const [x,,z]=at(0,0,s)
    return houses.some(({w,at})=>{const q=at(x,z);return q.s>-2&&q.s<w.open+.6&&Math.abs(q.r)<w.width/2+.6})
  }
  const posts:number[]=[]
  for(let i=1;i<bars;i+=BAYS){
    const s=i*step
    for(const e of [-1,1])m.glow.axis({...pose,y:at(0,0,s+step)[1]},e*half*.55,UNDER-.27,s+step,.26,.09,.26,glowing)
    m.lamp(at(0,UNDER-.4,s+step),9.5,42)
    if(housed(s))continue
    posts.push(s)
    m.post(at(0,0,s),.11,UNDER-.1,navy,.11,12)
    m.post(at(.19,.1,s),.035,UNDER-.3,pipe)
    for(const e of [-1,1])m.beam(at(0,UNDER-.75,s),at(e*half*.55,lift(half*.55)-.18,s),.07,.09,navy)
  }
  return (x:number,z:number)=>{
    const s=(x-pose.x)*pose.tx+(z-pose.z)*pose.tz,r=(z-pose.z)*pose.tx-(x-pose.x)*pose.tz
    return Math.abs(r)<.4&&posts.some(q=>Math.abs(q-s)<.4)
  }
}

/** Glass over stairs outside, on a steel lattice. */
export function glassStairs([a,b]:readonly [Point,Point],width:number,m:StationBatch,glass:Batch,steel=white){
  const {pose,length}=wellPose({points:[a,b]}),low=a[1]<b[1]?a:b
  const at=(r:number,h:number,s:number):Point=>xyz(pose,r,lerp3(a,b,s/length)[1]+h,s)
  const bays=Math.max(1,Math.round(length/2.6)),step=length/bays
  for(const e of [-1,1]){
    const r=e*(width/2+.12)
    for(const h of [-.35,1.15,2.7])m.beam(at(r,h,0),at(r,h,length),.09,.11,steel)
    for(let i=0;i<=bays;i++){
      m.beam(at(r,-.4,i*step),at(r,2.7,i*step),.08,.08,steel)
      if(i<bays)m.beam(at(r,1.15,i*step),at(r,-.35,(i+1)*step),.05,.05,steel)
    }
    glass.quad(at(r,1.2,0),at(r,2.66,0),at(r,2.66,length),at(r,1.2,length),pane)
  }
  for(let i=0;i<=bays;i++)m.beam(at(-width/2-.3,2.78,i*step),at(width/2+.3,2.78,i*step),.07,.1,steel)
  glass.quad(at(-width/2-.35,2.86,0),at(width/2+.35,2.86,0),at(width/2+.35,2.86,length),at(-width/2-.35,2.86,length),pane)
  for(let i=1;i<bays;i+=2)m.glow.beam(at(-.3,2.68,i*step),at(.3,2.68,i*step),.12,.06,glowing)
  for(let i=1;i<bays;i+=3)m.lamp(at(0,2.6,i*step),8.5,38)
  // Legs under the upper half, where people can walk below.
  for(let i=Math.ceil(bays/2);i<bays;i+=3){
    const s=low===a?i*step:length-i*step
    for(const e of [-1,1]){
      const top=at(e*width/2,-.4,s),h=top[1]-low[1]
      if(h>1)m.post([top[0],low[1],top[2]],.11,h,steel)
    }
  }
}

/** Blue frames over the tracks, from one platform to the next. */
export function trackFrame(from:Point,to:Point,m:Batch,height=7.6){
  const top=Math.max(from[1],to[1])+height
  for(const [x,y,z] of [from,to])m.post([x,y,z],.14,top-y,navy,.14,10)
  m.beam([from[0],top,from[2]],[to[0],top,to[2]],.28,.42,navy)
}

/** Posts and glass over a ramp, whose top can rise along it. */
export function rampRoof(p:LinePose,length:number,width:number,floor:(s:number)=>number,top:(s:number)=>number,m:StationBatch,glass:Batch){
  const bays=Math.max(1,Math.round(length/5)),step=length/bays,half=width/2
  for(let i=0;i<=bays;i++){
    const s=i*step
    for(const e of [-1,1])m.beam(xyz(p,e*half,floor(s),s),xyz(p,e*half,top(s),s),.16,.2,navy)
    m.beam(xyz(p,-half,top(s),s),xyz(p,half,top(s)+.5,s),.14,.2,navy)
    if(i%2){m.glow.axis(p,0,top(s)+.1,s,.9,.06,.14,glowing);m.lamp(xyz(p,0,top(s),s),10,46)}
  }
  for(const [r,h] of [[-half,0],[0,.25],[half,.5]])m.beam(xyz(p,r,top(0)+h+.1,0),xyz(p,r,top(length)+h+.1,length),.08,.1,steel)
  glass.quad(xyz(p,-half-.3,top(0)+.18,-.3),xyz(p,half+.3,top(0)+.74,-.3),xyz(p,half+.3,top(length)+.74,length+.3),xyz(p,-half-.3,top(length)+.18,length+.3),pane)
}

/** The lit glass front of a shop, on a wall. People stand on the side of `towards`. */
export function shopFront([a,b]:readonly [Point,Point],towards:readonly [number,number],height:number,m:StationBatch){
  const {pose,length}=wellPose({points:[a,b]}),n=Math.max(1,Math.round(length/1.7)),step=length/n
  const side=Math.sign((towards[1]-pose.z)*pose.tx-(towards[0]-pose.x)*pose.tz)
  for(let i=0;i<n;i++)m.glow.axis({...pose,y:a[1]},side*.05,height*.5,(i+.5)*step,.02,height-.1,step-.1,i%3===1?0xcfc3a0:0xe9dfc2)
  for(let i=0;i<=n;i++)m.axis({...pose,y:a[1]},side*.08,height*.5,i*step,.1,height,.08,steel)
  for(const h of [.08,2.15,height])m.axis({...pose,y:a[1]},side*.08,h,length/2,.1,.1,length,steel)
  m.lamp(xyz({...pose,y:a[1]},side*1.2,height-.4,length/2),9,46)
}
