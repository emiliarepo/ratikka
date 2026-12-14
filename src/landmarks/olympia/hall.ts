import {Parts,soffit,tile,glass,lamp,cream,frame,steel,sill} from './finish.js'
import type {Plan} from './site.js'

const ochre=0xc99761,clay=0xb88454,brick=0x8a5141,slate=0x505c63
const main:Plan[]=[[-.58,-31.91],[81.05,-32.06],[81,-10.75],[-.46,-10.46]]
const wing:Plan[]=[[10.18,-10.49],[81,-10.78],[82.9,-10.8],[84.28,-9.9],[84.28,-.79],[82.8,.31],[10.18,.31]]

function roof(m:Parts,ring:Plan[],level:(z:number)=>number,color:number,low:number){
  const [x,z]=ring[0]
  for(let i=0;i<ring.length;i++){
    const [a,b]=ring[i],[c,d]=ring[(i+1)%ring.length],h=level(b),k=level(d)
    m.quad([a,low,b],[a,low+.55,b],[c,low+.55,d],[c,low,d],sill)
    m.quad([a,low+.55,b],[a,6.27,b],[c,6.27,d],[c,low+.55,d],brick)
    m.kind=tile
    m.quad([a,6.27,b],[a,h-.22,b],[c,k-.22,d],[c,6.27,d],color)
    m.kind=0
    m.quad([a,h-.22,b],[a,h,b],[c,k,d],[c,k-.22,d],0xb0b6b5)
    if(i>0&&i<ring.length-1){
      const j=m.p.length/3
      m.vertex([x,level(z),z],0xc3c7c6);m.vertex([c,k,d],0xc3c7c6);m.vertex([a,h,b],0xc3c7c6)
      m.i.push(j,j+1,j+2)
    }
  }
}

function windowBand(m:Parts,detail:Parts,a:number,b:number,z:number,lo:number,hi:number,n:number){
  m.panel(a,z,b-a,lo,hi,frame)
  const pitch=(b-a)/n
  for(let i=0;i<n;i++){
    const x=a+i*pitch
    m.panel(x+.08,z+.018,pitch-.16,lo+.105,hi-.11,i%3?0x466171:0x385566,glass)
    detail.panel(x+pitch/2-.025,z+.048,.05,lo+.1,hi-.1,cream)
  }
  m.box((a+b)/2,z+.065,b-a,.18,lo-.07,lo+.05,sill)
  m.box((a+b)/2,z+.062,b-a,.14,hi-.035,hi+.057,cream)
  m.panel(a,z+.058,b-a,(lo+hi)/2-.046,(lo+hi)/2+.046,frame)
}

// Both gables have three pairs of office windows and a second run at the quay.
function ends(m:Parts,detail:Parts){
  for(const side of [-1,1]){
    const x=side<0?-.63:81.11
    for(const z of [-12.95,-15.04,-17.13,-25.5]){
      for(const y of z< -23?[7.1,9.61,12.12]:[10.05,12.57]){
        const w=z< -23?1.06:1.55
        m.box(x,z,.13,w,y,y+.94,frame)
        const u=x+.09*side
        m.kind=glass
        m.quad([u,y+.079,z-w/2+.088],[u,y+.87,z-w/2+.088],[u,y+.87,z+w/2-.088],[u,y+.079,z+w/2-.088],0x526576)
        m.kind=0
        detail.box(u,z,.24,w+.07,y-.054,y+.02,sill)
      }
    }
    for(const z of [-14,-18.5,-25]){
      detail.box(x,z,.22,2.9,3.01,5.51,steel)
      detail.box(x+.13*side,z,.054,2.54,3.07,5.36,0x69767b)
    }
  }
  for(let j=0;j<5;j++){
    const z=-1.05-j*1.65
    m.box(10.13,z,.16,1.31,10.26,11.07,frame)
    m.box(10.034,z,.07,1.15,10.35,10.98,0x374855)
  }
}

function sea(m:Parts,detail:Parts){
  const back=(u:number)=>-31.98-.15*u/81
  for(let i=0;i<13;i++){
    const a=1.65+6*i,b=a+5.88
    const stripe=(lo:number,hi:number,d:number,color:number,kind=0)=>{
      m.kind=kind
      m.quad([a,lo,back(a)-d],[a,hi,back(a)-d],[b,hi,back(b)-d],[b,lo,back(b)-d],color)
      m.kind=0
    }
    stripe(9.25,12.23,0,0x678098,glass)
    for(const y of [9.25,10.57,12.2])stripe(y,y+.065,.04,cream)
    stripe(7.11,7.88,0,0x57595a)
    for(let j=0;j<4;j++)detail.box(a+1.47*j,back(a)-.075,.064,.11,9.23,12.26,cream)
    m.box(a,back(a)-.11,.142,.16,6.3,14.53,sill)
    if(i%3!==0)detail.box(a+2.7,back(a)-.1,3.34,.12,3,5.56,slate)
  }
}

