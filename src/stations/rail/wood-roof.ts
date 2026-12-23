import {LinearMipmapLinearFilter,RepeatWrapping,SRGBColorSpace,type Group} from 'three'
import {drawnPicture} from '../../render/drawn.js'
import {paint,xyz,type Batch,type Point} from '../../render/mesh.js'
import type {Canopy,Wood} from './canopy.js'
import {gableRoof} from './gable-roof.js'
import {Clad} from './passages.js'
import {glowing,type StationBatch} from './station-batch.js'
import {wellPose,type Well} from './stairwell.js'

const dark=0x2a2f34,sheet=0x4a5359,foot=0x9d9a93,seat=0x935e3b
/** Heights above the paving: the low line of the ceiling, its high line, and the top of the edge. */
const LOW=3.05,HIGH=3.8,EDGE=4.3
/** The sloping sheet metal along the edge. */
const FASCIA=.5
/** Metres from one pane along the edge to the next. */
const PANE=1.2
/** Metres between posts. Every few bays have a bench with glass behind it. */
const BAY=4.8,BENCH=4
/** The picture repeats after this many metres along the roof. Its upper half is wood, the lower half ribbed metal. */
const REPEAT=4

function picture(){
  const map=drawnPicture(256,512,c=>{
    let seed=5
    const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32
    c.fillStyle='#5e3a1f'
    c.fillRect(0,0,256,256)
    for(let i=0;i<32;i++)for(let j=0;j<2;j++){
      const n=random()*26-13
      c.fillStyle=`rgb(${Math.round(190+n)},${Math.round(125+n*.8)},${Math.round(72+n*.6)})`
      c.fillRect(j*128,i*8+1,127,6)
    }
    c.fillStyle='#1c2023'
    c.fillRect(0,256,256,256)
    c.fillStyle='#464e54'
    for(let i=0;i<16;i++)c.fillRect(i*16+2,256,8,256)
  })
  map.wrapS=RepeatWrapping
  map.minFilter=LinearMipmapLinearFilter
  map.anisotropy=8
  map.colorSpace=SRGBColorSpace
  return map
}

export type WoodRoof={roof:Canopy & {wood:Wood},wells?:readonly Well[]}

/** Dark roofs with a wooden ceiling. One that leans stands on posts at its back and rises to the track.
 * The others rise from a middle row of posts to both sides. All roofs of a site share a picture and a draw. */
