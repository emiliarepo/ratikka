import {group,Batch,paint,xyz,type Ink,type LinePose,type Point} from '../../render/mesh.js'
import type {Group} from 'three'
import type {Canopy} from './canopy.js'
import {nameBoards} from './canopy.js'
import {glassBox,inGlassBox} from './glass-box.js'
import {glowing,type StationBatch} from './station-batch.js'
import {doorways,type Well} from './stairwell.js'

/** How a platform roof is built. Heights are above the paving, sizes are across and up. */
export interface Look {
  /** Rows of posts, in metres from the middle. */
  rows:readonly number[]
  /** Under the roof in the middle and at the edges. */
  middle:number,edge:number
  /** Draw a post from the paving up to a height. */
  post:(m:StationBatch,p:LinePose,r:number,floor:number,s:number,top:number)=>void
  /** The beams along the posts and across them. */
  frame:Ink,spine:readonly [number,number],arm:readonly [number,number]
  /** Timbers or ribs across the roof, this many metres apart. With `strut`, a timber props up each one. */
  rafters:{every:number,size:readonly [number,number],colour:Ink,strut?:true}
  /** Thin beams along the roof, as shares of half its width. */
  purlins?:{at:readonly number[],size:readonly [number,number],colour:Ink}
  sheet:Ink
  /** Panels under the sheet, or glass instead of both. */
  ceiling:Ink|'glass'
  /** Lights in the sheet, every so many metres. */
  lights?:number
  fascia:readonly [colour:Ink,height:number]
  /** The outermost metres are glass. */
  pane?:number
  lamp:'dome'|'strip'|'spot',lampAt:number
  box:{glass:Ink,frame:Ink,wood:Ink}
  opacity?:number
}

/** Metres from the end of a roof to its first posts, and between posts. */
const END=3,BAY=8.5

