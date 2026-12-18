import {Batch,type Point,type stationFrame} from '../stations/frame.js'

import {perforation} from './material.js'
import type {Group} from 'three'

const wall=0xe0ded8,black=0x262724,orange=0xd04121,skirt=0x9e9c95,steel=0x646864
type Frame=ReturnType<typeof stationFrame>
type Sign=(a:Point,b:Point,h:number,row:number)=>void

// Authored ALA platform profile. Its original render envelope, walk deck
// and structural walls are retained. The perforated plane ends in a dark
// reveal at the pale wall and its recessed black cross-slots are continuous.
export function aaltoCrown({half,length,world}:Frame,solid:Batch,rock:Batch,high:boolean,group:Group){
  const skin=perforation(high),copper=new Batch(world,skin)
  const n=Math.ceil(length/4.6),k=length/n,m=6
  const reveal=.54,edge=0x282520,slot=0x211d18
  const width=(x:number)=>half(x)+4.67
  const fold=(i:number,j:number):Point=>{
    const x=i*k
    return [x,5.64-(Math.sin(j*Math.PI/m)*(.47+Math.cos(i*.94+j*.76)*.24))-(i%3===1?.26:.03),
      width(x)*(j*2/m-1)]
  }
  const interpolate=(a:Point,b:Point,d:number):Point=>[
    a[0],a[1]+(b[1]-a[1])*d,a[2]+(b[2]-a[2])*d]
  const inset=(a:Point,b:Point)=>interpolate(a,b,reveal/Math.abs(a[2]-b[2]))
  const tint=[0x95614c,0x895740,0x9b664e,0x986952,0xa4765d,0x8b5e49,0x895944,0x996b56]
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const a=fold(i,j),b=fold(i+1,j),c=fold(i+1,j+1),d=fold(i,j+1),p=(i*3+j*5)%tint.length
    const v=(j+1)*.251
    let aa=a,bb=b,cc=c,dd=d
    if(j===0){
      aa=inset(a,d);bb=inset(b,c)
      solid.quad(a,b,bb,aa,edge,[.68,.73,1.02,1.04])
    }else if(j===m-1){
      dd=inset(d,a);cc=inset(c,b)
      solid.quad(dd,cc,c,d,edge,[1.04,1.02,.73,.68])
    }
    copper.quad(aa,bb,cc,dd,tint[p],[.84,.9,1.02,.92],1.2,1.08,v)
    segment(aa,cc,.014,0x4f3024)
    if(high)segment(aa,dd,.018,0x462e24)
  }
  // A single crossing recess at each row, not one disjoint fitting per
  // panel. Connect the edge reveals and place one small warm spot per bay.
  const project=(x:number,j:number,drop:number):Point=>{
    const i=Math.max(0,Math.min(n-1,Math.floor(x/k))),u=(x-i*k)/k
    const c=Math.max(0,Math.min(m-1,Math.floor(j))),v=j-c
    const a=fold(i,c)[1],b=fold(i+1,c)[1],h=fold(i+1,c+1)[1],d=fold(i,c+1)[1]
    // Match the two actual triangles in Batch, not a bilinear roof surface.
    const y=u>=v?a*(1-u)+b*(u-v)+h*v:a*(1-v)+h*u+d*(v-u)
    return [x,y-drop,width(x)*(j*2/m-1)]
  }
  for(let i=1;i<n;i+=2){
    const x=i*k+.02
    for(let j=0;j<m;j++){
      solid.quad(project(x-.14,j,.027),project(x+.14,j,.027),
        project(x+.14,j+1,.027),project(x-.14,j+1,.027),slot)
      const v=j+(j%2?.54:.42),small=.061/(width(x)*2/m)
      const p=project(x,v,.034),q=(bearing:number):Point=>
        project(x+Math.sin(bearing)*.061,v+Math.cos(bearing)*small,.034)
      for(let a=0;a<8;a++){
        const ar=a*Math.PI/4
        const b=q(ar),c=q(ar+Math.PI/4)
        solid.quad(p,b,c,c,0xfaf0d6,[2.2,2.2,2.2,2.2])
      }
    }
  }
  for(const s of [-1,1]){
    const p=(x:number,y:number,d=0):Point=>[x,y,s*(half(x)+4.638-d)]
    for(let i=0;i<n;i++){
      const x=i*k,u=(i+1)*k
      const y0=fold(i,s<0?0:m)[1],y1=fold(i+1,s<0?0:m)[1]
      solid.quad(p(x,2.93),p(u,2.93),p(u,y1-.12),p(x,y0-.12),wall,[1.44,1.46,.98,.93])
      solid.quad(p(x,y0-.12),p(u,y1-.12),p(u,y1),p(x,y0),edge,[.88,.93,.78,.77])
      for(const y of [3.74,4.55])solid.quad(p(x,y,.005),p(u,y,.005),p(u,y+.012,.005),p(x,y+.012,.005),0xb9b7b0)
      solid.quad(p(x,3.15,.011),p(x+.012,3.15,.011),p(x+.012,y0-.12,.011),p(x,y0-.12,.011),0xb7b7b5)
      solid.quad(p(x,2.93,.11),p(u,2.93,.11),p(u,3.12,.11),p(x,3.12,.11),orange)
      solid.quad(p(x,2.845,.197),p(u,2.845,.197),p(u,2.925,.197),p(x,2.925,.197),0xfff0d1,[2.1,2.1,2.1,2.1])
    }
    for(const x of [0,length]){
      const i=x===0?0:n
      const q=fold(i,m/2)
      solid.quad([x,4.02,0],p(x,4.02),p(x,fold(i,s<0?0:m)[1]),q,black)
    }
  }
  // Slate backs the folded panels in narrow gaps and at the end cuts.
  rock.quad([0,5.83,-half(0)-4.67],[length,5.83,-half(length)-4.67],[length,5.83,half(length)+4.67],[0,5.83,half(0)+4.67],0x383632)
  const dispose=copper.finish(group)
  group.children.at(-1)!.name='Aalto platform folded Cor-Ten ceiling'
  return ()=>{dispose();skin.dispose()}
  function segment(a:Point,b:Point,w:number,color:number){
    solid.quad([a[0]-w,a[1]-.006,a[2]],[b[0]-w,b[1]-.006,b[2]],[b[0]+w,b[1]-.006,b[2]],[a[0]+w,a[1]-.006,a[2]],color)
  }
}

