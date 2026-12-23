import {xyz,type Batch,type Point} from '../../render/mesh.js'
import {glowing,type StationBatch} from './station-batch.js'
import {wellPose} from './stairwell.js'

/** A clock that shows the time of day. */
export interface Clock {centre:Point,right:[number,number],out:[number,number],size:number}
/** A round glass roof over stairs and the lift beside them. The first end is open. */
export interface Vault {axis:[Point,Point],width:number
  /** The middle of a tall arch round a lift shaft, with a clock at its top. */
  arch?:readonly [x:number,z:number]}

const steel=0xa9b4bb,frame=0x343b41,concrete=0xaaa69d,stone=0xb9b3a7,lattice=0x9cb8cf,pane=0xb9ced2
/** Heights above the platform: the wall under the glass, where the glass begins to bend, and its top. */
const PLINTH=.5,BEND=1.3,TOP=3.9
/** The wall goes down this far, past the ceiling of the passage. */
const DOWN=2.4
const PANES=12,RIB=2.7
/** The arch: its height, half its opening, its thickness and its depth along the vault. */
const ARCH=10.6,OPENING=1.2,THICK=.3,DEPTH=2.7

export function stairVault({axis:[a,b],width,arch}:Vault,m:StationBatch,glass:Batch):Clock[]{
  const {pose,length,at:place}=wellPose({points:[a,b]}),p={...pose,y:a[1]},half=width/2
  const round=Array.from({length:PANES+1},(_,i):[number,number]=>{
    const t=i*Math.PI/PANES
    return [half*Math.cos(t),BEND+(TOP-BEND)*Math.sin(t)]
  })
  const outline:[number,number][]=[[half,PLINTH],...round,[-half,PLINTH]]
  const on=(i:number,s:number)=>xyz(p,outline[i][0],outline[i][1],s)
  for(const e of [-1,1])m.axis(p,e*half,(PLINTH-DOWN)/2,length/2,.3,PLINTH+DOWN,length,concrete)
  for(let i=0;i<outline.length;i++){
    if(i)glass.quad(on(i-1,0),on(i,0),on(i,length),on(i-1,length),pane)
    m.beam(on(i,0),on(i,length),.045,.045,steel)
  }
  /** A band between two outlines, as deep as this along the vault. */
  const hoop=(inner:readonly number[][],outer:readonly number[][],r:number,s:number,depth:number,colour:number)=>{
    const to=([u,h]:number[],d:number)=>xyz(p,r+u,h,s+d*depth/2)
    for(let i=1;i<inner.length;i++){
      for(const row of [inner,outer])m.quad(to(row[i-1],-1),to(row[i],-1),to(row[i],1),to(row[i-1],1),colour)
      for(const d of [-1,1])m.quad(to(inner[i-1],d),to(inner[i],d),to(outer[i],d),to(outer[i-1],d),colour)
    }
  }
  const wide=(half+.18)/half,rim=outline.map(([u,h])=>[u*wide,h>BEND?h+.18*(h-BEND)/(TOP-BEND):h])
  const ribs=Math.max(1,Math.round(length/RIB))
  for(let j=0;j<=ribs;j++){
    const s=length*j/ribs
    if(j===0||j===ribs)hoop(outline,rim,0,s,.2,frame)
    else for(let i=1;i<outline.length;i++)m.beam(on(i-1,s),on(i,s),.06,.08,steel)
    if(j%2){
      m.glow.axis(p,0,TOP-.12,s,.1,.06,1.2,glowing)
      m.lamp(xyz(p,0,TOP-.3,s),10,46)
    }
  }
  for(let i=1;i<PANES+2;i++)glass.quad(xyz(p,0,PLINTH,length),on(i,length),on(i+1,length),on(i+1,length),pane)
  m.axis(p,0,(PLINTH-DOWN)/2,length,width,PLINTH+DOWN,.3,concrete)
  if(!arch)return []

  const {s,r}=place(...arch),spring=ARCH-OPENING-THICK
  const profile=(radius:number)=>[[radius,-DOWN],...Array.from({length:15},(_,i)=>{
    const t=i*Math.PI/14
    return [radius*Math.cos(t),spring+radius*Math.sin(t)]
  }),[-radius,-DOWN]]
  hoop(profile(OPENING),profile(OPENING+THICK),r,s,DEPTH,stone)
  const from=TOP+.1,bays=2,high=(spring-.7-from)/bays
  for(const d of [-1,1]){
    const q=(u:number,h:number)=>xyz(p,r+u*OPENING,h,s+d*(DEPTH/2-.12))
    for(let i=0;i<=bays;i++)m.beam(q(-1,from+i*high),q(1,from+i*high),.1,.12,lattice)
    for(let i=0;i<bays;i++)for(const e of [-1,1])m.beam(q(-e,from+i*high),q(e,from+(i+1)*high),.08,.08,lattice)
  }
  const centre=spring+.1,size=.9
  m.beam(xyz(p,r,centre+size/2,s),xyz(p,r,ARCH-THICK,s),.06,.06,frame)
  m.axis(p,r,centre,s,size+.06,size+.06,.2,frame)
  return [-1,1].map((way):Clock=>{
    const out:[number,number]=[p.tx*way,p.tz*way]
    return {centre:xyz(p,r,centre,s+way*.11),out,right:[out[1],-out[0]],size}
  })
}
