import type {Batch,Point} from '../stations/frame.js'
import type {TicketHall} from '../passage/hall.js'
import {KOIVUSAARI,LAUTTASAARI,RUOHOLAHTI} from './layout.js'
import type {WestPanels} from './panels.js'

const sides=[-1,1]
const steel=0x9ca5a8,ink=0x252731
const l=-3.8,r=2.16

function canopy(batch:Batch,hall:TicketHall,high:boolean){
  const {start:a,end:b,halfWidth:W,ceiling:H}=hall
  const n=high?28:16,bays=8
  const arch=(v:number)=>H-.88*v*v
  for(let i=0;i<n;i++){
    const u=i*2/n-1,v=(i+1)*2/n-1
    const p=(s:number,z:number,y=0):Point=>[s,arch(z)+y,W*z]
    batch.quad(p(a,u),p(a,v),p(b,v),p(b,u),0xe8e5de,[.69,.75,.98,1.08])
    for(const s of [a,b])batch.quad(p(s,u),p(s,v),[s,H+.006,W*v],[s,H+.006,W*u],0xc7c9c8)
    for(let k=0;k<bays;k++){
      const s=a+.16+(b-a-.32)*k/(bays-1)
      for(const d of [-.092,.092]){
        batch.quad(p(s+d,u,-.395),p(s+d,v,-.395),p(s+d,v),p(s+d,u),0xfdfbf7,[1.15,1.15,.62,.65])
      }
      batch.quad(p(s-.092,u,-.395),p(s-.092,v,-.395),p(s+.092,v,-.395),p(s+.092,u,-.395),0xebe8df,[.89,.94,.87,.82])
      if(k<bays-1&&i%2===0)batch.quad(p(s+.1,u,-.037),p(s+.1,u+.003,-.037),
        p(s+(b-a-.32)/(bays-1)-.1,u+.003,-.037),p(s+(b-a-.32)/(bays-1)-.1,u,-.037),0xbeb9b3)
    }
  }
  for(const z of [-W+.16,W-.16])for(let i=0;i<bays;i++){
    const s=a+.16+(b-a-.32)*i/(bays-1)
    batch.box(s,H-1.42,z,.17,.22,.29,steel)
    batch.box(s,H-1.24,z,.186,.06,.33,0xfffffb)
  }
}

export function westRoof(hall:TicketHall,plain:Batch,skin:WestPanels,high:boolean){
  const {start:a,end:b,halfWidth:W,ceiling:H,stationId:id}=hall
  const box=plain.box.bind(plain),span=b-a
  if(id===KOIVUSAARI)return canopy(plain,hall,high)
  if(id===LAUTTASAARI&&hall.activeExit==='B'){
    // A shadow gap divides the flared canopy above the drum from the
    // dark perforated shopping-centre ceiling over the validators.
    const seam=b-5.45
    for(let j=0;j<3;j++){
      const s=a+(seam-a)*j/3,t=a+(seam-a)*(j+1)/3
      for(const z of [-W,0])skin.panel('grid',[s,H,z],[s,H,z+W],[t,H,z+W],[t,H,z])
      for(let i=-2;i<=2;i++)box((s+t)/2,H-.055,i*2.18,.54,.041,.46,0xfffcf6)
    }
    plain.quad([seam,H,-W],[seam,H,W],[b,H,W],[b,H,-W],0xf4efe6,[.5,.51,.95,.94])
    box(seam,H-.15,0,.1,.15,W*2,ink)
    return
  }
  const harbour=id===RUOHOLAHTI
  const steps=harbour?6:4
  for(let i=0;i<steps;i++){
    const s=a+span*i/steps,t=a+span*(i+1)/steps
    for(const z of [-W,0])skin.panel('grid',[s,H,z],[s,H,z+W],[t,H,z+W],[t,H,z],harbour?0xf7f6f7:0xbabcd1)
    if(harbour){
      const offset=(s+t)/2
      box(offset,H-.055,-.78,.175,.057,8.35,0x151415)
      box(offset,H-.055,4.87,.175,.057,1.13,0x151415)
      plain.quad([offset-.066,H-.058,4.48],[offset-.066,H-.058,5.38],[offset+.066,H-.058,5.38],[offset+.066,H-.058,4.48],0xfffcf4)
      for(let j=0;j<5;j++){
        const d=-4.89+1.66*j
        plain.quad([offset-.066,H-.058,d],[offset-.066,H-.058,d+1.558],[offset+.066,H-.058,d+1.558],[offset+.066,H-.058,d],0xfdfeff)
      }
    }else{
      for(const d of [-4.25,-1.6,1.6,4.25])
        box((s+t)/2,H-.056,d,t-s-.34,.052,.095,0xffffff)
    }
  }
  if(harbour){
    box((a+b)/2,H-.21,4.21,span,.22,.48,0x3e3b3d)
    for(const u of [-2.7,-.9,.9]){
      const x=b-.83
      const color=u>0?0x2bf9e3:0xff6653
      for(const d of [-.22,.22])box(x,2.61,u+d,.031,H-2.61,.031,0x57524e)
      box(x,2.51,u,.157,.246,.74,0x3b4146)
      for(const d of [-.17,.17]){
        const lamp=(i:number,rad:number):Point=>[x-.083,2.64+Math.sin(i*Math.PI/6)*rad,u+d+Math.cos(i*Math.PI/6)*rad]
        for(let i=0;i<12;i++){
          plain.quad(lamp(i,0),lamp(i,.052),lamp(i+1,.052),lamp(i+1,0),0xffffff)
          plain.quad(lamp(i,.052),lamp(i,.093),lamp(i+1,.093),lamp(i+1,.052),color,[1.42,.23,.23,1.42])
        }
      }
      plain.quad([x-.38,H-.01,u-.062],[x-.38,H-.01,u+.062],[x+.525,H-.01,u+.062],[x+.525,H-.01,u-.062],
        color,[.067,.067,.16,.16])
    }
  }
}

