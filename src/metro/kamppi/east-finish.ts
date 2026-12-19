import type {Group} from 'three'
import {paint} from '../stations/finishes.js'
import {Batch,type Point} from '../stations/frame.js'
import {eastHallContains,eastHallWithLift} from './east-lift-fit.js'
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
  const walls=withLift?eastHallWithLift:eastHall
  for(let i=1;i<walls.length-1;i++){
    const [u,v]=walls[i],[a,b]=walls[i+1]
    const original=i-(walls.length-eastHall.length)
    if(withLift&&i>=3&&i<=7||(a===lip&&u===lip)||(original>=8&&original<=14))continue
    const span=Math.hypot(a-u,b-v)
    if(span<2.6)continue
    const dx=(a-u)/span,dz=(b-v)/span
    const inside=eastHallContains(walls,(u+a)*.5-dz*.10,(v+b)*.5+dx*.10)?1:-1,nx=-dz*inside,nz=dx*inside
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
  const center=lip+2.87
  const path=(theta:number,r:number,h:number):Point=>[center+Math.cos(theta)*r*1.03,E+h,V+Math.sin(theta)*r]
  for(let i=0;i<64;i++){
    const a=Math.PI*i/32,b=Math.PI*(i+1)/32
    for(const [u,v,h,H,tint,l,r] of [[0,1.52,3.719,3.72,0x806956,.37,.85],[1.52,2.1,3.72,3.721,0xfff0cc,.4,1.55],
      [2.1,2.56,3.721,3.69,0xfff2d5,1.55,1.29],[2.56,2.57,3.69,3.48,0xe9e0c3,1.19,.67],
      [2.57,2.74,3.48,3.48,0xd3c4a4,1,.7],[2.74,2.75,3.48,3.768,0xbfb28e,.69,.43]]){
      const A=path(a,u,h),B=path(b,u,h),C=path(b,v,H),D=path(a,v,H)
      if([A,B,C,D].every(([u,,v])=>inEastHall(u,v)))detail.quad(A,B,C,D,tint,[l,l,r,r])
    }
  }
  for(let i=1;i<12;i++){
    const a=i*Math.PI/12
    const bolt=path(a,2.695,3.445)
    detail.box(bolt[0],bolt[1],bolt[2],.067,.04,.067,0x927f69)
    detail.box(lip+.174,E+3.56*Math.sin(a),V+2.677*Math.cos(a),.039,.044,.043,0x454239)
  }
  for(const x of [lip+.16,lip+.298]){
    detail.box(x,E+2.289,V,.076,.064,3.66,0x373837)
    detail.box(x,E+2.342,V,.088,.035,3.52,0xc9c9bf)
  }
  for(const s of ring){
    detail.box(lip+.305,E+2.324,V+s*1.33,.038,.125,.19,0x22252c)
    detail.box(lip+.332,E+2.369,V+s*1.33,.024,.047,.09,s<0?0x4ae8a6:0xff2916)
    for(let i=0;i<3;i++)detail.box(lip+1.54,E+.017,V+s*(.13+i*.81),2.88,.006,.026,0xd8d5c9)
  }
  const sun=typeof document==='undefined'?undefined:paint(256,256,c=>{
    c.fillStyle='#786339';c.fillRect(0,0,256,256)
    for(let i=0;i<16;i++)for(let j=0;j<16;j++){
      c.save()
      c.translate(i*16+8+1.29*Math.sin(j),j*16+8+1.19*Math.sin(i))
      c.rotate(.16*Math.sin(i+3*j))
      c.fillStyle='#ac792e';c.fillRect(-7,-6,14,14)
      c.fillStyle=['#cda94b','#cfb862','#eac150','#c6a45c'][(i*3+j*j)%4]
      c.fillRect(-7,-7,14,13)
      c.restore()
    }
  })
  const ceramic=new Batch(narinkkaWorld,sun)
  for(const i of [8,9,10,12,13]){
    const [x,z]=eastHall[i],[u,v]=eastHall[i+1]
    const p=(s:number,h:number):Point=>[x+(u-x)*s+.033,E+h,z+(v-z)*s+.039]
    const w=Math.hypot(u-x,v-z)
    ceramic.quad(p(0,.15),p(1,.15),p(1,2.68),p(0,2.68),sun?0xf9edd7:0xdcbf59,[.44,.69,1.09,.83],w/.79,3.2)
  }
  const trim=ceramic.finish(group)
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
  const finish=detail.finish(group)
  return ()=>{finish();trim();sun?.dispose()}
}
