import type {Group} from 'three'
import {xyz,type Batch,type LinePose} from '../../render/mesh.js'
import {platformBoard} from './platform-boards.js'
import {glowing} from './station-batch.js'

// OSM ways 320317131, 320317134 and 452947236 give the outlines. The architect's photographs
// give the coloured blades, the glass behind them, the concrete base and the doors in the long sides.
// The height is judged from the photographs.
const HALF=3.3,ROOF=7.2,TOP=8.4,DOOR=2.1,HEAD=3
const frame=0x33393d,concrete=0xa5a29b,steel=0xa9adae
const halls=[
  {ends:[-3.9,36.1],low:[0xc9481f,0xc9481f],high:[0x7a2320,0x7a2320]},
  {ends:[-9.1,30.7],low:[0x2f7f50,0x2f7f50],high:[0x1f5a3d,0x1f5a3d]},
  {ends:[-10.8,29.3],low:[0x2c3f4b,0xb8582a],high:[0x22323d,0x7d3f28]}
] as const

/** One of the three glass halls over the stairs, and where its walls stop a walker.
 *  What glows goes to `fittings` and the structure to `m`. */
export function kivistoHall(root:Group,fittings:Batch,m:Batch,glass:Batch,p:LinePose & {exit:string,street:number,run:number},index:number){
  const {ends:[from,to],low,high}=halls[index],{run,exit}=p,base=p.street-p.y,door=run+7
  const middle=(from+to)/2,length=to-from
  const at=(r:number,s:number,h=0)=>xyz(p,r,base+h,s)
  const inDoor=(s:number)=>Math.abs(s-door)<DOOR
  function blade(r:number,s:number,dr:number,ds:number,n:number,foot:number){
    const middle=4.3
    m.quad(at(r,s,foot),at(r+dr,s+ds,foot),at(r+dr,s+ds,middle),at(r,s,middle),low[n%2])
    m.quad(at(r,s,middle),at(r+dr,s+ds,middle),at(r+dr,s+ds,TOP),at(r,s,TOP),high[n%2])
  }
  for(const side of [-1,1]){
    for(let s=from+.2,n=0;s<to-.1;s+=.42,n++)blade(side*(HALF+.06),s,side*.27,.11,n,inDoor(s)?HEAD+.2:.12)
    for(const [a,b] of [[from,door-DOOR],[door+DOOR,to]]){
      // Beside the stairs the base is a parapet. Past them it only carries the glass.
      const split=Math.min(b,run+.4)
      if(split>a)m.axis(p,side*(HALF-.3),base+.44,(a+split)/2,.56,.92,split-a,concrete)
      if(b>split)m.axis(p,side*(HALF-.06),base+.14,(Math.max(a,split)+b)/2,.14,.32,b-Math.max(a,split),concrete)
      glass.quad(at(side*HALF,a,.3),at(side*HALF,b,.3),at(side*HALF,b,ROOF),at(side*HALF,a,ROOF),0x9fc0c2)
    }
    glass.quad(at(side*HALF,door-DOOR,HEAD),at(side*HALF,door+DOOR,HEAD),at(side*HALF,door+DOOR,ROOF),at(side*HALF,door-DOOR,ROOF),0x9fc0c2)
    const bays=Math.round(length/4.2)
    for(let i=0;i<=bays;i++){
      const s=from+length*i/bays
      if(!inDoor(s))m.axis(p,side*(HALF-.02),base+ROOF/2,s,.14,ROOF,.14,frame)
    }
    for(const e of [-1,1])m.axis(p,side*(HALF-.02),base+HEAD/2,door+e*DOOR,.18,HEAD,.12,steel)
    for(const h of [HEAD,5.2,ROOF,TOP-.35])m.beam(at(side*HALF,from,h),at(side*HALF,to,h),.12,.12,frame)
    // A pale canopy with the station's name over each door.
    m.axis(p,side*(HALF+.95),base+HEAD+.12,door,1.9,.16,2*DOOR+1.1,0xdfe2e1)
    fittings.axis(p,side*(HALF+.95),base+HEAD+.02,door,.16,.05,2*DOOR-.4,glowing)
    const [x,y,z]=at(side*(HALF+1.72),door)
    platformBoard(root,fittings,{x,y,z,tx:-p.tz*side,tz:p.tx*side},0,HEAD-.3,0,'J','Kivistö',exit)
  }
  for(const [s,out] of [[from,-1],[to,1]]){
    for(let r=-HALF+.1,n=0;r<HALF;r+=.42,n++)blade(r,s+out*.06,.11,out*.27,n,.12)
    m.axis(p,0,base+.3,s-out*.1,2*HALF,.64,.2,concrete)
    glass.quad(at(-HALF,s,.6),at(HALF,s,.6),at(HALF,s,ROOF),at(-HALF,s,ROOF),0x9fc0c2)
    for(const h of [HEAD,5.2,ROOF,TOP-.35])m.beam(at(-HALF,s,h),at(HALF,s,h),.12,.12,frame)
    for(const r of [-HALF/3,HALF/3])m.axis(p,r,base+ROOF/2,s,.1,ROOF,.1,frame)
    for(const r of [-HALF,HALF])m.axis(p,r,base+TOP/2,s,.24,TOP,.24,steel)
  }
  // The roof, with a pale grille and two rows of lights under it.
  m.axis(p,0,base+ROOF+.1,middle,2*HALF,.2,length,frame)
  for(let s=from+.7;s<to;s+=1.4)m.axis(p,0,base+ROOF-.14,s,2*HALF-.3,.05,.07,0x9da1a2)
  for(const r of [-1.5,1.5]){
    m.axis(p,r,base+ROOF-.17,middle,.05,.06,length-.4,0x9da1a2)
    fittings.axis(p,r,base+ROOF-.2,middle,.12,.06,length-1.2,glowing)
  }
  // Concrete closes the opening behind the foot of the stairs, and a floor covers the ground there.
  m.axis(p,0,(base+6.7)/2,-.12,2*HALF,base+.9-5.8,.24,concrete)
  m.axis(p,0,base-.06,(from-.24)/2,2*HALF-.1,.12,-from-.24,0xb4afa4)
  // Steel posts guard both ends of the stairs and escalators.
  for(const r of [-2.42,2.42]){
    m.post(xyz(p,r,0,-1.5),.13,1.1,steel,.13,12)
    m.post(at(r,run+1.4),.13,1.1,steel,.13,12)
  }
  return {ends:[from,to] as const,blocked(x:number,z:number,y:number){
    if(Math.abs(y-p.street)>1.6)return false
    const s=(x-p.x)*p.tx+(z-p.z)*p.tz,r=Math.abs((z-p.z)*p.tx-(x-p.x)*p.tz)
    if(s<from-.4||s>to+.4||r>HALF+.4||inDoor(s))return false
    return r>HALF-.25||s<0||s>to-.3
  }}
}