// Continue the upper hall *over* the comb, creating an actual lightwell
// instead of closing each escalator immediately inside a symmetric tunnel.
// The panes turn around the angled edge of the Lauttis drum.
export function lightwell(hall:TicketHall,plain:Batch,skin:WestPanels,
  sample:(s:number)=>{y:number},count:number,end:number){
  const {end:start,stationId:id,ceiling:H}=hall
  const sea=id===KOIVUSAARI,mall=id===LAUTTASAARI&&hall.activeExit==='B'
  const height=sea?H-.15:H
  const steps=Math.round((sea?4.98:mall?5.1:6.16)*count/(end-start))
  const s=start+steps*(end-start)/count
  const rise=(u:number)=>sample(start).y-sample(u).y
  const roof=(u:number)=>height-Math.max(0,rise(u)+height-6.82)+rise(u)
  const lip=sea?3.5:mall?3.3:3.63
  const p=(u:number,y:number,d:number):Point=>[u,y+rise(u),d]
  const point=(u:number,z:number):Point=>[u,roof(u),z]
  const arc=(z:number)=>mall?.88*(1-((z+.82)/2.98)**2):0
  for(let i=0;i<steps;i++){
    const a=start+i*(end-start)/count,b=start+(i+1)*(end-start)/count
    if(id===RUOHOLAHTI){
      skin.panel('grid',point(a,l),point(a,r),point(b,r),point(b,l),0xdddbd7,undefined,[0,1,(i%6)/6,(i%6+1)/6])
      if(i%6===3){
        const x=(a+b)/2
        plain.quad(p(x-.08,height-.05,l+.14),p(x-.08,height-.05,r-.14),p(x+.08,height-.05,r-.14),p(x+.08,height-.05,l+.14),0xffffff)
      }
    }else{
      plain.quad(point(a,l),point(a,r),point(b,r),point(b,l),sea?0xe9e4db:0xeeeae2,[.87,.85,1.12,1.11])
      if(sea&&i%4===0){
        plain.quad(point(a,l),point(a,r),[a,roof(a)-.36,r],[a,roof(a)-.36,l],0xf9f8f6)
        plain.quad([a,roof(a)-.36,l],[a,roof(a)-.36,r],[a+.15,roof(a)-.29,r],[a+.15,roof(a)-.29,l],0xd0cdc9)
      }
    }
    for(const z of [l,r]){
      const open=mall&&z===l||id===RUOHOLAHTI&&z===l
      const q=(u:number,h:number):Point=>[u,h,z]
      const a0=open?rise(a)+.11:.24,b0=open?rise(b)+.11:.24
      plain.quad(q(a,-.3),q(b,-.3),q(b,b0),q(a,a0),open?0xb7b9b8:steel)
      const material=open?(mall?'view':'glass'):sea&&z===r?'slate':'tile'
      skin.panel(material,q(a,a0),q(b,b0),point(b,z),point(a,z),
        open?mall?0xf9fbff:0xb7afac:sea&&z===l?0xdce9f2:0xf2f2ef,open?mall?[.55,.61,1.12,1]:[.43,.42,.67,.64]:[.86,.89,1.1,1.05],
        [i/steps,(i+1)/steps,0,1])
      if(open&&i%3===0)plain.box(a,a0,z,.077,roof(a)-a0,.064,0x484644)
    }
  }
  if(id===RUOHOLAHTI)return {steps,s,lip,roof}
  const seg=mall?14:7
  for(let i=0;i<seg;i++){
    const a=l+(r-l)*i/seg,b=l+(r-l)*(i+1)/seg
    const A=s-arc(a),B=s-arc(b)
    const m=(x:number)=>lip+(sea?.66:1.36-arc(x)*.44)
    const u:Point=[A,m(a),a],v:Point=[B,m(b),b]
    skin.panel('view',u,v,point(B,b),point(A,a),sea?0xeeffff:0xfffcf7,[.84,.85,1.16,1.03],[i/seg,(i+1)/seg,.05,1])
    plain.quad([A,lip,a],[B,lip,b],v,u,mall?0xe4e1dd:0x242323,[.51,.55,.98,.89])
    if(mall)plain.quad([A,lip,a],[B,lip,b],[s,lip+(rise(s)-rise(B)),b],[s,lip+(rise(s)-rise(A)),a],ink)
    if(!mall||i%2===0)plain.box(A,m(a),a,.062,roof(A)-m(a),.064,steel)
    const y=(roof(A)+m(a))/2,t=(roof(B)+m(b))/2
    plain.quad([A-.015,y,a],[B-.015,t,b],[B-.015,t+.042,b],[A-.015,y+.042,a],0x7d8788)
  }
  return {steps,s,lip,roof}
}