export function aaltoSeating(frame:Frame,solid:Batch,landings:Point[],block:(x:number,z:number,r:number)=>void,sign:Sign,diagram:number,westbound:number,eastbound:number){
  const {length}=frame
  const box=solid.box.bind(solid)
  for(const x of [.29*length,.52*length,.72*length]){
    if(landings.some(([u])=>Math.abs(u-x)<8))continue
    for(let i=-2;i<=2;i++)block(x+i*.65,0,.7)
    box(x,0,0,3.1,.19,1.35,0xa8a7a1)
    for(const s of [-1,1]){
      const z=s*.44
      const seat=0x434744
      for(let j=0;j<7;j++){
        const d=x+(j-3)*.417
        box(d,.49,z,.373,.065,.51,seat)
        box(d,.55,s*.235,.373,.43,.048,seat)
        if(j%2===0)box(d,.57,s*.56,.027,.073,.27,0x67696a)
      }
    }
    const t=x+1.68
    block(t,0,.46)
    box(t,.015,0,.18,2.56,.86,0x333a3f)
    for(const s of [-1,1]){
      const f=t+s*.098
      sign([f,.91,-s*.39],[f,.91,s*.39],1.28,diagram)
      box(f,2.455,0,.037,.13,.86,orange)
    }
  }
  // track direction follows stationFrame's same rail index as core station signs
  for(const x of [length*.25,length*.55,length*.78])for(const s of [-1,1]){
    const z=s*(frame.half(x)-1.38)
    box(x,3.71,z,2.48,.37,.11,black)
    for(const k of [-1,1]){
      box(x+k*.93,4.08,z,.028,.79,.048,steel)
      sign([x-k*1.18,3.75,z+k*.061],[x+k*1.18,3.75,z+k*.061],.28,s===1?eastbound:westbound)
    }
  }
}

export function aaltoThreshold(solid:Batch,sign:Sign,index:number,front:number,s:number,run:number,z:number,lanes:2|3){
  const box=solid.box.bind(solid),breadth=lanes===3?4.65:3.34
  const mid=front+s*run/2,back=front+s*run
  // Paired deep grey ashlar sides tie into the high pale platform flanks;
  // the lower section is deliberately open through to the moving belts.
  for(const k of [-1,1]){
    const d=z+k*breadth/2
    box(mid,0,d,run,.25,.32,skirt)
    box(mid,.25,d,run,3.84,.26,wall)
    box(front,2.8,d,.26,.45,.28,orange)
  }
  const span=lanes===3?1.21:1.41
  for(let i=0;i<lanes;i++){
    const d=z+(i-(lanes-1)/2)*span
    const steps=Math.ceil(run/.281)
    for(let j=0;j<steps;j++)box(front+s*(j+.5)*run/steps,0,d,run/steps,(j+1)*.178,span-.13,0x545754)
    for(const k of [-1,1]){
      const e=d+k*(span/2-.04)
      solid.quad([front,.92,e],[back,3.07,e],[back,3.16,e],[front,1.01,e],0x2d3030)
      box(front,0,e,.11,.91,.08,0x656765)
    }
  }
  solid.quad([front,3.58,z-breadth/2],[back,4.88,z-breadth/2],[back,4.58,z+breadth/2],[front,3.89,z+breadth/2],0x9f6243,[.9,.75,.66,.76])
  box(front-s*.04,3.15,z,.14,.56,breadth,0x303332)
  const face=front-s*.12,w=breadth*.47
  sign([face,3.18,z-s*w],[face,3.18,z+s*w],.43,index+1)
}
