import type {Group} from 'three'
import {paint,signPanels} from '../stations/finishes.js'
import {fitText} from '../stations/wayfinding.js'
import {shopWindows} from './materials.js'
import {Batch,type Point} from '../stations/frame.js'
import {eastHallContains,eastHallWithLift} from './east-lift-fit.js'
import {eastHalf,eastHall,eastHead,eastHeight,eastLevel,eastV,eastVestibule,gekkoWell,narinkkaWorld} from './east-fit.js'

type XZ=readonly [number,number]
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
        windows.bay((x,y,n)=>p(l+x,y,n),i*2+j,width)
      }
    }
  }

  const path=(theta:number,r:number,h:number):Point=>[lip-1.42+Math.cos(theta)*r*2.18,E+h,V+Math.sin(theta)*r*1.68]
  for(let i=0;i<64;i++){
    const a=Math.PI*i/32,b=Math.PI*(i+1)/32
    for(const [u,v,h,H,tint,l,r] of [[0,1.52,3.733,3.735,0x978d7d,.93,1.35],[1.52,2.1,3.735,3.741,0xfff0cc,.55,1.55],
      [2.1,2.56,3.741,3.69,0xfff2d5,1.55,1.29],[2.56,2.57,3.69,3.48,0xe9e0c3,1.19,.67],
      [2.57,2.74,3.48,3.48,0xd3c4a4,1,.7],[2.74,2.75,3.48,3.768,0xbfb28e,.69,.43]]){
      const A=path(a,u,h),B=path(b,u,h),C=path(b,v,H),D=path(a,v,H)
      detail.quad(A,B,C,D,tint,[l,l,r,r])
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
