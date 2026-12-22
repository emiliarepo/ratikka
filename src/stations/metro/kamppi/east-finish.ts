import type {Group} from 'three'
import {paint,signPanels} from '../../parts/platforms/finishes.js'
import {fitText,signSymbol} from '../../parts/platforms/wayfinding.js'
import {shopWindows} from './materials.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {eastHallContains,eastHallWithLift} from './east-lift-fit.js'
import {eastHalf,eastHall,eastHead,eastHeight,eastLevel,eastV,eastVestibule,gekkoCove,gekkoWell,kamppiKStair,narinkkaWorld} from './east-fit.js'

const E=eastLevel

/** Non-contact finishes for the E level. The underlying authored walls
 * still determine walking, windows, and emergency deck separation. */
export function finishKamppiEastHall(group:Group,quality:'high'|'light',withLift=false){
  const detail=new Batch(narinkkaWorld),flat=(a:number,b:number,c:number,d:number,h:number,tint:number)=>
    detail.quad([a,h,c],[b,h,c],[b,h,d],[a,h,d],tint)
  const V=eastV,lip=eastHead
  const ring=([-1,1] as const)
  const walls=withLift?eastHallWithLift:eastHall
  const scan=(at:number,axis:0|1)=>{
    const cross:number[]=[]
    for(const loop of [walls,gekkoWell])for(let i=0;i<loop.length;i++){
      const a=loop[i],b=loop[(i+1)%loop.length]
      if((a[axis]>at)===(b[axis]>at))continue
      const d=axis===0?1:0,k=(at-a[axis])/(b[axis]-a[axis])
      cross.push(a[d]+(b[d]-a[d])*k)
    }
    return cross.sort((a,b)=>a-b)
  }
  for(const axis of [0,1] as const)for(let at=axis===0?-67.14:10.47;at<(axis===0?0:44.5);at+=.71){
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
  const windows=shopWindows(narinkkaWorld,detail,E)
  const labels=signPanels<string>((c,text,h)=>{
    if(text==='Metro'){
      c.fillStyle='#fcfcf8';c.fillRect(0,0,1024,h)
      c.textBaseline='middle'
      for(const s of [-1,1]){
        const left=s<0
        signSymbol(c,'M',left?159:752,h*.16,h*.68)
        c.fillStyle='#142235';c.font='bold '+h*.88+'px Arial'
        c.fillText(left?'↑':'↓',left?23:877,h*.49)
        c.font='bold '+h*.34+'px Arial'
        c.fillText('Metro',left?288:568,h*.35)
        c.font='italic '+h*.28+'px Arial'
        c.fillText('Metro',left?288:568,h*.72)
      }
      return
    }
    if(text==='K-Supermarket'){
      c.fillStyle='#454643';c.fillRect(0,0,1024,h)
      c.fillStyle='#ea7600';c.fillRect(15,h*.09,130,h*.82)
      c.font='900 '+h*.79+'px Arial';c.fillStyle='#fff9ef'
      c.textBaseline='middle';c.shadowColor='#fffac9';c.shadowBlur=6
      fitText(c,'K',27,h*.568,111)
      fitText(c,'Supermarket',162,h*.557,842)
      return
    }
    if(text==='K'){
      c.fillStyle='#302569';c.fillRect(0,0,1024,h)
      c.fillStyle='white';c.textBaseline='middle'
      c.font='bold '+h*.64+'px Arial';fitText(c,'↓  K',23,h*.51,218)
      c.font='bold '+h*.36+'px Arial';fitText(c,'Kaukoliikenne  1–35',270,h*.33,708)
      c.font=h*.24+'px Arial';fitText(c,'Fjärrtrafik    Long distance buses',270,h*.735,708)
      return
    }
    c.fillStyle='#242348';c.fillRect(0,0,1024,h)
    c.textAlign='center';c.textBaseline='middle'
    c.fillStyle='white';c.font='bold '+h*.68+'px Arial'
    fitText(c,text,512,h*.535,979)
  })
  for(let i=1;i<walls.length-1;i++){
    const [u,v]=walls[i],[a,b]=walls[i+1]
    if(withLift&&i>=4&&i<=7||u===a&&(u===-46.71||u===0))continue
    const span=Math.hypot(a-u,b-v)
    if(span<2.6)continue
    const dx=(a-u)/span,dz=(b-v)/span
    const inside=eastHallContains(walls,(u+a)*.5-dz*.10,(v+b)*.5+dx*.10)?1:-1,nx=-dz*inside,nz=dx*inside
    const p=(at:number,y:number,d=.018):Point=>[u+at*dx+nx*d,y,v+at*dz+nz*d]
    const rect=(l:number,r:number,y:number,Y:number,tint:number,d=.018)=>
      detail.quad(p(l,y,d),p(r,y,d),p(r,Y,d),p(l,Y,d),tint)
    const market=v===16.91&&v===b||u===-54&&u===a
    const passage=withLift&&v===b&&(v===4.62||v===7.49)
    const n=Math.max(1,Math.round(span/5.73)),width=span/n
    for(let j=0;j<n;j++){
      const l=j*width,r=(j+1)*width,mid=(l+r)*.5
      if(passage){
        rect(l,r,E,E+3.74,0x64645e)
        for(let a=0;a<5;a++){
          const x=l+width*a/5
          rect(x+.012,x+width/5-.012,E+.12,E+3.66,v===4.62?0xccc6b8:0xb5b7b0,.026)
        }
        rect(l,r,E+.13,E+.181,0x787874,.062)
        rect(l,r,E+2.72,E+2.82,0x3f4544,.043)
        if(v===4.62){
          flat(p(l,0)[0]+.12,p(r,0)[0]-.12,5.92,6.153,E+3.727,0xfffcf4)
          if(j%3===2){
            const x=p(mid,0)[0]
            detail.box(x,E+2.61,6.057,.094,.344,2.18,0x1b2537)
            for(const k of ring){
              detail.box(x,E+2.95,6.05+k*.72,.033,.82,.031,0x737576)
              labels.face([x+k*.059,E+2.624,6.057+k*1.074],[x+k*.059,E+2.624,6.057-k*1.074],.313,
                k<0?'↑   K   1–35   Narinkka':j===8?'↑   M   Metro    WC':'↑   M   Metro')
            }
          }
        }
        if(v===4.62&&j===5){
          for(const d of [-1,1]){
            const a=mid+d*.69
            rect(a-.556,a+.556,E,E+2.39,0x525b60,.044)
            rect(a-.471,a+.471,E+.055,E+2.286,0x7d8d8a,.058)
            rect(a+.286,a+.33,E+.92,E+1.23,0xe3e4da,.088)
            rect(a-.18,a+.18,E+1.54,E+1.85,0x28528c,.074)
          }
          rect(mid-.75,mid+.75,E+2.46,E+2.92,0x202c31,.075)
          labels.face(p(mid-.726,E+2.48,.082),p(mid+.726,E+2.48,.082),.417,'WC')
        }
        if(v===7.49&&j%3===0){
          rect(l+.16,r-.16,E+.16,E+2.35,0x282e38,.046)
          for(let a=0;a<10;a++)for(let b=0;b<4;b++){
            const start=l+.198+(width-.372)*a/10,y=E+.208+.526*b
            rect(start,start+(width-.584)/10,y,y+.507,(a+b)%4===0?0x818e94:0x9ca9ad,.053)
            rect(start+.032,start+.126,y+.197,y+.283,0x272e31,.069)
          }
          labels.face(p(mid-1.27,E+2.385,.092),p(mid+1.27,E+2.385,.092),.306,'Säilytys   Förvaring')
        }
      }else{
        windows.bay((x,y,n)=>p(l+x,y,n),market?j%2?5:0:i*2+j,width)
        if(market){
          rect(l,r,E+2.86,E+3.75,0x353837,.13)
          rect(l,r,E+2.76,E+2.86,0xb5b7ad,.139)
          rect(l,r,E+2.72,E+2.76,0xffffee,.148)
          for(let k=0;k<4;k++){
            const t=l+k*width/4
            rect(t+.01,t+width/4-.01,E+3.51,E+3.73,k%2?0x72746c:0x9e9c8b,.15)
          }
          if(!j&&v===b){
            rect(l,r,E+.13,E+2.75,0x242529,.135)
            for(let k=0;k<6;k++){
              const t=l+k*width/6
              rect(t+.01,t+width/6-.01,E+.14,E+2.72,k%2?0x383936:0x343632,.14)
            }
            rect(mid-.75,mid+.75,E+.79,E+2.39,0xd36528,.157)
            for(let k=0;k<7;k++)rect(mid-.71+k*.21,mid-.67+k*.21,E+.97,E+2.35,0xfb9f42,.163)
          }
        }
      }
    }
  }

  labels.face([-61.35,E+2.86,17.093],[-55.21,E+2.86,17.093],.69,'K-Supermarket')
  const k=kamppiKStair,throat=k.start-.401
  detail.box(throat,E+2.43,k.centre,.121,.661,3.98,0x20232b)
  labels.face([throat-.065,E+2.454,k.centre-1.963],[throat-.065,E+2.454,k.centre+1.963],.61,'K')
  for(const s of ring){
    detail.box(throat,E+3.09,k.centre+s*1.49,.044,.607,.044,0x242931)
    const v=k.centre+s*(k.halfWidth+.06)
    detail.box(throat,E,v,.12,3.66,.114,0xb9b8b2)
    detail.box(throat-.062,E+.21,v,.017,3.42,.022,0xf5ebca)
  }
  for(const z of [k.centre+2.28,k.centre-4.9]){
    for(let i=0;i<20;i++)detail.box(throat,E+.08,z+i*.131,.103,3.59,.104,0x555856)
    for(const h of [.11,2.77])detail.box(throat-.05,E+h,z+1.25,.04,.066,2.64,0xa9aba8)
  }
  const path=(theta:number,r:number,h:number):Point=>[
    gekkoCove.u+Math.cos(theta)*r*gekkoCove.rx,E+h,gekkoCove.v+Math.sin(theta)*r*gekkoCove.rz,
  ]
  for(let i=0;i<64;i++){
    const a=Math.PI*i/32,b=Math.PI*(i+1)/32
    for(const [u,v,h,H,tint,l,r] of [[0,1.52,3.733,3.735,0xb9b293,.8,1.04],[1.52,2.1,3.735,3.741,0xfffcf4,.56,1.11],
      [2.1,2.56,3.741,3.69,0xf8f8ee,1.53,1.12],[2.56,2.57,3.69,3.27,0xd5d4cb,1.19,.67],
      [2.57,2.74,3.27,3.27,0xf8f8ee,1,.7],[2.74,2.75,3.27,3.768,0xbcbab1,.69,.43]]){
      const A=path(a,u,h),B=path(b,u,h),C=path(b,v,H),D=path(a,v,H)
      detail.quad(A,B,C,D,tint,[l,l,r,r])
    }
    const crown=(d:number,h:number):Point=>path(d,.14,h)
    detail.quad(crown(a,3.19),crown(b,3.19),crown(b,3.73),crown(a,3.73),0xb8b8b2,[.48,.61,.8,.67])
  }
  for(let i=0;i<12;i++){
    const angle=i*Math.PI/6
    const onRim=(w:number,h:number):Point=>path(angle+w,2.552,3.473+h)
    const vent=(j:number)=>onRim(.029*Math.cos(j*Math.PI/8),.137*Math.sin(j*Math.PI/8))
    for(let j=0;j<16;j++)detail.quad(vent(j),vent(j+1),onRim(0,0),onRim(0,0),0x212429)
    const [x,y,z]=onRim(0,0)
    detail.box(x,y-.13,z,.013,.26,.013,0xb1b1ae)
    if(i)detail.box(lip+.174,E+3.56*Math.sin(angle/2),V+2.677*Math.cos(angle/2),.039,.044,.043,0x454239)
  }
  detail.box(lip+.204,E+2.74,V,.088,.308,1.88,0x252731)
  labels.face([lip+.251,E+2.76,V+.92],[lip+.251,E+2.76,V-.92],.269,'Metro')
  labels.face([lip+.156,E+2.76,V-.92],[lip+.156,E+2.76,V+.92],.269,'D   Ulos · Ut   Narinkka')
  for(const s of ring){
    detail.box(lip+.208,E+3.044,V+s*.739,.019,.358,.023,0x262b30)
    detail.box(lip+.185,E+2.23,V+s*1.228,.16,.088,2.451,0x5c5b59)
    for(const v of [.33,1.136,1.97]){
      detail.box(lip+.128,E+.018,V+s*v,.036,.009,.737,0xe5b537)
    }
  }
  for(let i=0;i<18;i++)for(const d of ring){
    const t=i*.231
    flat(lip+.84+t,lip+.949+t,V+d*(2.76+t*.37),V+d*(2.8+t*.37),E+.011,0xe8e5de)
  }
  for(const z of [19.95,32.28]){
    flat(-66.91,-47.02,z-1.38,z+1.38,E+3.717,0x383937)
    flat(-66.84,-47.11,z-1.02,z-.924,E+3.705,0xf5f2e8)
    for(let i=0;i<16;i++){
      const u=-66.48+i*1.246
      detail.box(u,E+3.674,z+.748,.17,.072,.162,0x232423)
      flat(u-.059,u+.059,z+.701,z+.795,E+3.665,0xfffcf6)
    }
  }
  for(const z of [38.61,42.68]){
    flat(-38.91,-3.18,z-.06,z+.06,E+3.722,0x2d3031)
    for(let x=-38.48;x<-3.32;x+=1.17){
      detail.box(x,E+3.61,z,.113,.121,.113,0x202221)
      flat(x-.042,x+.042,z-.04,z+.04,E+3.605,0xfffbea)
    }
  }
  for(let i=0;i<5;i++){
    const u=-8.55-i*5.81
    for(let j=0;j<28;j++){
      const x=u+j*.102
      flat(x,x+.039,38.67,42.61,E+.012,0xa9a59d)
    }
  }
  const sun=typeof document==='undefined'?undefined:paint(256,256,c=>{
    c.fillStyle='#514930';c.fillRect(0,0,256,256)
    for(let i=0;i<16;i++)for(let j=0;j<16;j++){
      c.save()
      c.translate(i*16+8+1.29*Math.sin(j),j*16+8+1.19*Math.sin(i))
      c.rotate(.16*Math.sin(i+3*j))
      c.fillStyle='#ac792e';c.fillRect(-7,-6,14,14)
      c.fillStyle=['#d4c35d','#c8ae41','#bbb537','#dad052','#ddc748','#beac53'][(i*7+j*3+i*j)%6]
      c.fillRect(-7,-7,14,13)
      c.restore()
    }
  })
  const ceramic=new Batch(narinkkaWorld,sun,undefined,([x,h,z])=>[
    (x-lip)/.84,Math.atan2((h-eastHeight(lip-x))/3.675,(z-V)/(eastHalf+.235))*3.11/.84,
  ])
  const steps=quality==='high'?52:28,arcs=quality==='high'?40:24
  const at=(d:number,theta:number):Point=>[lip-d,eastHeight(d)+3.675*Math.sin(theta),V+(eastHalf+.235)*Math.cos(theta)]
  const gloss=(d:number,t:number)=>.5+.72*Math.sin(t)+.47*Math.max(0,Math.sin(2.85*t+.33*d))**12
  for(let i=0;i<steps;i++){
    const d=i*7.9/steps,r=(i+1)*7.9/steps
    for(let j=0;j<arcs;j++){
      const a=j*Math.PI/arcs,b=(j+1)*Math.PI/arcs
      const p=at(d,a),q=at(d,b)
      if(Math.max(p[1],q[1])<E-.04)continue
      ceramic.quad(p,at(r,a),at(r,b),q,0xfffcdd,[gloss(d,a),gloss(r,a),gloss(r,b),gloss(d,b)])
      if(i===0)detail.quad(p,[lip+.16,p[1],p[2]],[lip+.16,q[1],q[2]],q,0x828073)
    }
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
  const finish=detail.finish(group),shops=windows.finish(group),signs=labels.finish(group,narinkkaWorld)
  return ()=>{finish();trim();shops();signs();sun?.dispose()}
}
