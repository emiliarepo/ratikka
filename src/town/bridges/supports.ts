import type {RenderBridge} from './profile.js'
import type {BridgeBatch} from './mesh.js'
import {frame} from './mesh.js'
import {length,profile,stations} from './profile.js'

const concrete=0xbbbdb7, shade=0x797e80, steel=0x425465, dark=0x293848
const sides=[-1,1]

// An eight-sided section. w is transverse, l runs along the alignment.
function ring(p:ReturnType<typeof frame>,x:number,y:number,z:number,w:number,l:number,cut=.23) {
  const a=w/2,b=l/2,c=Math.min(a,b)*cut
  return [[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]]
    .map(([u,v])=>p(x+u,y,z+v))
}

function vaults(b:RenderBridge,m:BridgeBatch) {
  const {quad,box}=m
  // Extrados blocks and radial joints are independent of the regular wall courses.
  for(const [a,end] of [[0,8.5],[24.5,29.5],[45.5,50.5],[66.5,75]]){
    const p=frame(b,(a+end)/2)
    box(p,0,-3.93,0,21.93,7,end-a,0x776157)
    for(const side of sides){
      const A=frame(b,a),B=frame(b,end),x=11*side
      quad(A(x,-7),B(x,-7),B(x,-.34),A(x,-.34),0xa48e80,'stone',[a/10,-1.75,end/10,-1.75,end/10,-.085,a/10,-.085])
      if(a>0 && end<75){
        const y=-b.points[Math.round((a+end)/150*(b.points.length-1))][1]
        m.loft(ring(p,side*10.86,y-1,0,2.1,4.91,.73),ring(p,side*10.86,y+1.6,0,1.8,4.48,.73),0x726057)
        box(p,side*10.95,y+1.64,0,1.8,.18,4.38,0x927c6c)
      }
    }
  }
  for(const center of [16.5,37.5,58.5]){
    const point=(i:number)=>{
      const t=i/25*2-1, s=center+t*8
      return {p:frame(b,s),s,h:-1.64-1.98*t*t,t}
    }
    for(let i=0;i<25;i++){
      const a=point(i),c=point(i+1)
      quad(a.p(-11,a.h),a.p(11,a.h),c.p(11,c.h),c.p(-11,c.h),0x685954,'stone',
        [a.s/10,0,a.s/10,5.5,c.s/10,5.5,c.s/10,0])
      for(const side of sides){
        const x=side*11
        quad(a.p(x,a.h),c.p(x,c.h),c.p(x,-.32),a.p(x,-.32),0xaf9989,'stone',
          [a.s/10,a.h/4,c.s/10,c.h/4,c.s/10,-.08,a.s/10,-.08])
        const stone=i%3===0?0xb5a497:i%3===1?0x9e8d81:0xb39c89
        const base=(t:ReturnType<typeof point>,d:number)=>t.p(x+side*.074,t.h,d)
        const top=(t:ReturnType<typeof point>,d:number)=>t.p(x+side*.074,t.h+(i===12 ? .86 : .62),d+t.t*.27)
        quad(base(a,.012),base(c,-.012),top(c,-.012),top(a,.012),stone)
        quad(a.p(x,a.h),c.p(x,c.h),base(c,0),base(a,0),0x51433f)
      }
    }
  }
}

function supportTop(b:RenderBridge,s:number,dir:number,extent:number) {
  const y=frame(b,s)(0)[1]
  // The concrete is level. The deck can climb along it and its cycle path
  // can be lower than the tracks. Keep the top below every strip.
  const back=Math.max(0,Math.min(length(b),s-dir*extent))
  let lip=-.23 // Leave at least 8 cm below the paving, including the overlap at the joint.
  for(const at of [s,back,...stations(b).filter(t=>(t-s)*(t-back)<0)]){
    const base=frame(b,at)(0)[1]-y
    for(const strip of profile(b,at).strips)lip=Math.min(lip,base+Math.min(strip.low,strip.high)-.08)
  }
  return lip
}

function abutment(b:RenderBridge,m:BridgeBatch,s:number,dir:number,depth:number) {
  const p=frame(b,s), mid=(b.right-b.left)/2, w=b.right+b.left
  const reach=2.2, inset=.015, h=-p(0)[1]-1
  const lip=supportTop(b,s,dir,reach+inset)
  depth=Math.min(depth,lip)
  m.box(p,mid,(h+depth)/2,-dir*(reach/2+inset),w-.12,depth-h,reach,0x858585)
  m.quad(p(-b.left,h),p(b.right,h),p(b.right,depth),p(-b.left,depth),0x989287,'stone',[0,h/4,w/8,h/4,w/8,depth/4,0,depth/4])
  for(const side of sides){
    const x=side<0?-b.left:b.right
    m.quad(p(x,h),p(x,h,-dir*reach),p(x,lip,-dir*reach),p(x,lip),0x928e87,'stone',[0,h/4,.3,h/4,.3,0,0,0])
  }
}

