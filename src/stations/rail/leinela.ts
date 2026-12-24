import {Batch,group,paint,xyz,type LinePose,type Point} from '../../render/mesh.js'
import type {Group} from 'three'
import type {Canopy} from './canopy.js'
import {glassBox,inGlassBox} from './glass-box.js'
import {islandSigns} from './rail-signs.js'
import {layFloor,slabs} from './slabs.js'
import {glowing,type StationBatch} from './station-batch.js'

const platforms=['w462399265','w322325718'],steel=0x7a8187,dark=0x596066,tint=0x9ad8b0,lime=0x8fd01f
export const atLeinela=({ids}:{ids:string[]})=>ids.some(id=>platforms.includes(id))
/** Pale slabs at the edge, the yellow line and a dark row for guide dogs and canes. */
export const leinelaBands=[[0,.86,0xc3c0b7],[.86,.97,0xe0ab38],[2.05,2.33,0x4d4f51]] as const

/** Metres from the middle of the platform to the posts, and up to the beams on them. */
const POST=2.35,BEAM=3.34,BAY=8.5
/** Half the width of the covered bridge, and its height inside. */
const BRIDGE={half:2.08,ceiling:3.36}

/** Glass on grey steel frames. The frames go on without glass towards the other stair. */
export function leinela({axis:[a,b],width}:Canopy,m:StationBatch,root:Group,paving:Batch,level:(x:number,z:number,y:number)=>number){
  const [x,y,z]=a,length=Math.hypot(b[0]-x,b[2]-z)
  const p={x,y,z,tx:(b[0]-x)/length,tz:(b[2]-z)/length},half=width/2-.1
  const roof=new Batch(),boxes=new Batch(),details=group('Leinelän katos')
  root.add(details)
  const floor=(s:number)=>{
    const [east,,south]=xyz(p,0,0,s)
    return level(east,south,y)-y
  }
  const posts:number[]=[],shelters:number[]=[]
  // Two flanges and a web, as the real columns are open towards the tracks.
  function column(r:number,s:number){
    const h=floor(s)
    for(const e of [-1,1])m.axis(p,r,(h+BEAM)/2,s+e*.115,.24,BEAM-h,.035,steel)
    m.axis(p,r,(h+BEAM)/2,s,.035,BEAM-h,.2,dark)
    m.axis(p,r,h+.02,s,.34,.04,.34,dark)
  }
  function frame(s:number){
    for(const e of [-1,1]){
      column(e*POST,s)
      m.axis(p,e*(POST+.42),BEAM-.3,s,.6,.045,.05,dark)
      m.axis(p,e*(POST+.62),BEAM-.35,s,.3,.05,.3,glowing)
    }
    posts.push(s)
  }
  const bays=Math.round((length-2)/BAY),step=(length-2)/bays
  const lift=(r:number)=>BEAM+.2+.2*Math.abs(r)/half
  for(let i=0;i<=bays;i++){
    const s=1+i*step
    frame(s)
    m.axis(p,0,BEAM+.05,s,2*POST+.24,.2,.16,steel)
    for(const e of [-1,1])m.beam(xyz(p,e*POST,BEAM+.06,s),xyz(p,e*half,lift(half)-.13,s),.14,.12,steel)
    if(i===bays||i%2)continue
    const c=s+step/2,h=floor(c)
    shelters.push(c)
    glassBox(p,h,c,m,boxes,{glass:lime,frame:dark,wood:0x9a7a52})
  }
  for(const r of [-POST,POST])m.axis(p,r,BEAM-.06,length/2,.13,.2,length-2,steel)
  for(const r of [-1,-.62,-.3,0,.3,.62,1])m.axis(p,r*half,lift(r*half)+.1,length/2,.06,.12,length,steel)
  const ribs=Math.round(length/2.1)
  for(let i=0;i<=ribs;i++)for(const e of [-1,1])
    m.beam(xyz(p,0,lift(0),length*i/ribs),xyz(p,e*half,lift(half),length*i/ribs),.045,.07,steel)
  for(const e of [-1,1])
    roof.quad(xyz(p,0,lift(0)+.04),xyz(p,e*half,lift(half)+.04),xyz(p,e*half,lift(half)+.04,length),xyz(p,0,lift(0)+.04,length),tint)
  for(let s=-13;s>-86;s-=14.5){
    frame(s)
    m.axis(p,0,BEAM+.05,s,2*POST+.4,.24,.2,steel)
  }
  const signs=islandSigns('Leinelä','Lejle',root,m)
  for(const i of [1,Math.round(bays/2)+1,bays-1]){
    const s=1+(i+.5)*step,[east,,south]=xyz(p,0,0,s)
    signs({...p,x:east,y:y+floor(s)-.18,z:south},BEAM+.1)
  }
  const cover=paint({transparent:true,opacity:.52,depthWrite:false}),green=paint({transparent:true,opacity:.6,depthWrite:false})
  roof.add(details,cover,'Lasikatto')
  boxes.add(details,green,'Vihreät odotustilat')
  const stones=slabs('#6d6a64',(i,j)=>142+(i*5+j*3)%7*4,true),bricks=paint({map:stones}),laid=paving.add(details,bricks,'Laiturikiveys')
  if(laid)layFloor(laid,p.tx,p.tz,4)
  const clear=details.userData.dispose
  details.userData.dispose=()=>{clear();for(const item of [cover,green,stones,bricks])item.dispose()}
  return (east:number,south:number)=>{
    const r=Math.abs((south-z)*p.tx-(east-x)*p.tz),s=(east-x)*p.tx+(south-z)*p.tz
    return Math.abs(r-POST)<.36&&posts.some(q=>Math.abs(s-q)<.36)||inGlassBox(r,s,shelters)
  }
}

