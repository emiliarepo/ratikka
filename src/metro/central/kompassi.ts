import {pave,compassSize} from './paving.js'
import type {HallBatches,TicketHall} from '../passage/hall.js'
import type {Batch,Point} from '../stations/frame.js'
import {escalatorHeight} from '../escalator/index.js'

const warm=0xfff0cc,steel=0xb3bab8,dark=0x323132, light=0xfffaeb
const sides=[-1,1]

// Asematunneli overlooks the *same* lower room approached from either side.
// Use the tangent of the four-lane bank as the basis for the whole room, not
// the walker's instantaneous frame, which reverses halfway across the room.
export function compassFrame(p:{x:number;y:number;z:number;bearing:number},end:number){
  const u=Math.sin(p.bearing),v=Math.cos(p.bearing)
  return ([s,y,d]:Point):Point=>[p.x+u*(s-end)+v*d,p.y+y,p.z-v*(s-end)+u*d]
}

function sideFlight(b:Batch,end:number,z:number,active:boolean){
  const n=28
  for(const k of sides){
    const d=z+k*1.725
    b.box(end-9.16,.025,d,.13,.31,.16,0x59645f)
    b.box(end-9.23,.07,d,.024,.15,.13,0xffcf53)
  }
  const glow=(i:number)=>.57+.26*Math.cos((i-12)*.36)
  const p=(i:number,d:number,h:number):Point=>[end-1.6-7.5*i/n,3.4+escalatorHeight(7.5*i/n,7.5,-3.4)+h,z+d]
  for(let j=0;j<n;j++){
    const a=p(j,0,0),c=p(j+1,0,0)
    if(!active){
      b.box((a[0]+c[0])/2,0,z,7.5/n,a[1]+.018,3.58,0x737e80)
    }
    // Local under-handrail wash. The two panels inside the actual moving
    // bank stand clear of its lit brushes; the far bank has solid skirts.
    for(const d of [-1.725,0,1.725]){
      const l=glow(j),r=glow(j+1)
      if(!active)b.quad(p(j,d,.02),p(j+1,d,.02),p(j+1,d,.23),p(j,d,.23),0x526467)
      if(j===0||j===n-1)continue
      b.quad(p(j,d,.23),p(j+1,d,.23),p(j+1,d,.61),p(j,d,.61),0x41b784,
        [.14,.18,r,l])
      b.quad(p(j,d,.61),p(j+1,d,.61),p(j+1,d,.82),p(j,d,.82),0x41b784,
        [l,r,.22,.21])
      b.quad(p(j,d,.82),p(j+1,d,.82),p(j+1,d,.87),p(j,d,.87),0xb3bab8,[.4,.4,.83,.83])
      if(!active){
        b.quad(p(j,d-.08,.94),p(j+1,d-.08,.94),p(j+1,d+.08,.94),p(j,d+.08,.94),dark)
        b.quad(p(j,d,.87),p(j+1,d,.87),p(j+1,d,.94),p(j,d,.94),dark)
      }
    }
    for(const k of sides){
      const d=k*1.845
      b.quad([a[0],0,z+d],[c[0],0,z+d],p(j+1,d,.035),p(j,d,.035),steel,[.34,.31,.89,.92])
      b.quad(p(j,d,.035),p(j+1,d,.035),p(j+1,d,.12),p(j,d,.12),0x434a4f)
    }
  }
}