function portal(b:RenderBridge,m:BridgeBatch) {
  const short=b.left<5, L=length(b), w=b.left+b.right, mid=(b.right-b.left)*.5
  const reveal=short?2.45:5.8
  for(const dir of sides){
    const s=dir===1?reveal:L-reveal,p=frame(b,s)
    abutment(b,m,s,dir,-.86)
    const top=Math.min(-.27,supportTop(b,s,dir,reveal)), rib=top-.11
    m.loft(ring(p,mid,-2.16,-dir*.26,w-.4,.61),ring(p,mid,-.92,dir*.44,w-.4,2.08),concrete)
    for(const side of sides){
      const x=side===1?b.right-.32:-b.left+.32
      m.box(p,x,(top-6.69)/2,-dir*reveal/2,.67,top+6.69,reveal,short?0x958578:0x858b8e)
      for(let j=0;j<reveal*2;j++)m.box(p,x+side*.34,(rib-5.62)/2,-dir*(j+.5)/2,.1,rib+5.62,.085,short?0xa6937e:0x9eaaa9)
    }
  }
  for(let i=0;i<(short?2:5);i++){
    const p=frame(b,L/2),x=mid+(i-(short ? .5 : 2))*4.35
    m.box(p,x,-1.03,0,.36,.19,L-reveal*2,steel)
    m.box(p,x,-1.136,0,.18,.036,L-reveal*2-.45,0xffd493,'lamp')
  }
}

function girders(b:RenderBridge,m:BridgeBatch) {
  const main=b.kind==='cable', mid=(b.right-b.left)/2
  const bottom=main?-2.79:-1.89
  const top=main?-1.1:-.93
  const offset=main?4.95:4.4
  for(const side of sides){
    const r=mid+side*offset
    const section=main?[[r-.27,top],[r-.27,bottom+.17],[r-.47,bottom+.17],[r-.47,bottom],
      [r+.47,bottom],[r+.47,bottom+.17],[r+.27,bottom+.17],[r+.27,top]]:
      [[r-1.62,top],[r-.94,bottom+.13],[r-.74,bottom],[r+.74,bottom],[r+.94,bottom+.13],[r+1.62,top]]
    const n=b.points.length-1
    let prev
    for(let i=0;i<=n;i++){
      const p=frame(b,length(b)*i/n), line=section.map(([x,y])=>p(x,y))
      if(prev)m.loft(prev,line,main?[steel,shade,steel,dark,steel,shade,steel,dark]:0x909697,'plain',false)
      prev=line
    }
  }
  for(let s=4;s<length(b);s+=main?6.1:11){
    const p=frame(b,s), w=main?profile(b,s).right+b.left-.6:offset*2
    m.box(p,mid,(top+bottom)/2+.16,0,offset*2,top-bottom-.32,.23,main?dark:shade)
    if(main)for(const side of sides){
      const x=side===1?w-b.left:-b.left+.6,r=mid+side*offset
      m.quad(p(r,bottom+.27),p(x,top+.34),p(x,top+.58),p(r,top),steel)
    }
  }
}

function pier(b:RenderBridge,m:BridgeBatch,s:number){
  const p=frame(b,s),base=-p(0)[1],mid=(b.right-b.left)/2
  if(b.kind==='slab'){
    for(const x of [mid-6.1,mid,mid+6.1]){
      m.tube(p(x,base-1.7),p(x,-1.27),.55,0xa0a8ae,12)
      for(const y of [base+.45,-1.49])m.tube(p(x,y),p(x,y+.135),.592,0x606d74,12)
      m.tube(p(x,base-1.2),p(x,base+.24),.83,shade)
    }
    return
  }
  const main=b.kind==='cable', h=main?-2.8:-1.9
  const low=Math.min(base+1.22,h-.98)
  m.loft(ring(p,mid,base-2,0,5.2,3.98,.65),ring(p,mid,low,0,4.56,3.38,.55),shade)
  if(!main)m.box(p,mid,h-.43,0,8.75,.15,.25,dark)
  for(const side of sides){
    const x=mid+side*(main?4.95:4.4)
    m.loft(ring(p,mid+side*1.02,low-.29,0,2.29,3.31),ring(p,x,h-.18,0,main?2.38:2.86,2.08),concrete,main?'plain':'pier')
    m.box(p,x,h-.085,0,1.84,.24,1.79,dark)
    if(!main)m.box(p,x,h-.25,0,2.96,.21,2.24,0xb7b9b6)
  }
}

export function supports(b:RenderBridge,m:BridgeBatch){
  if(b.kind==='granite')return vaults(b,m)
  if(b.kind==='passage')return portal(b,m)
  if(b.kind!=='slab')girders(b,m)
  for(const s of b.piers)pier(b,m,s)
  for(const dir of sides)abutment(b,m,dir===1?2:length(b)-2,dir,-.31)
  if(b.kind==='finken'||b.kind==='slab'){
    const s=b.kind==='slab'?190:145, half=b.kind==='slab'?11:10
    for(const dir of sides)for(const sign of sides){
      const p=frame(b,s+dir*half), x=sign<0?-b.left:b.right
      m.box(p,x,-.72,0,.26,.88,.86,0x323d42)
      m.box(p,x,-.72,0,.29,.69,.66,sign*dir>0?0x40b676:0xe2412c,'lamp')
    }
  }
}
