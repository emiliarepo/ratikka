import {lerp3,type Point} from '../../../render/mesh.js'
import {taxi,type Plan} from './site.js'
import {aluminium,at,blue,box,frame,green,light,panel,pearl,seal,steel,smoke,type Shell} from './finish.js'

function doors({metal:m,glass:g,lights:l,detail}:Shell){
  // Separate arrival and departure vestibules, on either side of the
  // timber-clad core. The dark lintel carries three languages per bank.
  for(const [left,bay] of [[15,2.6],[-1,14/3]]){
    const end=left-3*bay
    panel(m,[left,-.09],[end,-.09],6.53,7.53,seal)
    for(let i=0;i<3;i++){
      const a=left-i*bay,b=a-bay,mid=(a+b)/2
      panel(g,[a,0],[b,0],2.65,6.53,smoke)
      panel(m,[a,-.102],[b,-.102],6.69,7.38,frame)
      for(const x of i===2?[a,mid,b]:[a,mid])box(m,x,-.067,.096,.156,2.76,6.61,frame)
      if(detail&&bay>3)for(const x of [mid-1.11,mid+1.11]){
        box(m,x,-.067,.094,.156,2.76,6.57,frame)
        box(m,x,-.163,.044,.061,4.52,5.22,aluminium)
      }
      if(detail){
        for(const y of [4.67,4.73])panel(m,[a,-.04],[b,-.04],y,y+.023,0xa8bec4)
        panel(l,[a-.18,-.127],[b+.18,-.127],6.55,6.598,light)
        box(m,mid,-.155,.35,.09,6.5,6.63,seal)
      }
    }
    for(const y of [3.95,6.45,7.39])box(m,(left+end)/2,-.04,3*bay,.23,y,y+.092,frame)
  }
  const planks=[0xb88153,0xc9905d,0xc48b58,0xb87e4c,0xcf945f]
  for(let i=0;i<31;i++){
    const y=2.85+.149*i
    const ink=planks[(i*3+Math.floor(i/4))%planks.length]
    panel(l,[7.2,-.126],[-1,-.126],y,y+.149,ink)
    if(detail)panel(m,[7.2,-.13],[-1,-.13],y,y+.012,0x855536)
  }
  box(m,3.1,-.12,8.2,.23,7.28,7.53,frame)
  for(const x of [.3,3.1,5.9])box(l,x,-.24,2.47,.081,7.263,7.292,light)
}

function lobby({metal:m,glass:g,detail}:Shell){
  // Inclined north curtain wall. The ends of the side walls use the same
  // rake so the corner mullion and both glazed planes meet all the way up.
  const face=(u:number,y:number,d=0):Point=>[u,y,(7.5-y)/3-d]
  for(let i=0;i<20;i++){
    const u=i*1.5-15,x=u+1.5
    g.quad(face(u,7.5),face(x,7.5),face(x,18.3),face(u,18.3),[blue,0x598b9c,0x75a4aa,blue,0x6a9faa][i%5])
    if(detail||i%2===0){
      const w=i%5===0?.054:.031
      m.quad(face(u-w,7.5,.034),face(u+w,7.5,.034),face(u+w,18.3,.034),face(u-w,18.3,.034),frame)
    }
  }
  for(const y of [7.54,11.02,14.55,18.21]){
    m.quad(face(-15,y-.032,.02),face(15,y-.032,.02),face(15,y+.032,.02),face(-15,y+.032,.02),seal)
  }
  for(const side of [-1,1]){
    const x=side*15
    m.beam(face(x,7.5),face(x,18.33),.17,.145,steel)
    // The returns have a sloping grid, sheared toward the harbour at the
    // bottom, and a short vertical section abutting the sliding doors.
    const sidePoint=(i:number,y:number,d=0):Point=>[x+side*d,y,1.6*i+(7.5-y)/3]
    for(let i=0;i<40;i++){
      const lo=i===0?7.5:2.7
      g.quad(sidePoint(i,lo),sidePoint(i+1,lo),sidePoint(i+1,18.3),sidePoint(i,18.3),[green,blue,0x79a9ad,0x66969d][i%4])
      if(detail||i%2===0){
        m.quad(sidePoint(i-.024,lo,.035),sidePoint(i+.024,lo,.035),
          sidePoint(i+.024,18.3,.035),sidePoint(i-.024,18.3,.035),frame)
      }
    }
    g.quad([x,2.7,0],sidePoint(1,2.7),sidePoint(1,7.5),[x,7.5,0],smoke)
    for(const y of [4.04,7.5,11.02,14.55,18.2]){
      const a=Math.max(0,(7.5-y)/3)
      panel(m,[x+side*.023,a],[x+side*.023,61.7],y-.036,y+.036,frame)
    }
    if(detail){
      for(let i=0;i<5;i++){
        const d=10*i+2
        panel(m,[x+side*.057,d],[x+side*.057,d+.18],3,17.92,steel)
      }
    }
  }
}