export function woodRoofs(roofs:readonly WoodRoof[],m:StationBatch,glass:Batch,root:Group){
  if(!roofs.length)return []
  const clad=new Clad(REPEAT,1)
  const blocks=roofs.map(({roof,wells=[]})=>{
    const {axis:[a,b],width,wood}=roof
    if(wood.gable)return gableRoof(roof,m,glass)
    const {pose,length}=wellPose({points:[a,b]}),half=width/2,rise=(b[1]-a[1])/length
    const at=(r:number,h:number,s:number):Point=>xyz(pose,r,a[1]+rise*s+h,s)
    const level=(s:number)=>({...pose,y:a[1]+rise*s})
    const lean=wood.lean&&(wood.lean==='right'?1:-1)
    const back=lean?-lean*half:0,row=lean?-lean*(half-.55):0
    const face=(r:number,h:number,u:number,k:number,low:number,high:number)=>{
      const [p,q,v,w]=[clad.corner(at(r,h,0),0,low),clad.corner(at(r,h,length),length,low),
        clad.corner(at(u,k,length),length,high),clad.corner(at(u,k,0),0,high)]
      clad.face(p,q,v);clad.face(p,v,w)
    }
    for(const e of lean?[lean]:[-1,1]){
      const tip=e*half,edge=wood.panes?e*(half-FASCIA):tip,inner=e*(half-(wood.panes?1.2:1)*FASCIA)
      face(back,LOW,inner,HIGH,.51,.99)
      face(inner,HIGH,edge,EDGE,.49,.01)
      m.quad(at(back,LOW+.5,0),at(edge,EDGE,0),at(edge,EDGE,length),at(back,LOW+.5,length),sheet)
      for(const s of [0,length])m.quad(at(back,LOW,s),at(inner,HIGH,s),at(edge,EDGE,s),at(back,LOW+.5,s),dark)
      if(wood.trim!==undefined)for(const [p,q] of [[at(edge,EDGE,0),at(edge,EDGE,length)],
        [at(back,LOW+.52,.15),at(edge,EDGE,.15)],[at(back,LOW+.52,length-.15),at(edge,EDGE,length-.15)]])m.beam(p,q,.3,.06,wood.trim)
      if(wood.panes)for(let s=PANE/2;s<length;s+=PANE){
        const p=level(s)
        glass.axis(p,(edge+tip)/2,EDGE-.06,s,FASCIA,.02,PANE-.12,0x91bbc7)
        m.axis(p,(edge+tip)/2,EDGE-.11,s,FASCIA,.07,.05,dark)
      }
      if(wood.strip)m.beam(at(inner,HIGH-.04,.2),at(inner,HIGH-.04,length-.2),.09,.05,glowing)
    }
    if(lean)m.quad(at(back,LOW,0),at(back,LOW+.5,0),at(back,LOW+.5,length),at(back,LOW,length),dark)
    m.beam(at(row,LOW-.02,0),at(row,LOW-.02,length),.22,.2,dark)
    const houses=wells.map(w=>({w,at:wellPose(w).at}))
    const housed=(s:number)=>{
      const [x,,z]=at(row,0,s)
      return houses.some(({w,at})=>{const q=at(x,z);return q.s>-2&&q.s<w.open+.6&&Math.abs(q.r)<w.width/2+.6})
    }
    const n=Math.max(1,Math.round((length-1.6)/BAY)),step=(length-1.6)/n,posts:number[]=[],benches:number[]=[]
    for(let i=0;i<=n;i++){
      const s=.8+i*step,mid=s+step/2
      if(i<n&&!wood.strip)for(const e of lean?[lean]:[-1,1]){
        const r=lean?0:e*half*.5,h=lean?(LOW+HIGH)/2:LOW+(HIGH-LOW)*.5
        m.glow.axis(level(mid),r,h-.02,mid,.1,.05,1.3,glowing)
        m.lamp(at(r,h-.2,mid),9.5,42)
      }
      if(housed(s))continue
      posts.push(s)
      if(wood.post==='slab')m.axis(level(s),row,LOW/2,s,.6,LOW,.26,dark)
      else{
        m.post(at(row,0,s),.21,LOW,dark,.21,14)
        m.post(at(row,.02,s),.26,.3,foot,.26,14)
      }
      if(i%BENCH!==1||i===n||housed(mid)||housed(s+step))continue
      benches.push(mid)
      const long=step-.9,side=lean??1,p=level(mid)
      m.seats.push(at(row,0,mid))
      glass.axis(p,row,1.15,mid,.02,1.9,long,0x91bbc7)
      for(const e of [-1,1])m.axis(p,row,1.1,mid+e*long/2,.06,2.2,.06,dark)
      for(const e of lean?[side]:[-1,1]){
        m.axis(p,row+e*.3,.46,mid,.42,.07,long-.5,seat)
        for(const d of [-1,1])m.axis(p,row+e*.3,.21,mid+d*(long/2-.6),.34,.42,.08,dark)
      }
    }
    return (x:number,z:number)=>{
      const s=(x-pose.x)*pose.tx+(z-pose.z)*pose.tz,r=(z-pose.z)*pose.tx-(x-pose.x)*pose.tz-row
      return Math.abs(r)<.55&&posts.some(q=>Math.abs(q-s)<.4)||Math.abs(r)<.75&&benches.some(q=>Math.abs(q-s)<step/2-.3)
    }
  })
  const map=picture(),material=paint({vertexColors:false,map}),mesh=clad.add(root,material,'Puukatot')
  if(mesh){
    const dispose=mesh.userData.dispose
    mesh.userData.dispose=()=>{dispose();material.dispose();map.dispose()}
  }
  return blocks
}