// The Citycenter side is not another run of shop windows. The stair fills
// most of the opening; a pair of much narrower side belts flank a central
// support with a display. Model this sightline, not another travel portal.
function citycenter(b:Batch,x:number){
  const box=b.box.bind(b)
  const d=-12.39,w=5.56,run=7.1,h=3.4
  const p=(u:number,t:number,y:number):Point=>[x+u,y+t*h,d-t*run]
  box(x,0,d-run-2.34,w*2,6.69,.13,0x44403d)
  box(x,3.22,d-run-1.11,w*2,.18,2.38,0xcac0ae)
  box(x,6.47,d-run/2-1.32,w*2,.19,run+2.7,0xb7af9f)
  for(let i=0;i<20;i++){
    box(x,h*i/20-.008,d-run*(i+.5)/20,7.36,.18,run/20,0xad9f89)
    box(x,h*(i+1)/20-.03,d-run*i/20,7.37,.029,.048,0xe3d9b6)
  }
  for(const k of sides){
    const u=k*4.68
    box(x+k*w,0,d-run/2-1.25,.18,6.7,run+2.5,0x997c67)
    for(let i=0;i<26;i++)box(x+u,0,d-run*(i+.5)/26,1.3,(i+1)*h/26,run/26,0x626568)
    for(const z of [-.74,.74]){
      b.quad(p(u+z,0,0),p(u+z,1,0),p(u+z,1,.94),p(u+z,0,.94),0x526862,[.4,.51,1.3,1.1])
      b.quad(p(u+z,0,.94),p(u+z,1,.94),p(u+z,1,1.03),p(u+z,0,1.03),0x222328)
    }
    for(const r of [.69,3.66]){
      const z=k*r
      b.quad(p(z,0,.95),p(z,1,.95),p(z,1,1),p(z,0,1),0xddd4c6)
      for(let j=0;j<=4;j++)box(x+z,j*h/4,d-run*j/4,.049,1,.049,steel)
    }
    for(const l of [.74,3.76]){
      box(x+k*l,5.92,d-run-1.45,2.73,.077,.19,light)
      box(x+k*l,3.42,d-run-2.21,2.63,2.32,.08,0x748681)
    }
    box(x+3*k,6.4,d-1.48,4.1,.07,.45,light)
    box(x+3*k,6.4,d-4.9,4.1,.07,.45,light)
    box(x+2.66*k,5.68,d-.35,3.9,.26,.24,0xdc4526)
    box(x+2.66*k,5.51,d-.35,3.9,.17,.24,light)
    for(const z of [.82,4.49])box(x+k*z,5.94,d-.35,.042,.65,.042,steel)
  }
  for(let j=0;j<20;j++){
    const pt=(i:number,y:number):Point=>[x+.48*Math.cos(i*Math.PI/10),y,d-2.41+.48*Math.sin(i*Math.PI/10)]
    const v=.88+.35*Math.cos(j*Math.PI/10)
    b.quad(pt(j,1),pt(j+1,1),pt(j+1,6.47),pt(j,6.47),0xc7ab8a,[.55*v,.55*v,v,v])
  }
  box(x,2.43,d-1.93,1.02,1.42,.12,0x243b51)
  for(let j=0;j<9;j++)box(x,2.52+j*.144,d-1.86,.89,.06,.02,0x5dbfff)
}