function visor({metal:m,lights:l,detail}:Shell){
  // Seamed silver lip over a shadowed, honey-coloured soffit.
  m.quad([-15,18.3,-12.5],[15,18.3,-12.5],[15,18.3,-3.6],[-15,18.3,-3.6],0x93928d)
  m.quad([-15,18.3,-12.5],[15,18.3,-12.5],[15,19.62,-12.08],[-15,19.62,-12.08],aluminium)
  m.quad([-15,19.62,-12.08],[15,19.62,-12.08],[15,19.62,19.51],[-15,19.62,19.51],0x8c999d)
  for(let i=0;i<=24;i++){
    const u=-15+1.25*i
    if(detail){
      m.quad([u-.012,18.3,-12.514],[u+.012,18.3,-12.514],
        [u+.012,19.62,-12.094],[u-.012,19.62,-12.094],steel)
      if(i%2===1){
        m.quad([u-.016,18.283,-12.5],[u+.016,18.283,-12.5],
          [u+.016,18.283,-3.6],[u-.016,18.283,-3.6],0x777878)
      }
    }
    if(i%4===2)l.quad([u-.49,18.276,-6.2],[u+.49,18.276,-6.2],[u+.49,18.276,-6.1],[u-.49,18.276,-6.1],light)
  }
  for(const side of [-1,1]){
    const x=15*side
    m.quad([x,18.3,-12.5],[x,19.62,-12.08],[x,19.62,19.51],[x,18.3,19.51],pearl)
    if(detail)for(let i=1;i<25;i++){
      const v=-12.5+i*1.25,a=x+.013*side
      m.quad([a,18.3,v],[a,18.3,v+.024],[a,19.62,v+.444],[a,19.62,v+.42],0xa6b1b8)
    }
  }
}

function shelter({metal:m,lights:l,detail}:Shell){
  // w1042595442 follows the diagonal rank to the left of the doors.
  const along:Plan=[.5757,-.81766],across:Plan=[.81766,.5757]
  const p=(s:number,t:number,y:number):Point=>[
    taxi[0][0]+along[0]*s+across[0]*t,y+.046*t,taxi[0][1]+along[1]*s+across[1]*t]
  for(const foot of taxi){
    const root=at(foot,2.56),head=at(foot,7.51)
    head[0]+=.56;head[2]-=.79
    m.beam(root,head,.81,.94,0xaaaead)
    const a=lerp3(root,head,.98)
    m.beam([a[0]-across[0]*2.52,7.27,a[2]-across[1]*2.52],
      [a[0]+across[0]*4,7.57,a[2]+across[1]*4],.46,.44,steel)
  }
  for(const t of [-2.7,0,4.2]){
    m.beam(p(-2,t,7.6),p(30,t,7.6),.21,.38,aluminium)
    if(t!==0)l.quad(p(-1,t-.04,7.399),p(-1,t+.04,7.399),p(29,t+.04,7.399),p(29,t-.04,7.399),light)
  }
  m.quad(p(-2,-2.7,7.78),p(30,-2.7,7.78),p(30,4.2,7.78),p(-2,4.2,7.78),0xb5c6cb)
  for(let i=0;i<=16;i+=detail?1:2){
    m.beam(p(-2+2*i,-2.8,7.68),p(-2+2*i,4.3,7.68),.133,.26,steel)
  }
}

export function entrance(b:Shell){
  doors(b)
  lobby(b)
  visor(b)
  shelter(b)
}
