import type {Group} from 'three'
import type {Tile} from '../../town/ground/spatial.js'
import {cutStreetShell} from '../parts/access/shell-opening.js'
import {xyz,type Batch,type Point} from '../../render/mesh.js'
import {platformBoard} from './platform-boards.js'
import {end,entrances,run,type Run} from './airport-plan.js'
import {glowing} from './station-batch.js'

const steel=0x455158,white=0xe7e6dd,light=glowing
export function pavilion(root:Group,m:Batch,glass:Batch,upper:Run,name:string,street:Point[]){
  const avi=name==='Aviabulevardi'||name==='Tikkurilantie'
  const p=run(end(upper),end(upper,0,1))
  const front=avi?12.4:10,back=avi?-17:-26,lo=avi?-5.1:-7,hi=avi?8.7:7
  const height=avi?5.5:6.25,mid=(lo+hi)/2
  const door=street.at(-2)!
  const atDoor=avi?front:(door[0]-p.x)*p.tx+(door[2]-p.z)*p.tz
  const wall=(a:Point,b:Point)=>{
    const q=run(a,b),n=Math.ceil(q.length/1.48)
    const [x,y,z]=b
    glass.stripe(q,{...q,x,y,z},0,0,.1,0x68a2b3,height)
    for(let i=0;i<=n;i++)m.axis(q,0,height/2,q.length*i/n,.095,height,.09,steel)
    for(const h of [.15,1.08,2.54,height-.16])m.axis(q,0,h,q.length/2,.12,.105,q.length,steel)
  }
  m.axis(p,mid,height+.1,(front+back)/2,hi-lo+.68,.32,front-back+.65,white)
  for(const r of [lo,hi]){
    if(!avi&&r===hi){
      wall(xyz(p,r,0,back),xyz(p,r,0,atDoor-2))
      wall(xyz(p,r,0,atDoor+2),xyz(p,r,0,front))
    }else wall(xyz(p,r,0,back),xyz(p,r,0,front))
    for(let j=0;j<4;j++)m.axis(p,r,height-j*.12,(front+back)/2,.36,.065,front-back,steel)
    m.axis(p,r*.62,height-.12,(front+back)/2,.15,.07,front-back,light)
  }
  if(avi){
    for(const r of [lo,hi])wall(xyz(p,r,0,front),xyz(p,Math.sign(r)*2.65,0,front))
    m.axis(p,mid,height/2+1.6,front,hi-lo,height-3.2,.23,white)
    for(let i=0;i<16;i++){
      const arc=(j:number,r:number)=>xyz(p,r,height/2*(1-Math.cos(j*Math.PI/16)),back-2.8*Math.sin(j*Math.PI/16))
      m.quad(arc(i,lo),arc(i,hi),arc(i+1,hi),arc(i+1,lo),i%2?0x757a79:0x858582)
      m.beam(arc(i,lo),arc(i,hi),.056,.065,steel)
    }
    platformBoard(root,m,p,0,3.8,front+.18,'J','Aviapolis',name)
    m.axis(p,mid,height+.08,front+1.9,hi-lo+.65,.21,4.2,steel)
  }else{
    wall(xyz(p,lo,0,front),xyz(p,hi,0,front))
    wall(xyz(p,lo,0,back),xyz(p,hi,0,back))
    const entry=run(xyz(p,hi,0,atDoor),xyz(p,hi+1,0,atDoor))
    platformBoard(root,m,entry,0,3.64,.18,'J','Lentoasema','Flygplatsen · Airport')
    m.axis(entry,0,4.27,1.32,7.8,.21,3.4,steel)
    for(let s=back;s<front;s+=2)m.axis(p,mid,height+.42*Math.sin((s-back)*.15),s,hi-lo+.35,.2,.13,steel)
  }
}

export type Walk={axis:Run,left:number,right:number,steps:boolean}

// Close exposed edges of each landing. Adjacent runs punch out their own
// doorways, including both sides of the switchback on the same level.
export function enclose(m:Batch,walks:Walk[],accent:number){
  for(const w of walks){
    const {axis:p,left,right,steps}=w
    if(steps||p.y>41)continue
    const [x,y,z]=end(p)
    m.stripe(p,{...p,x,y,z},left,right,3.62,white)
    function edge(a:Point,b:Point){
      const q=run(a,b),n=Math.ceil(q.length/.25)
      const center=xyz(p,(left+right)/2,0,p.length/2)
      const outward=Math.sign((q.x-center[0])*(-q.tz)+(q.z-center[2])*q.tx)
      let start=0
      for(let i=0;i<=n;i++){
        const [u,h,v]=xyz(q,outward*.035,0,(i+.5)*q.length/n)
        const gap=i===n||walks.some(other=>{
          if(other===w)return false
          const t=other.axis,s=(u-t.x)*t.tx+(v-t.z)*t.tz,r=(v-t.z)*t.tx-(u-t.x)*t.tz
          return s>=-.005&&s<=t.length+.005&&r>=other.left-.005&&r<=other.right+.005&&
            Math.abs(h-t.y-t.rise*s/t.length)<(other.steps?3.5:.55)
        })
        if(!gap)continue
        if(start<i){
          const length=(i-start)*q.length/n,mid=(i+start)*q.length/(2*n)
          m.axis(q,0,1.8,mid,.13,3.66,length+.08,0xa7a6a2)
          m.axis(q,0,.35,mid,.16,.7,length+.08,steel)
          m.axis(q,0,2.58,mid,.17,.13,length+.08,accent)
          m.axis(q,0,3.33,mid,.17,.09,length+.08,light)
        }
        start=i+1
      }
    }
    for(const r of [left,right])edge(xyz(p,r),end(p,r))
    edge(xyz(p,left),xyz(p,right))
    edge(end(p,left),end(p,right))
  }
}

// OSM way 1006424521 crosses the terminal facade twice, at the rail link
// and again at the sliding doors to the bus forecourt.
export function fitTerminal(tile:Tile){
  if(tile.key!=='5_-86')return
  const street=entrances.find(e=>e.name==='Lentoasema')!.street
  const prisms=[1,2].map(i=>{
    const p=run(street[i],street[i+1]),half=i===1?5.84:2.6
    const vertices=[[-half,-1],[half,-1],[half,p.length+1.6],[-half,p.length+1.6]].map(([r,s])=>{
      const [x,,z]=xyz(p,r,0,s)
      return [x,z] as const
    })
    return {vertices,y:[48.85,i===1?54.3:52.55] as const}
  })
  return cutStreetShell(tile,{owner:'br18943528',tile:tile.key,sourceFaces:1034,
    sourceSha256:'053e32d24a4de2efa8b8ec0b91c28fda24e7674f940bdaad517f7414b5538743',prisms})
}
