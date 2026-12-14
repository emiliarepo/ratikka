import {Frame,sides,lime,white,stone,shadow,soffit,glass,pi} from './masonry.js'
import {count,half,going,lip,pavilions,tread} from './ground.js'

const granite=[0xaea195,0xaa9e94,0xa3978c,0xb6a69a,0xb2a69a,0xa5988c]
const capstone=0xc6b7a5
const capHeight=.24

function stairs(f:Frame){
  const n=f.detail?22:5
  let seed=719
  function ashlar(){
    seed=Math.imul(seed,1664525)+1013904223>>>0
    return granite[seed%granite.length]
  }
  // Each ashlar has a horizontal tread and a darker, vertical riser.
  for(let i=0;i<=count;i++){
    const front=lip+i*going,back=i?front-going:28.87
    for(let j=0;j<n;j++){
      const u=(k:number)=>2*half*(k===0||k===n?k:k+.34*(i%2))/n-half
      const a=u(j),b=u(j+1)
      const l=tread(i,a),r=tread(i,b)
      const ink=ashlar()
      f.stonework.quad(f.point(a,l,front),f.point(b,r,front),f.point(b,r,back),f.point(a,l,back),i?ink:0xb8aea1)
      f.stonework.quad(f.point(a,l-.38,front),f.point(b,r-.38,front),f.point(b,r,front),f.point(a,l,front),i?ink-0x0d0e0e:capstone)
    }
  }
}

function retaining(f:Frame,w:number,top:number){
  const n=Math.ceil(w/2.29)
  for(let j=0;j<(top-8)/.71;j++){
    const y=top-.49-j*.71
    if(!f.detail){
      f.face(0,y,.02,w,.69,granite[j%6])
      continue
    }
    const offset=(j%2)*.49
    for(let i=0;i<=n;i++){
      const a=Math.max(0,i-offset),b=Math.min(n,i+1-offset)
      if(a>=b)continue
      f.face(w*((a+b)/2/n-.5),y,.02,(b-a)*w/n-.026,.689,granite[(i*7+j*3+Math.floor(i*j/3))%6])
    }
  }
  f.box(0,top-capHeight/2,-.57,w+.11,capHeight,1.43,capstone)
}

function pavilion(f:Frame,w:number,d:number){
  f.box(0,12.41,0,w,9.78,d,0xa99c8b)
  f.box(0,23.75,0,w,13.07,d,lime)
  for(const [y,h,ink] of [[17.29,.34,stone],[22.08,.38,stone],[28.33,.38,soffit],
    [28.62,.26,white],[29.98,.24,shadow],[30.26,.39,lime]]){
    f.box(0,y,0,w+.56,h,d+.56,ink)
  }
  f.around(4,0,(q,i)=>{
    const wide=i%2===1,m=wide?d:w,z=(wide?w:d)/2
    const front=q.at(0,z)
    retaining(front,m,17.1)
    if(!wide)front.pediment(m+1,30.52,1.97,.41,d/2+.41,false)
    const bays=wide?3:2
    for(let j=0;j<bays;j++){
      const x=(j-(bays-1)/2)*(m-2.31)/bays
      front.face(x,24.08,.03,2.1,3.54,soffit)
      front.arch(x,25.85,.052,1.1,.37,white,glass)
      for(const s of sides)front.box(x+s*1.24,24.07,.08,.23,3.57,.29,white)
      front.box(x,25.81,.1,2.92,.17,.33,lime)
      if(f.detail){
        for(let l=1;l<5;l++){
          const a=pi*l/5
          front.line([x,25.85,.12],[x+1.12*Math.cos(a),25.85+1.12*Math.sin(a),.12],.072,.075,stone)
        }
        front.face(x,24.08,.08,.047,3.5,shadow)
        front.face(x,24.08,.08,2.13,.052,shadow)
      }
    }
    for(const s of sides){
      const x=s*(m*.5-.74)
      front.box(x,22.58,.08,1.11,10.48,.33,white)
      front.box(x,27.83,.21,1.42,.84,.48,soffit)
      front.box(x,27.98,.26,1.62,.24,.63,white)
    }
    if(f.detail)for(let k=1;k<11;k++)front.face(0,17.25+k*.411,.026,m,.027,soffit)
  })
}

export function terrace(f:Frame){
  stairs(f)
  for(const p of pavilions)pavilion(f.at(p.x,p.z),p.w,p.d)
  for(const s of sides){
    const z=s===1?55.68:54.99
    const inner=s===1?55.78:55.98
    const w=inner-31.7,top=14.18,base=7.69,underside=top-capHeight
    f.box(s*(31.7+w/2),(base+underside)/2,(z+38.5)/2,w,underside-base,z-38.5,0xa99f95)
    retaining(f.at(s*(31.7+w/2),z),w,top)
    // Only the upper run stands free. The lower courses already have a
    // solid plinth behind them, including the returns beside the steps.
    const upper=f.at(s*(31.7+w/2),39.95)
    upper.box(0,12.14,-.69,w,10.28,1.37,0x8e8073)
    retaining(upper,w,17.36)
    f.box(s*(31.7+w/2),13.97,(z+38)/2,w,.41,z-40,0xb8afa3)
    const side=f.at(s*30.52,0)
    for(let j=0;j<4;j++){
      const back=38+j*4.99,front=back+4.99,h=17.88-1.74*j
      side.box(0,(h+8)/2,(front+back)/2,2.64,h-8,4.99,0xad9b8b)
      retaining(side.at(0,front),2.64,h)
      side.box(0,h-.11,(front+back)/2-.66,2.8,.26,3.7,capstone)
      const q=side.at(0,front-.68)
      q.box(0,h+.1,0,1.54,.21,1.57,0x938479)
      q.at(0,0,pi/4).post(0,h+.21,0,.81,.97,0xae9e91,.55,4)
      q.box(0,h+1.22,0,1.1,.16,1.1,capstone)
    }
    const q=f.at(s*43.91,z-.54)
    for(let j=-5;j<=5;j++)q.box(j*2.15,14.69,0,.09,1.14,.11,0x474441)
    for(let j=0;j<3;j++)q.box(0,14.51+j*.33,0,23.94,.063,.078,0x464240)
  }
}
