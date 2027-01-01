import {finite,record} from '../../core/rc.js'
import {xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import {accessData,accessDeck} from './access.js'
import {cutAround} from './ground-cuts.js'
import {glowing,type StationBatch} from './station-batch.js'

/** Stairs or a ramp from a platform down to the street. The points run down, and the last part lies under the platform. */
export interface Well {id:string,house:string,points:[Point,Point],width:number,steps:number,open:number
  /** Under a vault of its own, so with plain walls and no roof. */
  vault?:true}

export function wellData(v:unknown):v is Well{
  if(!record(v)||typeof v.house!=='string'||!finite(v.open)||v.open<=0)return false
  const flight:unknown={...v,covered:false}
  return accessData(flight)&&flight.points.length===2&&flight.points[0][1]>flight.points[1][1]
}

// Half of the wall stands in the opening of the paving, half on the paving.
const WALL=.2
const tile=0xd9dad4,band=0x2b4a7d,frame=0x3c4246,ceiling=0x9a9c99

export function wellPose({points:[a,b]}:Pick<Well,'points'>){
  const length=Math.hypot(b[0]-a[0],b[2]-a[2])
  const pose:LinePose={x:a[0],y:0,z:a[2],tx:(b[0]-a[0])/length,tz:(b[2]-a[2])/length}
  return {pose,length,at:(x:number,z:number)=>({
    s:(x-a[0])*pose.tx+(z-a[2])*pose.tz,r:(z-a[2])*pose.tx-(x-a[0])*pose.tz})}
}

/** Where the paving gives way. */
export function wellHole(well:Well){
  return {pose:wellPose(well).pose,r:0,s:well.open/2,w:well.width+WALL,l:well.open}
}

/** Whether a post at a place would stand in a stair house or before the door of a lift. */
export function doorways(wells:readonly Well[],shafts:readonly {pose:LinePose}[]){
  const houses=wells.map(w=>({w,at:wellPose(w).at}))
  return (x:number,z:number)=>houses.some(({w,at})=>{const q=at(x,z);return q.s>-3.2&&q.s<w.open+.6&&Math.abs(q.r)<w.width/2+.6})||
    shafts.some(({pose:p})=>Math.abs((x-p.x)*p.tx+(z-p.z)*p.tz)<3.8&&Math.abs((z-p.z)*p.tx-(x-p.x)*p.tz)<1.4)
}

/** Colours of a stair house. Dots are single black tiles along the way down instead of a coloured row. */
export interface Tiled {wall:number,row:number,frame:number,dots?:true,handrails?:readonly number[]}
const plain:Tiled={wall:tile,row:band,frame}
/** Stair houses with tiles of their own. */
export const tiled:Partial<Record<string,Tiled>>={
  Rekola:{wall:0xe6e5dd,row:0x17191d,frame:0x86aabd,dots:true},Koivukylä:{wall:0xd9d5cc,row:0xa2614f,frame:0xe4e2dc},
  Huopalahti:{wall:0x3b2b22,row:0x232d52,frame:0xa9b0b3}}

/** Draw a stair house with tiled walls and glass sides. Under a platform canopy it has no roof of its own. */
export function stairwell(well:Omit<Well,'house'>,m:StationBatch,glass:Batch,roofed:boolean,look=plain){
  const {wall:tile,row:band,frame}=look
  const {id,points:[a,b],width,steps,open,vault}=well,{pose:p,length,at}=wellPose(well)
  const top=a[1],fall=b[1]-a[1],floor=(s:number)=>top+fall*Math.min(1,Math.max(0,s/length))
  const deck=accessDeck({id,points:[b,a],width,steps,covered:false},m)
  const side=width/2+WALL/2,wall=vault&&look===plain?0xaaa69d:tile
  // The paving can dip a little past the house, so the walls and the ceiling there stay well under it.
  const spans=[[0,open,top-.02],[open,length,top-.4]].flatMap(([from,to,high])=>{
    const n=Math.ceil((to-from)/1.8)
    return Array.from({length:n},(_,i)=>[from+(to-from)*i/n,from+(to-from)*(i+1)/n,high])
  })
  for(const e of [-1,1]){
    for(const [s,t,high] of spans){
      const low=floor(t)-.45
      if(high>low)m.solid.axis(p,e*side,(low+high)/2,(s+t)/2,WALL,high-low,t-s,wall)
    }
    // A blue row of tiles follows the handrail down.
    if(look.dots)for(let s=.3;s<length;s+=.5)for(const h of [.25,.85,1.45])
      m.axis(p,e*(width/2-.004),floor(s)+h+(s%1<.5?.2:0),s,.012,.13,.13,band)
    else if(!vault&&band!==tile)m.beam(xyz(p,e*(width/2-.006),top+.28),xyz(p,e*(width/2-.006),b[1]+.28,length),.02,.2,band)
    if(!steps)for(const h of look.handrails??[.95])
      m.beam(xyz(p,e*(width/2-.07),top+h),xyz(p,e*(width/2-.07),b[1]+h,length),.045,.045,frame)
    m.solid.axis(p,e*side,top+.45,open/2,WALL,.94,open,wall)
    if(vault){m.axis(p,e*side,top+1.02,open/2,.05,.05,open,frame);continue}
    glass.axis(p,e*side,top+1.65,open/2,.02,1.36,open-.1,0x91bbc7)
    m.axis(p,e*side,top+2.36,open/2,.12,.1,open,frame)
    const posts=Math.max(2,Math.round(open/2.4))
    for(let i=0;i<=posts;i++)m.axis(p,e*side,top+1.62,.04+(open-.08)*i/posts,.09,1.44,.08,frame)
  }
  // The far end closes over the way down, and the paving runs on above it.
  if(open<length){
    const s=open+WALL/2
    m.solid.axis(p,0,top+.18,s,width+2*WALL,1.48,WALL,tile)
    glass.axis(p,0,top+1.65,s,width,1.36,.02,0x91bbc7)
    m.axis(p,0,top+2.36,s,width+2*WALL,.1,.12,frame)
    m.axis(p,0,top-.42,(open+length)/2,width+2*WALL,.3,length-open,ceiling)
    for(let s=open+1.5;s<length;s+=3)m.axis(p,0,top-.59,s,.16,.05,1.4,glowing)
  }
  if(!roofed&&!vault){
    m.axis(p,0,top+2.5,open/2,width+.9,.16,open+.9,frame)
    m.axis(p,0,top+2.4,open/2,.16,.05,open-.8,glowing)
  }
  function surface(x:number,z:number,y:number){
    const hit=deck(x,z,y)
    if(hit)return hit
    const {s,r}=at(x,z)
    if(s<0||s>length+.1||Math.abs(r)>side+WALL/2||y>top+1.6)return null
    // Below, the walls hold you in. Above, they stand around the opening.
    const upstairs=y>top-.7&&s>open+WALL+.1
    return upstairs||y<floor(s)-1.6?null:{x,z,y,blocked:true,kind:'steps',id}
  }
  return {surface,cut:cutAround(p,0,length/2,width+2*WALL,length)}
}
