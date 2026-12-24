import type {Steps} from '../../../core/works.js'
import type {Batch,Point} from '../../parts/platforms/frame.js'
import {bronze,dark,light,lowerRoof,roof} from './finish.js'
import {plazaRoof,type SoukkaPlan} from './plan.js'

type Label='A'|'B'|'C'
/** The bronze fronts, the paving before them and the glazed door lanes. */
export function* soukkaDoors(solid:Batch,glass:Batch,
  signs:{face(a:Point,b:Point,h:number,plate:Label|`street ${Label}`):void},
  guide:(...path:Point[])=>void,{doors}:SoukkaPlan,closed:boolean):Steps<void>{
  for(const {at,front:facade,halfWidth:w,label,length,apron:right,leftEdge:left,depth,lanes,secondOffset} of doors){
    yield
    const ceiling=label==='B'?lowerRoof:roof
    const front=(batch:Batch,d:number,a:number,b:number,l:number,h:number,color:number)=>
      batch.quad(at(d,a,l),at(d,b,l),at(d,b,h),at(d,a,h),color)
    if(!closed){
      const rows=Math.ceil(length/.85),cols=Math.ceil((right-left)/1.24)
      for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
        const d=length*i/rows,t=length*(i+1)/rows,l=left+(right-left)*j/cols,r=left+(right-left)*(j+1)/cols
        solid.quad(at(d,l),at(d,r),at(t,r),at(t,l),(i+j)%2?0xb0aca8:0xaaa6a2)
        solid.quad(at(d,l,.003),at(d,r,.003),at(d+.016,r,.003),at(d+.016,l,.003),0x88847e)
      }
      for(const v of [left,right])
        solid.quad(at(0,v),at(length,v),at(length,v,-.95),at(0,v,-.95),0x837f7b)
      front(solid,length,left,right,-.95,0,0x837f7b)
      // The B roof belongs to the packed plaza. A and C have bronze soffits.
      const {canopy,header:h,left:outerLeft,right:outerRight,glassLeft,glassRight,top}=facade
      const jamb=(secondOffset??0)-w
      const panels=[0x66505a,0x6b555e,0x634d57,0x6e5861,0x68525c]
      function lining(l:number,r:number,low:number,high:number,d=.14){
        const count=Math.ceil((r-l)/.52)
        for(let i=0;i<count;i++){
          const a=l+(r-l)*i/count,b=l+(r-l)*(i+1)/count
          front(solid,d,a,b,low,high,panels[i%panels.length])
          front(solid,d+.005,a,a+.012,low,high,0x3b2e34)
        }
      }
      lining(outerLeft,outerRight,h,top)
      lining(outerLeft,glassLeft,-.45,h)
      lining(glassRight,outerRight,-.45,h)
      for(const [a,b] of [[glassLeft,jamb],[w,glassRight],...(secondOffset?[[secondOffset+w,-w]]:[])]){
        if(b-a<.1)continue
        front(solid,.14,a,b,-.18,.12,dark)
        front(glass,.14,a,b,.12,h,0x43616a)
        for(const v of [a,b-.05])front(solid,.15,v,v+.05,0,h,dark)
        front(solid,.15,a,b,1.02,1.05,0xcfd2d0)
        for(const y of [.08,2.4,h-.09])front(solid,.16,a,b,y,y+.06,dark)
      }
      if(label==='B'){
        // The Soukantie front is glazed well past the doors, with plant rooms behind.
        for(const [a,b] of [[-6.6,glassLeft],[glassRight,5.4]]){
          const n=Math.round((b-a)/1.35),w=(b-a)/n
          front(solid,.17,a,b,-.05,3.42,0x2f393d)
          for(let i=0;i<n;i++){
            front(solid,.175,a+i*w+.05,a+(i+1)*w-.05,.1,2.36,0x46555b)
            front(solid,.175,a+i*w+.05,a+(i+1)*w-.05,2.45,3.34,0x5a6b72)
          }
        }
        // Soffit under the triangular overhang, just below its packed fascia.
        const under=([x,z]:[number,number]):Point=>[x,31.745,z]
        const [p,q,r]=plazaRoof.map(under)
        solid.quad(p,q,r,r,0x57484a)
      }
      if(canopy){
        solid.quad(at(0,left,h),at(0,right,h),at(canopy,right,h),at(canopy,left,h),bronze)
        lining(left,right,h-.15,top,canopy)
        solid.quad(at(0,left,top),at(canopy,left,top),at(canopy,right,top),at(0,right,top),dark)
        for(const v of [left,right])
          solid.quad(at(0,v,h-.15),at(canopy,v,h-.15),at(canopy,v,top),at(0,v,top),0x57444c)
        for(let v=left+.45;v<right;v+=.9){
          const [x,y,z]=at(canopy*.62,v,h-.04)
          solid.box(x,y,z,.11,.025,.11,light)
        }
      }
    }
    if(closed&&secondOffset)front(glass,0,secondOffset+w,-w,0,ceiling,0x7d9ca9)
    for(const lane of lanes){
      yield
      const l=lane-w,r=lane+w
      if(closed)front(solid,0,l,r,0,2.45,dark)
      else guide(at(0,lane),at(length,lane))
      front(solid,0,l,r,2.45,ceiling,dark)
      if(!closed)front(solid,.14,l,r,2.45,ceiling,0x40393a)
      signs.face(at(-.05,l,2.55),at(-.05,r,2.55),.46,label)
      signs.face(at(.18,r,2.55),at(.18,l,2.55),.46,`street ${label}`)
      for(const v of [l,r]){
        const side=(batch:Batch,a:number,b:number,color:number)=>
          batch.quad(at(-depth,v,a),at(0,v,a),at(0,v,b),at(-depth,v,b),color)
        side(glass,.1,2.45,0x81a8ba)
        side(solid,0,.1,dark)
        side(solid,1.02,1.05,0xcfd2d0)
        side(solid,2.36,2.45,dark)
        for(const d of [0,-depth]){
          const [x,y,z]=at(d,v)
          solid.box(x,y,z,.065,2.47,.065,dark)
        }
      }
      for(const d of [-depth,-.04]){
        solid.quad(at(d,l,.012),at(d,r,.012),at(d+.035,r,.012),at(d+.035,l,.012),0x636569)
        front(solid,d,l,r,2.34,2.45,dark)
      }
    }
  }
}