export function platformRoof({axis:[a,b],width,name}:Canopy,look:Look,m:StationBatch,root:Group,
  level:(x:number,z:number,y:number)=>number,named:boolean,wells:readonly Well[]=[]){
  const [x,y,z]=a,length=Math.hypot(b[0]-x,b[2]-z),half=width/2
  const p={x,y,z,tx:(b[0]-x)/length,tz:(b[2]-z)/length}
  const {rows,middle,edge,rafters,purlins,fascia:[trim,deep],pane=0}=look
  const details=group(name+' · katos'),glass=new Batch(),panes=new Batch()
  root.add(details)
  const floor=(s:number)=>{
    const [east,,south]=xyz(p,0,0,s)
    return level(east,south,y)-y
  }
  const under=(r:number)=>middle+(edge-middle)*Math.abs(r)/half
  const at=(r:number,h:number,s:number):Point=>xyz(p,r,h,s),solid=half-pane
  const inside=doorways(wells,[]),kept=(r:number,s:number)=>{const [u,,v]=at(r,0,s);return inside(u,v)}
  for(const e of [-1,1]){
    const [r,h]=[e*solid,under(solid)]
    if(look.ceiling==='glass')glass.quad(at(0,middle+.1,0),at(r,h+.1,0),at(r,h+.1,length),at(0,middle+.1,length),look.sheet)
    else{
      m.quad(at(0,middle+.14,0),at(r,h+.14,0),at(r,h+.14,length),at(0,middle+.14,length),look.sheet)
      m.quad(at(0,middle,0),at(r,h,0),at(r,h,length),at(0,middle,length),look.ceiling)
    }
    if(pane)glass.quad(at(r,h+.1,0),at(e*half,edge+.1,0),at(e*half,edge+.1,length),at(r,h+.1,length),0xbfd6d8)
    m.beam(at(e*half,edge+.02,0),at(e*half,edge+.02,length),.08,deep,trim)
    for(const s of [.04,length-.04])m.beam(at(0,middle+.04,s),at(e*half,edge+.04,s),.08,deep,trim)
    for(const share of purlins?.at??[])m.beam(at(e*share*half,under(share*half)-.05,.05),at(e*share*half,under(share*half)-.05,length-.05),...purlins!.size,purlins!.colour)
    const n=Math.round(length/rafters.every)
    for(let i=0;i<=n;i++){
      const s=.06+(length-.12)*i/n,[w,t]=rafters.size,end=half-.06
      m.beam(at(0,middle-t/2,s),at(e*end,under(end)-t/2,s),w,t,rafters.colour)
      if(rafters.strut)m.beam(at(e*.16,middle-.42,s),at(e*half*.6,under(half*.6)-t*.8,s),w,t*.85,rafters.colour)
    }
    if(look.lights)for(let s=look.lights/2;s<length;s+=look.lights)
      m.quad(at(e*.3*half,under(.3*half)+.16,s),at(e*.75*half,under(.75*half)+.16,s),at(e*.75*half,under(.75*half)+.16,s+2.2),at(e*.3*half,under(.3*half)+.16,s+2.2),0xb9c2c4)
  }
  const spine=(r:number)=>under(r)-look.spine[1]/2-(rafters.strut?.3:.02)
  for(const r of rows)m.beam(at(r,spine(r),.1),at(r,spine(r),length-.1),...look.spine,look.frame)
  const posts:(readonly [number,number])[]=[],boxes:number[]=[],signs:number[]=[]
  const bays=Math.max(1,Math.round((length-2*END)/BAY)),step=(length-2*END)/bays
  for(let i=0;i<=bays;i++){
    const s=END+i*step,h=floor(s),mid=s+step/2
    for(const r of rows){
      if(rows.length<2&&kept(r,s))continue
      look.post(m,p,r,h,s,spine(r))
      posts.push([r,s])
    }
    const reach=half-.15,low=(r:number)=>under(r)-look.arm[1]/2-rafters.size[1]*.6
    for(const e of [-1,1])m.beam(at(0,low(0),s),at(e*reach,low(reach),s),...look.arm,look.frame)
    if(i===bays)continue
    for(const e of [-1,1]){
      const r=e*half*look.lampAt,top=under(r)
      if(look.lamp==='strip')m.axis(p,r,top-.05-rafters.size[1],mid,.12,.05,step-1.2,glowing)
      else if(look.lamp==='dome')for(const d of [-step/4,step/4]){
        const q=at(r,top-.72,mid+d)
        m.post(at(r,top-.56,mid+d),.02,.56,look.frame)
        m.post(q,.26,.18,look.frame,.07,10)
        m.glow.post(at(r,top-.75,mid+d),.2,.03,glowing,.2,10)
        m.lamp([q[0],q[1]-.1,q[2]],9.5,42)
      }else for(const d of [-step/4,step/4]){
        m.axis(p,r,top-.22,mid+d,.34,.07,.24,0x3d444a)
        m.glow.axis(p,r,top-.265,mid+d,.26,.02,.17,glowing)
        m.lamp(at(r,top-.35,mid+d),9.5,42)
      }
    }
    if(i===1||i===bays-2||bays<6&&i===0)signs.push(mid)
    if(i%3!==1||i===bays||[-1.7,0,1.7].some(d=>kept(0,mid+d)))continue
    boxes.push(mid)
    glassBox(p,floor(mid),mid,m,panes,look.box)
  }
  if(named)nameBoards(name,{...p,y},signs.map(s=>s+step*.3),details,m,Math.min(middle,edge)-.12)
  const cover=paint({transparent:true,opacity:look.opacity??.5,depthWrite:false}),clear=paint({transparent:true,opacity:.34,depthWrite:false})
  glass.add(details,cover,'Lasikatto')
  panes.add(details,clear,'Odotustilat')
  const dispose=details.userData.dispose
  details.userData.dispose=()=>{dispose();cover.dispose();clear.dispose()}
  return (east:number,south:number)=>{
    const r=(south-z)*p.tx-(east-x)*p.tz,s=(east-x)*p.tx+(south-z)*p.tz
    return posts.some(([q,t])=>Math.abs(r-q)<.56&&Math.abs(s-t)<.56)||inGlassBox(r,s,boxes)
  }
}

const concrete=0x9d9a93
/** Two steel posts side by side on a block of concrete. */
const pair=(steel:Ink,apart:number,size:number)=>(m:StationBatch,p:LinePose,r:number,floor:number,s:number,top:number)=>{
  m.axis(p,r,floor+.14,s,.62,.34,.95,concrete)
  for(const e of [-1,1])m.axis(p,r,(floor+.3+top)/2,s+e*apart,size,top-floor-.3,size,steel)
  for(const h of [1.1,2.1])m.axis(p,r,floor+h,s,size*.6,.12,2*apart,steel)
}