function doors(m:Parts,detail:Parts){
  m.box(40.39,1.62,10.49,2.67,7.94,11.71,steel)
  m.panel(35.19,2.97,10.4,8.05,11.55,0x3e555e,glass)
  for(let i=0;i<=12;i++){
    const x=35.24+.858*i
    m.box(x,3.012,i%3?.055:.18,.14,8.08,11.57,i%3?0xb2b6b4:0xd9d8cd)
    if(i===12)continue
    for(const y of [9.47,9.58]){
      for(let j=0;j<4;j++)detail.panel(x+.083+j*.19,3.101,.05,y,y+.048,cream)
    }
    detail.panel(x+.05,3.085,.754,9.35,9.39,cream)
    detail.panel(x+.05,3.084,.754,8.28,8.74,sill)
    if(i%3===1){
      detail.box(x+.12,3.11,.037,.055,9.03,9.83,0xdedacc)
      detail.panel(x+.27,3.09,.34,9.78,10.08,0x2362a6)
      detail.panel(x+.31,3.1,.26,9.91,9.96,cream)
    }
  }
  m.box(40.39,3.04,10.49,.18,10.82,11.03,0x254872)
  m.panel(35.21,3.14,10.38,11.04,11.11,0xf6d8a2,lamp)
  m.box(40.39,4.24,10.88,4.17,11.56,11.73,cream,soffit)
  for(const x of [35.11,38.63,42.15,45.67]){
    detail.box(x,4.49,.135,3.08,11.38,11.57,sill)
    detail.box(x,4.49,.182,3.08,11.37,11.4,cream)
  }
  for(const x of [36.87,40.39,43.91])detail.box(x,4.52,1.69,.13,11.516,11.562,0xffecc1,lamp)
}

export function terminal(m:Parts,detail?:Parts){
  const pitch=(v:number)=>17.244+(v+10.46)*.12
  roof(m,main,pitch,ochre,1.92)
  roof(m,wing,v=>13.21-(v-.31)*.108,clay,1.98)
  if(!detail){
    m.panel(3.55,-10.33,74.28,14.26,16.71,0xa7adb1)
    m.panel(14.74,.4,67.84,9.07,11.92,0x597384,glass)
    m.panel(1.65,-32.12,77.88,9.25,12.23,0x678098,glass)
    m.quad([10.72,pitch(-27.76)+.09,-27.76],[10.72,pitch(-12.94)+.09,-12.94],
      [70.29,pitch(-12.94)+.09,-12.94],[70.29,pitch(-27.76)+.09,-27.76],0x334453)
    return
  }
  ends(m,detail)
  sea(m,detail)
  // Silver louvers cover the former clerestory. Retain the golden ends.
  for(let i=0;i<12;i++){
    const x=3.55+i*6.19,z=-10.375-.29*x/81
    m.panel(x,z,6.03,14.26,16.71,0x87919b)
    m.box(x,z+.075,.11,.21,14.21,17.05,cream)
    for(let j=0;j<9;j++)detail.panel(x,z+.084,6.03,14.31+j*.267,14.438+j*.267,0xe2e1db)
  }
  m.box(40.35,-10.25,81.97,.28,17,17.25,0xc0c7ca)
  m.box(46.43,.414,72.55,.22,13.07,13.26,0xccceca)
  m.box(46.43,.41,72.48,.21,8.1,9.03,sill)
  windowBand(m,detail,14.74,35.06,.376,9.07,11.92,7)
  windowBand(m,detail,45.7,82.58,.376,9.07,11.92,13)
  m.box(12.32,.42,2.35,.17,9.47,11.35,steel)
  m.panel(11.25,.515,2.14,9.57,11.26,0x77a4a2)
  detail.panel(11.25,.526,2.14,11,11.26,0x155688)
  detail.panel(11.36,.541,.17,11.04,11.2,frame)
  for(let i=0;i<5;i++){
    const u=11.36+.39*i
    detail.panel(u,.527,.315,9.64,10.9,0xc0c9bd)
    detail.panel(u,.532,.315,10.66,10.9,i%2?0xd4a15e:0x65838d)
    for(let j=0;j<7;j++)detail.panel(u+.04,.539,.235,9.74+.13*j,9.76+.13*j,steel)
  }
  doors(m,detail)
  // Dark restaurant awning and glazed screens behind the terrace planting.
  m.box(65.48,2.26,31.62,3.85,11.69,11.88,steel)
  m.box(65.48,4.18,31.62,.14,11.48,11.77,0x273440)
  for(let i=0;i<8;i++){
    const x=51.29+3.86*i
    m.box(x,.61,.138,.42,8.27,11.73,frame)
    detail.panel(x+.18,.562,3.48,10.97,11.036,0xe9cba5,lamp)
  }
  // Three groups of solar collectors visible in the 2026 ortho.
  for(let i=0;i<3;i++){
    const a=10.72+20*i,b=a+19.57,l=-27.76,r=-12.94
    m.quad([a,pitch(l)+.085,l],[a,pitch(r)+.085,r],[b,pitch(r)+.085,r],[b,pitch(l)+.085,l],0x334453)
    for(let j=1;j<10;j++){
      const x=a+j*1.957
      detail.quad([x,pitch(l)+.108,l],[x,pitch(r)+.108,r],[x+.043,pitch(r)+.108,r],[x+.043,pitch(l)+.108,l],0x74818a)
    }
    for(let j=1;j<9;j++){
      const z=l+j*(r-l)/9
      detail.quad([a,pitch(z)+.118,z],[a,pitch(z)+.118,z+.041],[b,pitch(z)+.118,z+.041],[b,pitch(z)+.118,z],0x798692)
    }
  }
  for(const x of [3.4,77.4]){
    m.box(x,-15.55,1.66,2.05,16,17.19,sill)
    m.box(x,-15.55,1.83,2.21,17.19,17.31,steel)
  }
}
