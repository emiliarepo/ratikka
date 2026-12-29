import {lerp3,xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import {glowing,type StationBatch} from './station-batch.js'
import {wellPose} from './stairwell.js'

const steel=0x363c42,roof=0x2b3035,pane=0x8fa9b3,mesh=0x2a3036
/** Heights above the floor. */
const TOP=2.95,RAIL=1.1
const BAY=2.6

/** A covered footbridge or stairs between two trusses with glass behind them. */
export function truss([a,b]:readonly [Point,Point],width:number,m:StationBatch,glass:Batch){
  const {pose,length}=wellPose({points:[a,b]}),n=Math.max(1,Math.round(length/BAY)),step=length/n
  const at=(r:number,h:number,s:number):Point=>xyz(pose,r,lerp3(a,b,s/length)[1]+h,s)
  for(const e of [-1,1]){
    const r=e*(width/2+.12)
    for(const [h,thick] of [[-.3,.34],[RAIL,.06],[TOP,.2]] as const)m.beam(at(r,h,0),at(r,h,length),.14,thick,steel)
    for(let i=0;i<=n;i++){
      m.beam(at(r,-.3,i*step),at(r,TOP,i*step),.12,.12,steel)
      // The diagonals lean towards the middle.
      if(i<n)m.beam(at(r,i<n/2?TOP:-.2,i*step),at(r,i<n/2?-.2:TOP,(i+1)*step),.08,.08,steel)
    }
    glass.quad(at(r,-.1,0),at(r,TOP-.1,0),at(r,TOP-.1,length),at(r,-.1,length),pane)
  }
  m.beam(at(0,TOP+.17,-.1),at(0,TOP+.17,length+.1),width+.6,.14,roof)
  m.beam(at(0,-.52,0),at(0,-.52,length),width+.3,.12,roof)
  for(let i=0;i<n;i+=2){
    const s=(i+.5)*step
    m.glow.beam(at(0,TOP+.06,s-.6),at(0,TOP+.06,s+.6),.12,.05,glowing)
    m.lamp(at(0,TOP-.1,s),9,38)
  }
}

export interface Tower {
  /** Between the middles of two opposite sides. */
  line:readonly [Point,Point],width:number
  /** Heights of the rings of beams, from the ground to the roof. The top part has glass, the others a dark mesh. */
  levels:readonly number[]
  /** People go through the sides here. */
  doors:readonly Point[]
  /** Metres between two posts, about 3 if not given. */
  bay?:number
  /** Without a roof. */
  open?:boolean
}
/** A steel tower around stairs and a lift. */
export function latticeTower({line,width,levels,doors,open,bay=3}:Tower,m:StationBatch,glass:Batch){
  const {pose,length}=wellPose({points:[...line]}),half=width/2,last=levels.length-1
  const at=(r:number,y:number,s:number)=>xyz({...pose,y:0},r,y,s)
  const corners=[[-half,0],[half,0],[half,length],[-half,length]] as const
  corners.forEach(([r,s],i)=>{
    const [u,v]=corners[(i+1)%4],l=Math.hypot(u-r,v-s),n=Math.max(1,Math.round(l/bay))
    const spot=(k:number,y:number)=>at(r+(u-r)*k/n,y,s+(v-s)*k/n)
    for(let k=0;k<n;k++)m.solid.beam(spot(k,levels[0]-.3),spot(k,levels[last]),k?.14:.26,k?.14:.26,steel)
    // A beam under a door lies below its floor.
    const [a,,b]=spot(0,0),[c,,d]=spot(n,0)
    const here=doors.filter(([x,,z])=>Math.abs((x-a)*(d-b)-(z-b)*(c-a))/l<.7)
    const sill=(y:number)=>here.some(door=>Math.abs(door[1]-y)<.2)?y-.15:y
    for(let j=1;j<=last;j++)m.beam(spot(0,sill(levels[j])),spot(n,sill(levels[j])),.16,.24,steel)
    for(let j=0;j<last;j++)for(let k=0;k<n;k++){
      const [low,high]=[levels[j],levels[j+1]],a=spot(k,low),b=spot(k+1,low)
      if(doors.some(d=>d[1]+1>low&&d[1]+1<high&&Math.hypot((a[0]+b[0])/2-d[0],(a[2]+b[2])/2-d[2])<l/n/2+.5))continue
      glass.quad(a,spot(k,high),spot(k+1,high),b,j===last-1?pane:mesh)
      m.beam(spot(k+(k+j)%2,low),spot(k+(k+j+1)%2,high),.09,.09,steel)
    }
  })
  const p:LinePose={...pose,y:0}
  if(!open)m.axis(p,0,levels[last]+.12,length/2,width+.5,.24,length+.5,roof)
  m.glow.beam(at(0,levels[last]-.05,length/2-.8),at(0,levels[last]-.05,length/2+.8),.14,.06,glowing)
  for(let j=1;j<=last;j++)m.lamp(at(0,levels[j]-.3,length/2),10,40)
}