const green=0x2f5d48,cream=0xe4dfd0
/** White boards on cream timber, over green posts. */
export const huopalahti:Look={rows:[0],middle:3.5,edge:3.95,post:pair(green,.17,.16),frame:cream,spine:[.2,.42],arm:[.16,.24],
  rafters:{every:1.2,size:[.08,.17],colour:cream,strut:true},sheet:0x4b5257,ceiling:0xbfae92,fascia:[cream,.24],
  lamp:'dome',lampAt:.62,box:{glass:0x9fc0b4,frame:green,wood:0x8a5a3a}}
const teal=0x2f7a73
/** Ribbed sheet metal on blue-green steel. */
export const malmi:Look={rows:[0],middle:3.45,edge:3.8,post:pair(teal,.17,.17),frame:teal,spine:[.22,.34],arm:[.14,.26],
  rafters:{every:.42,size:[.05,.035],colour:0x868d90},purlins:{at:[.36,.72,.97],size:[.1,.17],colour:teal},sheet:0x4a4e50,ceiling:0xa7adaf,
  lights:15,fascia:[teal,.2],lamp:'dome',lampAt:.78,box:{glass:0x9fc4c0,frame:teal,wood:0x8f6a44}}
const grey=0x858c91
/** Steel frames across the whole platform, under ribbed clear plastic. */
export const vantaankoski:Look={rows:[-3.35,3.35],middle:3.72,edge:3.72,
  post:(m,p,r,floor,s,top)=>{
    for(const e of [-1,1])m.axis(p,r,(floor+top)/2,s+e*.11,.24,top-floor,.04,grey)
    m.axis(p,r,(floor+top)/2,s,.05,top-floor,.2,0x6a7177)
    m.axis(p,r,floor+.03,s,.38,.06,.38,0x5c6368)
  },
  frame:grey,spine:[.16,.24],arm:[.18,.26],rafters:{every:2.1,size:[.06,.1],colour:grey},
  purlins:{at:[.2,.45,.97],size:[.06,.1],colour:grey},sheet:0xdfe6e6,ceiling:'glass',opacity:.62,fascia:[grey,.2],
  lamp:'spot',lampAt:.62,box:{glass:0xb8ccd0,frame:0x5c6368,wood:0x9a7a52}}
const black=0x17191d,joint=0xb9b9b3
/** A flat white roof on piers with black tiles. */
export const rekola:Look={rows:[-1.62,1.62],middle:3.05,edge:3.05,
  post:(m,p,r,floor,s,top)=>{
    m.axis(p,r,(floor+top)/2,s,.42,top-floor,.72,black)
    for(let h=.2;h<top-floor-.1;h+=.3)m.axis(p,r,floor+h,s,.428,.014,.728,joint)
    for(const d of [-.21,-.07,.07,.21])m.axis(p,r,(floor+top)/2,s+d*1.2,.428,top-floor,.012,joint)
    m.axis(p,r,(floor+top)/2,s,.012,top-floor,.728,joint)
  },
  frame:0xe6e6e0,spine:[.5,.16],arm:[.4,.14],rafters:{every:3.2,size:[.07,.05],colour:0xcfcfc8},sheet:0xc9cac6,ceiling:0xe4e4de,
  fascia:[0xf0f0eb,.46],lamp:'strip',lampAt:.72,box:{glass:0xbcd3da,frame:0x7fa6bd,wood:0x8f6a44}}
const white=0xeceae4
/** White steel and pale panels with glass along the edges, on round posts. */
export const koivukyla:Look={rows:[0],middle:3.5,edge:3.86,pane:.95,
  post:(m,p,r,floor,s,top)=>{
    m.post(xyz(p,r,floor,s),.24,.52,0x9da1a2,.24,16)
    m.post(xyz(p,r,floor+.5,s),.19,top-floor-.4,white,.19,16)
  },
  frame:white,spine:[.18,.26],arm:[.12,.2],rafters:{every:1.42,size:[.05,.07],colour:white},
  purlins:{at:[.34,.72,.99],size:[.07,.12],colour:white},sheet:0xb9bcbb,ceiling:0xe2d8d0,fascia:[white,.16],
  lamp:'dome',lampAt:.8,box:{glass:0xb9d0d4,frame:white,wood:0x9a7a52}}
