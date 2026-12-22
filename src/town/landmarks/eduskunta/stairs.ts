import {Batch} from '../../../render/mesh.js'
import {cheek,doorLine,landing,lower,middle,upper,portico,rails,railInset,treadHeight,wingEnd} from './ground.js'
import {block,metal,panel,shade} from './stone.js'

const granite=[0xbab4af,0xb7afaa,0xb5afab,0xb8b3ad,0xbdb6b0]
const side=0xa5938a
function riser(m:Batch,w:number,bottom:number,y:number,v:number,i:number,detail:boolean){
  if(!detail)return panel(m,0,2*w,bottom,y,v,granite[i%granite.length])
  // Small variations between adjacent slabs, with no superimposed seam planes.
  let a=-w
  for(let j=0;a<w;j++){
    const b=Math.min(w,a+(j===0&&i%2?1.18:2.35))
    panel(m,(a+b)/2,b-a,bottom,y,v,granite[(i*3+j*2)%granite.length])
    a=b
  }
}

export function stairs(m:Batch,detail:boolean){
  for(const [f,rear] of [[lower,middle.front],[middle,upper.front],[upper,-2.85]] as const){
    const w=f.half
    for(let i=0;i<f.count;i++){
      const v=f.front-i*f.tread,b=i===f.count-1?rear:v-f.tread
      const y=f.base+(i+1)*f.rise,bottom=i===0&&f===lower?11.85:y-f.rise
      // One open sawtooth surface. No stack of overlapping granite boxes.
      riser(m,w,bottom,y-.014,v,i,detail)
      m.quad([-w,y-.014,v],[w,y-.014,v],[w,y,v-.017],[-w,y,v-.017],0xbdb8b3)
      m.quad([-w,y,v-.017],[w,y,v-.017],[w,y,b],[-w,y,b],granite[(i*3)%granite.length])
      // Behind the lower doors the wing walls already meet the steps up to the terrace.
      const base=v<=doorLine?18.5:11.8,end=v>doorLine?Math.max(b,doorLine):b
      if(y>base)for(const x of [-w,w]){
        m.quad([x,base,v],[x,y-.014,v],[x,y,v-.017],[x,base,v-.017],side)
        m.quad([x,base,v-.017],[x,y,v-.017],[x,y,end],[x,base,end],side)
      }
    }
    if(f===upper)continue
    for(const x of rails){
      const count=f===lower?4:6
      const start=f.front-railInset,end=f.last-railInset
      m.beam([x,f.base+1.03,start],[x,f.top+.93,end],.055,.058,metal)
      for(let j=0;j<=count;j++){
        const v=start+(end-start)*j/count,y=treadHeight(f,v)
        const h=f.base+1.03+(f.top-f.base-.1)*j/count
        m.post([x,y-.04,v],.026,h-y+.04,metal,.026,5)
      }
    }
  }
  for(const s of [-1,1]){
    const a=s*portico,b=s*wingEnd,v=middle.front
    m.quad([a,landing,v],[b,landing,v],[b,landing,doorLine],[a,landing,doorLine],granite[0])
    m.quad([b,11.65,v],[b,landing,v],[b,landing,doorLine],[b,11.65,doorLine],side)
    // Sloping outer cheeks close the wide lower flight against the lawn.
    const u=s*(lower.half-cheek/2)
    m.beam([u,lower.base+lower.rise+.1,lower.front],[u,landing+.1,lower.last],cheek,.13,shade)
    block(m,u,cheek+.026,landing-.14,landing+.16,middle.front-.018,lower.last+.018,side)
    m.quad([b,11.65,middle.front],[s*lower.half,11.65,middle.front],
      [s*lower.half,lower.top,middle.front],[b,lower.top,middle.front],side)
  }
}
