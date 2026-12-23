import {xyz,type Batch,type Point} from '../../render/mesh.js'
import type {Canopy} from './canopy.js'
import {glowing,type StationBatch} from './station-batch.js'
import {wellPose} from './stairwell.js'

const red=0xb5483f,cream=0xd9cfb8,board=0xc3b79e,steel=0x4b5663,concrete=0x9d9a93,seat=0x935e3b
/** Heights above the paving: under the edge, and under the ridge. */
const EAVE=3.25,RIDGE=4.3
/** Metres between pairs of posts, and how many rafters share that space. */
const BAY=5,RAFTERS=4,BENCH=4
/** Half the way between the posts of a pair, across the platform. */
const PAIR=.42

/** A low red sheet-metal roof on cream timber rafters, which stand on pairs of steel posts. */
export function gableRoof({axis:[a,b],width}:Canopy,m:StationBatch,glass:Batch){
  const {pose,length}=wellPose({points:[a,b]}),half=width/2,rise=(b[1]-a[1])/length
  const at=(r:number,h:number,s:number):Point=>xyz(pose,r,a[1]+rise*s+h,s)
  const level=(s:number)=>({...pose,y:a[1]+rise*s})
  /** The underside of the boards. */
  const under=(r:number)=>RIDGE-(RIDGE-EAVE)*Math.abs(r)/half
  for(const e of [-1,1]){
    const tip=e*half
    m.quad(at(0,RIDGE+.14,0),at(tip,EAVE+.14,0),at(tip,EAVE+.14,length),at(0,RIDGE+.14,length),red)
    m.quad(at(0,RIDGE,0),at(tip,EAVE,0),at(tip,EAVE,length),at(0,RIDGE,length),board)
    m.beam(at(tip,EAVE+.06,0),at(tip,EAVE+.06,length),.07,.2,cream)
    m.beam(at(e*PAIR,under(PAIR)-.3,.3),at(e*PAIR,under(PAIR)-.3,length-.3),.12,.26,cream)
    // Seams of the sheet metal.
    for(let s=.6;s<length;s+=1.2)m.beam(at(0,RIDGE+.16,s),at(tip,EAVE+.16,s),.04,.04,red)
    for(const s of [.03,length-.03])m.beam(at(0,RIDGE+.05,s),at(tip,EAVE+.05,s),.06,.22,cream)
  }
  m.beam(at(0,RIDGE+.17,0),at(0,RIDGE+.17,length),.3,.06,red)
  const n=Math.max(1,Math.round((length-2)/BAY)),step=(length-2)/n,posts:number[]=[],benches:number[]=[]
  for(let i=0;i<=n*RAFTERS;i++){
    const s=1+i*step/RAFTERS
    for(const e of [-1,1])m.beam(at(0,RIDGE-.09,s),at(e*(half-.1),under(half-.1)-.09,s),.08,.18,cream)
  }
  for(let i=0;i<=n;i++){
    const s=1+i*step,mid=s+step/2,p=level(s)
    posts.push(s)
    m.axis(p,0,.22,s,2*PAIR+.5,.44,.42,concrete)
    for(const e of [-1,1]){
      m.axis(p,e*PAIR,(.44+under(PAIR)-.4)/2,s,.17,under(PAIR)-.84,.17,steel)
      m.beam(at(e*PAIR,2.75,s),at(e*(half-.7),under(half-.7)-.2,s),.1,.14,cream)
    }
    m.axis(p,0,2.72,s,2*PAIR+.3,.16,.12,cream)
    if(i===n)continue
    for(const e of [-1,1]){
      const r=e*half*.55,h=under(r)-.32
      m.glow.axis(level(mid),r,h,mid,.34,.05,.34,glowing)
      m.axis(level(mid),r,h+.08,mid,.44,.1,.44,steel)
      m.lamp(at(r,h-.2,mid),9.5,42)
    }
    if(i%BENCH!==1)continue
    benches.push(mid)
    const long=step-1.4,q=level(mid)
    m.seats.push(at(0,0,mid))
    glass.axis(q,0,1.15,mid,.02,1.9,long,0x91bbc7)
    for(const e of [-1,1]){
      m.axis(q,0,1.1,mid+e*long/2,.06,2.2,.06,steel)
      m.axis(q,e*.3,.46,mid,.42,.07,long-.5,seat)
      for(const d of [-1,1])m.axis(q,e*.3,.21,mid+d*(long/2-.6),.34,.42,.08,steel)
    }
  }
  return (x:number,z:number)=>{
    const s=(x-pose.x)*pose.tx+(z-pose.z)*pose.tz,r=Math.abs((z-pose.z)*pose.tx-(x-pose.x)*pose.tz)
    return r<PAIR+.45&&posts.some(q=>Math.abs(q-s)<.4)||r<.75&&benches.some(q=>Math.abs(q-s)<step/2-.5)
  }
}
