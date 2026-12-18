import type {Group} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {eastHalf,eastHall,eastHead,eastLevel,eastV,eastVestibule,inEastHall,narinkkaWorld} from './east-fit.js'

type XZ=readonly [number,number]
const E=eastLevel

/** Non-contact finishes for the E level. The underlying authored walls
 * still determine walking, windows, and emergency deck separation. */
export function finishKamppiEastHall(group:Group,quality:'high'|'light',withLift=false){
  const detail=new Batch(narinkkaWorld),flat=(a:number,b:number,c:number,d:number,h:number,tint:number)=>
    detail.quad([a,h,c],[b,h,c],[b,h,d],[a,h,d],tint)
  const V=eastV,lip=eastHead
  const ring=([-1,1] as const)
  // Lay pale charcoal granite joints, clipping each axis-aligned stripe
  // to the hall outline. No coplanar extra floor or unbounded repeat.
  const scan=(at:number,axis:0|1)=>{
    const cross:number[]=[]
    for(let i=0;i<eastHall.length;i++){
      const a=eastHall[i],b=eastHall[(i+1)%eastHall.length]
      if((a[axis]>at)===(b[axis]>at))continue
      const d=axis===0?1:0,k=(at-a[axis])/(b[axis]-a[axis])
      cross.push(a[d]+(b[d]-a[d])*k)
    }
    return cross.sort((a,b)=>a-b)
  }
  for(const axis of [0,1] as const)for(let at=axis===0?-53.14:11.87;at<(axis===0?0:44.5);at+=.71){
    const hits=scan(at,axis)
    for(let i=0;i<hits.length-1;i+=2){
      const lo=hits[i]+.035,hi=hits[i+1]-.035
      if(hi-lo<.065)continue
      if(axis===0)flat(at-.011,at+.011,lo,hi,E+.007,0x777873)
      else flat(lo,hi,at-.011,at+.011,E+.007,0x777873)
    }
  }

  // Continuous framing, etched strips, and warm display shelves. They
  // are shallow recess cues on the existing partition, not false exits.
  for(let i=1;i<eastHall.length;i++){
    const [u,v]=eastHall[i],[a,b]=eastHall[(i+1)%eastHall.length]
    if(withLift&&i>=3&&i<=6||(a===lip&&u===lip)||(i>=8&&i<=13)||i===eastHall.length-1)continue
    const span=Math.hypot(a-u,b-v)
    if(span<2.6)continue
    const dx=(a-u)/span,dz=(b-v)/span
    const inside=inEastHall((u+a)*.5-dz*.10,(v+b)*.5+dx*.10)?1:-1,nx=-dz*inside,nz=dx*inside
    const p=(at:number,y:number,d=.018):Point=>[u+at*dx+nx*d,y,v+at*dz+nz*d]
    const rect=(l:number,r:number,y:number,Y:number,tint:number,d=.018)=>
      detail.quad(p(l,y,d),p(r,y,d),p(r,Y,d),p(l,Y,d),tint)
    const n=Math.ceil(span/3.54),width=span/n
    if(width<1.72)continue
    for(let j=0;j<n;j++){
      const l=j*width+.16,r=(j+1)*width-.14,m=(l+r)*.5
      const tint=[0x455659,0x505f5e,0x6a6756,0x4d595b][(i+j)%4]
      rect(l,r,E+.22,E+2.41,0x353d3d)
      rect(l+.052,r-.052,E+.27,E+2.32,tint,.027)
      rect(l+.14,r-.14,E+1.97,E+2.04,0xa39a81,.036)
      rect(l+.06,r-.06,E+.38,E+.418,0x7b8b83,.037)
      for(const off of [0,.47,1.02]){
        rect(l+.21,r-.18,E+.55+off,E+.585+off,0x938b74,.036)
        if((i+j)%3!==2&&off!==1.02){
          const count=quality==='high'?5:3,w=(r-l-.56)/count
          for(let a=0;a<count;a++){
            const u=l+.26+w*a
            rect(u,u+w*.69,E+.59+off,E+.70+off+.016*((i+j+a)%4),
              [0xd1bea0,0xa29d76,0x9ca69b,0x9a7558,0xb38d85][(i+j+a)%5],.041)
          }
        }
      }
      rect(m-.023,m+.023,E+.23,E+2.44,0x373f40,.056)
      rect(l+.27,r-.24,E+2.53,E+2.62,[0xf3e6c6,0xb9c8bd,0xd7c195][(i+j)%3],.039)
    }
  }

  // Close the visible gap above the arch without placing a wall across
  // it. The photograph shows a surrounding pale arch/cove, not open sky.
  const N=quality==='high'?32:20
  const arch=(a:number)=>[lip+.015,E+3.44*Math.sin(a),V+eastHalf*Math.cos(a)] as const
  for(let i=0;i<N;i++){
    const A=arch(Math.PI*i/N),B=arch(Math.PI*(i+1)/N)
    detail.quad([...A],[...B],[B[0],E+3.765,B[2]],[A[0],E+3.765,A[2]],0xb7b2a1)
  }
  for(let i=0;i<36;i++){
    const a=Math.PI*i/18,b=Math.PI*(i+1)/18,center=lip+2.09
    const path=(theta:number,r:number,h:number)=>[center+Math.cos(theta)*r*1.13,h,V+Math.sin(theta)*r] as Point
    const A=path(a,2.01,E+3.57),B=path(b,2.01,E+3.57),C=path(b,2.19,E+3.67),D=path(a,2.19,E+3.67)
    if([A,B,C,D].every(([u,,v])=>inEastHall(u,v))){
      detail.quad(A,B,C,D,0xf7ecd3)
      detail.quad(path(a,1.89,E+3.55),path(b,1.89,E+3.55),B,A,0xcec6a9)
    }
  }
  // Tactile strips stay out of the escalator comb and preserve its metal
  // sill. The short parallel direction starts at the physical entrance.
  for(let i=0;i<34;i++){
    const u=-.47-i*.19
    for(const d of ring)flat(u-.03,u+.03,eastVestibule+d*.123-.025,eastVestibule+d*.123+.025,E+.011,0xc0bdb0)
  }
  for(let i=0;i<20;i++){
    const v=V-1.92+i*.196
    for(const d of ring)flat(lip+.98+d*.088-.025,lip+.98+d*.088+.025,v-.029,v+.029,E+.013,0xd8b465)
  }
  return detail.finish(group)
}