export function kompassitaso(hall:TicketHall,{plain:b,tiles,lining,hallSigns}:HallBatches,high:boolean){
  const e=hall.end,a=e-compassSize.length,x=(a+e)/2,w=compassSize.halfWidth,h=hall.ceiling
  const box=b.box.bind(b)
  const label=(p:Point,q:Point,height:number,row:number)=>
    hallSigns.quad(p,q,[q[0],q[1]+height,q[2]],[p[0],p[1]+height,p[2]],0xffffff,undefined,1,.196,1-(row+1)/5+.002)
  pave(tiles,hall)
  for(const k of sides){
    // Side banks climb towards the upper shopping level; only the selected
    // route is interactive. The other bank is visible across the atrium.
    const active=k===(hall.activeExit==='A'?1:-1)
    const z=10.45*k
    sideFlight(b,e,z,active)
    box(e-.8,0,z,1.6,3.4,3.7,0x8c8178)
    if(!active){
      box(e,3.4,z,.16,3.26,3.7,dark)
      label([e-.1,4.52,z-1.26],[e-.1,4.52,z+1.26],.47,4)
    }
    const edge=k*12.39
    const opening=e-15.88
    const spans=k>0?[[a,e]]:[[a,opening-5.56],[opening+5.56,e]]
    if(k<0)citycenter(b,opening)
    for(const [left,right] of spans){
      const mid=(left+right)/2,total=right-left
      box(mid,0,k*w,total,h,.16,0x715f55)
      box(mid,2.7,k*(w-1.46),total,.7,2.92,0xb7a694)
      box(mid,3.4,edge,total,.1,.15,steel)
      box(mid,4.36,edge,total,.07,.095,steel)
      // Keep glass bay edges thin. An opaque guard hides shops from below.
      for(let u=left+.22;u<right;u+=1.17)box(u,3.44,edge,.045,.93,.055,steel)
      box(mid,2.68,edge,total,.047,.18,0x9d8b7c)
    }
    for(const level of [0,3.4]){
      const glass=k*(w-.32)
      for(let j=0;j<20;j++){
        const s=a+.695+j*1.39
        if(k<0&&Math.abs(s-opening)<6.21)continue
        if((j<4&&k===1)||(j>13&&level>0)){
          // A shallow blue-white light box between the darker wood returns.
          if(j===2||j===15){
            box(s,level+.08,glass,.96,2.15,.42,0x35312f)
            const f=glass-k*.23
            b.quad([s-.43,level+.16,f],[s+.43,level+.16,f],[s+.43,level+2.17,f],[s-.43,level+2.17,f],
              j===2?0xa9d0dc:0xf9dda4,[.38,.58,1.36,1.22])
            for(let u=0;u<4;u++)box(s,level+1.93-u*.11,f-k*.018,.58,.033,.026,light)
          }
          box(s,level,glass,1.39,2.68,.37,0x64584d)
          if(j%4===0)box(s,level,glass-k*.56,.75,2.71,1.65,0xaf9e91)
          continue
        }
        box(s,level+.04,glass,1.382,2.6,.18,dark)
        const d=glass-k*.11
        b.quad([s-.64,level+.1,d],[s+.64,level+.1,d],[s+.64,level+2.4,d],[s-.64,level+2.4,d],j%4?0x9d947d:0x56828f,
          [.29,.31,1.62,1.27])
        box(s,level+2.19,d-k*.034,1.17,.063,.036,light)
        if(high)for(let l=0;l<3;l++){
          box(s,level+.48+l*.37,d-k*.022,1.24,.043,.031,0x544d46)
          for(let t=0;t<5;t++)box(s+(t-2)*.23,level+.53+l*.37,d-k*.023,.17,.12+.04*((t+j*l)%3),.028,
            [0xb65347,0xd1ae69,0x79929a,0xd9d3b6][(t+l+j)%4])
        }
      }
      for(let i=0;i<4;i++){
        const c=a+3.475+6.95*i
        if(k<0&&Math.abs(c-opening)<9.02)continue
        box(c,level+2.38,k*(w-.47),6.93,.31,.22,level?0xb8291b:[0x935445,0x25516b,0x875035,0x7d2223][i])
        if(level&&i===1)label([c-k*1.94,level+2.34,k*(w-.592)],[c+k*1.94,level+2.34,k*(w-.592)],.41,0)
      }
    }
    // The upper retail floor bridges the four escalators at their top.
    box(e-.75,2.76,k*4.29,1.5,.64,8.58,0x9e8e7c)
    box(e-.75,2.76,k*13.8,1.5,.64,3,0x9e8e7c)
    for(const [lo,hi] of [[3.82,8.58],[12.32,w]]){
      const d1=k*lo,d2=k*hi
      lining.quad([e,0,d1],[e,0,d2],[e,3.4,d2],[e,3.4,d1],0x997d6b,[.78,.74,1.1,1.1],(hi-lo)/2,1.5)
      box(e,3.4,(d1+d2)/2,.18,h-3.4,hi-lo,0x6e6354)
      if(lo===3.82){
        box(e-.095,0,k*6.19,.13,2.7,4.66,0x35312e)
        for(let l=0;l<3;l++){
          const v=k*(4.68+l*1.25)
          box(e-.17,.76,v,.04,1.56,1.19,0xe3ddc9)
          box(e-.2,2.05,v,.026,.26,1.16,0xc43821)
          for(let t=0;t<6;t++)box(e-.205,1.84-t*.164,v,.032,.042,.91,0x847b73)
        }
      }
    }
    for(const dx of [3.1,15.15]){
      const u=e-dx,d=k*6.44,n=high?28:12
      for(let i=0;i<n;i++){
        const p=(j:number,y:number,r:number):Point=>[u+r*Math.cos(j*2*Math.PI/n),y,d+r*Math.sin(j*2*Math.PI/n)]
        // Polished stone ring benches.
        const rad=dx>10?1.31:.56
        if(dx>10){
          b.quad(p(i,.46,rad),p(i+1,.46,rad),p(i+1,.46,.48),p(i,.46,.48),0xc7bbac)
          b.quad(p(i,.29,rad),p(i+1,.29,rad),p(i+1,.46,rad),p(i,.46,rad),0x8c8173)
          b.quad(p(i,.01,1),p(i+1,.01,1),p(i+1,.29,1),p(i,.29,1),0x584e45)
        }
        for(const [lo,hi,r,c] of [[0,.21,.53,dark],[.21,.88,.48,steel],[.88,h,.465,0xd4cec6]]){
          const l=.76+.25*Math.sin(i*2*Math.PI/n)
          b.quad(p(i,lo,r),p(i+1,lo,r),p(i+1,hi,r),p(i,hi,r),c,[l*.7,l*.7,l,l])
        }
      }
    }
  }
  // From the ticket readers looking back: a food counter and seating on
  // the left, corner kiosk on the right, and a longer shop above both.
  // Unequal depths here are as important as the changing shop widths.
  box(a,0,0,.2,h,2*w,0x423e37)
  box(a+1.65,2.58,0,3.3,.82,2*w,0x93806e)
  box(a+3.26,4.36,0,.084,.085,2*w,steel)
  box(a+3.26,3.46,0,.083,.061,2*w,steel)
  for(let i=-11;i<=11;i++){
    const z=i*1.35
    box(a+3.26,3.4,z,.06,1,.063,steel)
    box(a+3.27,2.62,z,.072,.77,.021,0x5b4b42)
  }
  function stock(y:number,z:number,base:number,width:number,rows:number){
    const c=a+base
    b.quad([c,y,z-width/2],[c,y,z+width/2],[c,y+2.29,z+width/2],[c,y+2.29,z-width/2],
      0xf3dcaa,[.31,.5,1.1,1.39])
    box(c+.11,y+2.12,z,.15,.056,width*.93,light)
    for(let i=0;i<rows;i++){
      const v=y+.42+i*.38
      box(c+.14,v,z,.31,.06,width,0x6a6259)
      if(high)for(let k=0;k<8;k++)box(c+.19,v+.06,z+width*(k-3.5)/8,.18,.16+.044*((k+i)%3),width/9,
        [0x5f695e,0x8e452a,0x354967,0xd3c599,0xf5b859,0xc86443][(k+i*3)%6])
    }
  }
  for(let i=0;i<10;i++){
    const z=-5.8+i*1.83
    stock(3.47,z,.26,1.82,i%3?4:3)
    if(i%2===0)box(a+1.06,3.42,z-.91,.082,2.66,.08,steel)
    if(i<4)box(a+1.29,3.48,z,.54,.75,1.74,0x5b6966)
  }
  box(a+1.79,5.97,2.14,.91,.65,20.8,0xc8b9a7)
  box(a+2.23,5.77,2.14,.23,.27,20.8,0xbc291d)
  box(a+1.73,5.53,2.14,.61,.05,19.8,light)
  for(const d of [6,-.52,-6]){
    label([a+2.36,5.77,d+1.55],[a+2.36,5.77,d-1.55],.28,0)
  }
  // Metal-framed upper passage opening; offset from the kiosk downstairs.
  for(const z of [-8.41,-12.04,12.76]){
    box(a+1.54,3.42,z,2.47,3.21,.29,0xb7ad9c)
    box(a+1.59,3.43,z,2.49,.18,.31,0x494740)
  }
  box(a+.22,3.72,-10,.18,2.14,3.32,0x464748)
  for(const d of [-11.23,-10.07,-8.9]){
    box(a+.38,3.6,d,.18,2.51,.045,steel)
    box(a+.51,5.56,d,.12,.19,.94,0x8ca79b)
    box(a+1.6,5.92,d,.15,.06,.98,0xfff8ec)
  }
  box(a+1.14,6,-10,.25,.085,2.59,light)
  // Recessed, lit bays: separate the order counter, open seating room
  // and kiosk instead of treating the whole lower storey as shelf fronts.
  function face(u:number,y:number,d:number,width:number,height:number,tint:number,l:number,r:number){
    const left=d+width/2,right=d-width/2
    b.quad([a+u,y,left],[a+u,y,right],[a+u,y+height,right],[a+u,y+height,left],
      tint,[l*.37,r*.46,r,l])
  }
  face(.14,.02,6.59,10.36,2.54,0xb7af97,1.23,1.71)
  face(.14,.02,-1.43,5.66,2.54,0xd4c59e,1.49,2.29)
  face(.14,.02,-7.77,6.91,2.54,0xfadca4,2.33,1.72)
  for(const d of [11.77,6.49,1.51,-4.32,-10.95]){
    box(a+1.78,0,d,3.26,2.6,.18,0xa39c8b)
    box(a+3.46,.02,d,.16,2.55,.21,steel)
  }
  for(const d of [9.18,3.91,-1.47,-7.69]){
    box(a+1.91,2.52,d,3.1,.048,4.7,0xf0dcbd)
    for(const u of [.86,2.6]){
      box(a+u,2.43,d,.36,.065,4.18,light)
      b.quad([a+u-.18,2.42,d-2.09],[a+u+.18,2.42,d-2.09],
        [a+u+.18,2.42,d+2.09],[a+u-.18,2.42,d+2.09],light,[1.35,1.35,1.35,1.35])
    }
  }
  for(const d of [9.18,3.91]){
    box(a+1.52,0,d,2.08,.14,4.17,0x343338)
    box(a+1.52,.12,d,2.1,.86,4.18,0xa01e17)
    box(a+1.63,.98,d,2.12,.071,4.48,steel)
    face(2.58,.12,d,4.16,.8,0xa41f1d,1.31,1.18)
    box(a+.61,1.54,d,.29,.69,4.51,0x252928)
    for(let j=0;j<5;j++){
      const z=d+(j-2)*.878
      face(.78,1.59,z,.83,.57,[0xb53429,0x533425,0x3c5450,0x914129,0x6a462f][j],1.22,1.51)
      face(.79,2.065,z,.57,.046,light,1.4,1.4)
      if(high){
        for(let l=0;l<3;l++)face(.79,1.86-l*.078,z-.206,.32,.032,light,1.64,1.46)
        face(.79,1.68,z+.17,.31,.26,0xfbd483,1.79,1.49)
        face(.81,1.79,z+.17,.33,.053,0x932621,1,1)
      }
    }
    for(const z of [d-1.09,d+1.09]){
      box(a+2.2,1.06,z,.28,.33,.51,0x403f3c)
      face(2.36,1.15,z,.43,.21,0x70c9d4,1.42,1.13)
      box(a+2.26,1.39,z,.14,.037,.53,steel)
    }
  }
  box(a+2.48,2.22,3.67,1.67,.37,16.12,0xc1aa90)
  face(3.36,2.23,3.67,16.12,.33,0xfff0d7,1.4,1.46)
  for(const d of [-2.64,.52,3.68,6.84,10])label([a+3.4,2.24,d+1.48],[a+3.4,2.24,d-1.48],.32,3)
  // Blue information panel and lightbox above the glazed dining bay.
  box(a+3.71,2.59,.48,.21,.76,1.84,0x263344)
  face(3.83,2.62,.48,1.72,.68,0x2353ae,1.93,2.31)
  for(let i=0;i<6;i++)for(const d of [1.09,.39,-.08])
    face(3.85,2.7+.094*i,d,d===.39?.71:.21,.035,0xadceff,1.16,1.5)
  for(const d of [-.35,-1.89,-3.43]){
    for(const u of [.85,3.99]){
      box(a+u,0,d,.1,.42,.61,steel)
      box(a+u,.41,d,.53,.086,.81,0x55413b)
      box(a+u+(u>1?1:-1)*.25,.49,d,.052,.42,.8,0x704637)
    }
    box(a+2.38,0,d,.15,.69,.15,dark)
    box(a+2.38,.69,d,1.43,.072,1.2,0xdfd7bf)
    box(a+2.37,1.86,d,.08,.54,.08,steel)
    box(a+2.37,1.8,d,.37,.11,.43,0xf0d594)
    face(2.57,1.79,d,.43,.084,0xfff9cd,1.7,1.76)
    box(a+4.49,.02,d-.76,.075,2.19,.054,steel)
  }
  face(.31,.66,-1.36,5.43,.98,0xab9b82,1.1,1.6)
  face(.36,1.13,-1.36,5.43,.13,0xaa271b,1,.95)
  // Offset, yellow-lit kiosk with an opening between a return stack
  // and the narrow row of glass-fronted coolers on the side wall.
  for(let i=0;i<4;i++)stock(.04,-5.43-i*1.43,.31,1.42,5)
  for(const d of [-6.01,-9.22])stock(.02,d,2.67,1.19,4)
  for(const d of [-10.19,-11.23,-12.27]){
    box(a+1.71,.01,d,2.79,2.58,1.03,0xd6cdbd)
    face(3.12,.21,d,.92,2.03,0xabced5,1.2,1.52)
    face(3.16,1.89,d,.85,.29,0xf9eedf,1.2,1.51)
    for(let i=0;i<5;i++){
      face(3.14,.36+i*.31,d,.84,.18,i%2?0x5586a5:0x5f837d,1.43,1.72)
      face(3.15,.32+i*.31,d,.88,.03,light,1.4,1.43)
    }
    box(a+3.19,.86,d-.32,.031,.62,.045,steel)
  }
  box(a+2.1,2.23,-7.76,2.49,.4,6.1,0xeacf55)
  face(3.39,2.23,-7.76,6.1,.4,0xffcf3c,1.35,1.46)
  box(a+3.4,2.16,-7.31,.13,.45,3.37,0x295a95)
  label([a+3.48,2.19,-5.7],[a+3.48,2.19,-8.92],.42,2)
  box(a+2.07,.05,-7.63,.61,.89,1.29,0x26508d)
  box(a+2.15,.94,-7.63,.84,.1,1.39,0xe1dfd7)
  box(a+2.42,1.04,-7.63,.2,.44,.69,dark)
  face(2.53,1.18,-7.63,.66,.28,0xffe6a3,1.1,1.24)
  for(const k of sides){
    // Readers, raised machine hood and blue screen on the far side of the
    // side-bank return, beyond the player collision tube.
    for(let i=0;i<2;i++){
      const d=k*(12.67+i*.95)
      box(e-9.62,.03,d,.64,1.81,.87,0x235c98)
      box(e-9.64,1.84,d,.67,.21,.9,0x689aca)
      box(e-9.97,.1,d,.048,.51,.86,0xdedbc8)
      box(e-9.96,.87,d,.035,.68,.59,0x7bb6d7)
      box(e-9.98,.65,d,.036,.065,.37,steel)
    }
  }
  // Distinctive low coffer grid over the two storeys; broad panel and
  // columns frame the bank. Use helpful wayfinding, not a copied advert.
  box(x,h,0,e-a,.1,w*2,0x302d28)
  for(let i=0;i<=14;i++)box(a+i*(e-a)/14,h-.23,0,.23,.23,w*2,0x9e958a)
  for(let j=-8;j<=8;j++){
    const d=j*w/8
    box(x,h-.23,d,e-a,.23,.23,0x998e81)
    if(Math.abs(j)===6||Math.abs(j)<=2)for(let t=a+1;t<e-1;t+=1.986)if(t<a+5||t>e-6||Math.abs(j)===6)b.quad([t-.64,h-.24,d-.24],[t+.64,h-.24,d-.24],[t+.64,h-.24,d+.24],[t-.64,h-.24,d+.24],light,[1.21,1.21,1.21,1.21])
  }
  box(e,3.4,0,.2,3.26,8.6,0x584c40)
  for(let i=-5;i<=5;i++){
    box(e-.17,4.11,i*1.42,.09,2.14,1.34,dark)
    box(e-.229,4.58,i*1.42,.025,1.43,1.23,i%2?0x988369:0x6e8588)
    box(e-.242,5.78,i*1.42,.026,.057,1.29,warm)
    box(e-.242,6.05,i*1.42,.026,.23,1.42,0xba301b)
  }
  // Lower and wider than a conventional wayfinding board. Keep the two
  // blue side panels but don't invent departure times or copy adverts.
  box(e-1.6,2.64,0,.27,2.16,11.43,dark)
  label([e-1.75,2.74,-4.21],[e-1.75,2.74,4.21],1.96,1)
  for(const k of sides){
    const d=k*4.87
    box(e-1.75,2.74,d,.06,1.96,1.25,0x2d78bb)
    for(let i=0;i<8;i++){
      const y=2.84+i*.237
      box(e-1.79,y,d,.017,.031,1.21,0x83aacc)
      box(e-1.79,y+.08,d-.43,.016,.063,.149,0xeeecdd)
      box(e-1.79,y+.08,d+.01,.016,.068,.25+.045*((i+2)%4),0xd6edfe)
    }
  }
  for(let i=-4;i<=4;i++)box(e-1.61,4.8,i*1.24,.042,1.52,.045,steel)
  for(const {s,offset:z} of hall.fixtures){
    box(s,0,z,.17,1.11,.16,steel)
    box(s-.013,1.11,z,.25,.29,.26,0x007abe)
    box(s-.15,1.17,z,.025,.13,.19,0xaad6e6)
  }
  for(const k of sides)for(const d of [1.82,3.88]){
    const z=k*d
    for(const t of [1.55,3.44])box(e-t,0,z,.055,1.08,.055,steel)
    box(e-2.5,.99,z,1.96,.07,.067,steel)
    box(e-2.5,.59,z,1.85,.29,.031,0x507485)
  }
}