/** Colours of the glass, the ceiling and the frame around a lift. */
export interface Hue {glass:number,ceiling:number,frame:number,pane:number}
const lush:Hue={glass:tint,ceiling:0x8cb443,frame:0x3f7f73,pane:0x4fa392}

/** Glass around a lift, on a lattice of steel. Both doors stay open. */
export function liftTower(p:LinePose,r:number,s:number,bottom:number,top:number,m:Batch,glass:Batch,{frame,pane}=lush){
  const w=1.3,d=1.42,storeys=Math.max(2,Math.round((top-bottom)/2.5))
  const at=(e:number,f:number,h:number):Point=>xyz(p,r+e*w,h,s+f*d)
  for(const e of [-1,1]){
    for(const f of [-1,1])m.beam(at(e,f,bottom),at(e,f,top),.1,.1,frame)
    glass.quad(at(e,-1,bottom+.1),at(e,1,bottom+.1),at(e,1,top),at(e,-1,top),pane)
    for(let i=0;i<storeys;i++){
      const h=bottom+(top-bottom)*i/storeys,k=bottom+(top-bottom)*(i+1)/storeys,f=i%2?1:-1
      m.beam(at(e,-f,h),at(e,f,k),.05,.05,frame)
      m.beam(at(e,-1,k),at(e,1,k),.07,.09,frame)
    }
  }
  for(const f of [-1,1])m.beam(at(-1,f,top),at(1,f,top),.07,.09,frame)
  m.axis(p,r,top+.08,s,2*w+.24,.14,2*d+.24,steel)
}

/** Sheet metal below and slats above along a stair, from the platform to the bridge. */
export function slattedStair(p:LinePose,end:number,rise:number,half:number,m:Batch){
  for(const e of [-1,1]){
    const row=(h:number,height:number,ink:number)=>m.beam(xyz(p,e*half,h,0),xyz(p,e*half,rise+h,end),.05,height,ink)
    row(.5,1.1,0xa4a9ac)
    for(let h=1.24;h<3.8;h+=.2)row(h,.075,0xa4a9ac)
    for(let s=0;s<=end;s+=3)m.axis(p,e*(half-.07),rise*s/end+1.94,s,.09,3.9,.12,dark)
    m.beam(xyz(p,e*half,3.9),xyz(p,e*half,rise+3.9,end),.2,.23,steel)
  }
}

/** The bridge over the tracks: glazed trusses, a coloured ceiling and lamps in it. The stair and the lift at the end keep their openings. */
export function coveredBridge(p:LinePose,cross:number,rise:number,reach:number,openEnd:number|undefined,m:StationBatch,glass:Batch,hue=lush){
  const {half,ceiling}=BRIDGE,low=rise-.36,high=rise+ceiling+.06
  const at=(r:number,h:number,e:number)=>xyz(p,r,h,cross+e*half)
  function truss(from:number,to:number,e:number){
    const bays=Math.max(1,Math.round((to-from)/4.2))
    for(let i=0;i<=bays;i++){
      const r=from+(to-from)*i/bays
      m.beam(at(r,low,e),at(r,high,e),.16,.16,steel)
      if(i===bays)continue
      const q=from+(to-from)*(i+1)/bays,up=(from+to)/2>0===i%2>0
      m.beam(at(up?r:q,low+.2,e),at(up?q:r,high-.1,e),.1,.12,steel)
    }
    glass.quad(at(from,rise+.12,e),at(to,rise+.12,e),at(to,high,e),at(from,high,e),hue.glass)
  }
  truss(-reach,-2.72,-1)
  truss(2.72,reach,-1)
  truss(-reach,openEnd??reach,1)
  for(const e of [-1,1]){
    m.beam(at(-reach,high,e),at(reach,high,e),.2,.24,steel)
    m.beam(at(-reach,low,e),at(reach,low,e),.2,.4,steel)
  }
  for(let r=-reach;r<=reach;r+=4)m.axis(p,r,rise-.42,cross,.2,.34,2*half,dark)
  m.axis(p,0,high+.17,cross,2*reach+.5,.14,2*half+.4,steel)
  m.axis(p,0,rise+ceiling,cross,2*reach,.05,2*half-.1,hue.ceiling)
  for(let r=-reach+2;r<reach;r+=4)m.axis(p,r,rise+ceiling-.05,cross,.34,.06,.32,glowing)
  // The stair's roof is a little higher than the bridge.
  m.axis(p,0,high+.36,cross-half-.02,5.5,.42,.12,steel)
}
