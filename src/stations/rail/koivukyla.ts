import {platformPaint} from '../../render/platform-light.js'
import {group,Batch,paint,xyz,type LinePose,type Point} from '../../render/mesh.js'
import type {Group} from 'three'
import type {Canopy} from './canopy.js'
import {BRIDGE,HIGH,HILL,HOUSE,LOW,START,UP,WEST} from './koivukyla-plan.js'
import {koivukyla,platformRoof} from './platform-roofs.js'
import {layFloor,slabs} from './slabs.js'
import {glowing,type StationBatch} from './station-batch.js'

const k:LinePose={x:6340,y:0,z:-17140,tx:.42995,tz:-.90285},decks=['w479892533','w479892534']
export const atKoivukyla=({ids}:{ids:string[]})=>ids.some(id=>decks.includes(id))
/** Pale slabs along the edge, and the yellow line on them. */
export const koivukylaBands=[[0,.92,0xcfccc4],[.92,1.04,0xe0ab38],[1.04,1.5,0xcfccc4]] as const
const white=0xe9e8e3,mesh=0xd3dcdc,sleeve=0x9da1a2
const HALF=1.95,TOP=2.95,PLATFORM=27.33
/** Columns under the bridge: across and up from here. The first two stand on the platform. */
const COLUMNS=[[-3.05,PLATFORM],[5.2,PLATFORM],[12.4,26.2],[27.4,27.5],[HOUSE-.4,29]] as const
const at=(r:number,h:number,s:number):Point=>xyz(k,r,h,s)

/** The covered bridge to the shopping centre: white trusses behind fine mesh. */
function bridge(m:StationBatch,veil:Batch){
  const n=Math.round((HOUSE-WEST)/3.7),step=(HOUSE-WEST)/n
  for(const e of [-1,1]){
    const s=BRIDGE+e*HALF
    m.beam(at(WEST,HIGH-.22,s),at(HOUSE,HIGH-.22,s),.16,.42,white)
    m.beam(at(WEST,HIGH+TOP,s),at(HOUSE,HIGH+TOP,s),.16,.2,white)
    m.beam(at(WEST,HIGH+1.02,s-e*.1),at(HOUSE,HIGH+1.02,s-e*.1),.05,.05,sleeve)
    for(let i=0;i<=n;i++){
      const r=WEST+i*step
      // The escalator and the lift open the northern side.
      m.beam(at(r,HIGH-.4,s),at(r,HIGH+TOP,s),.12,.12,white)
      if(i===n||e>0&&r<UP.r+1.2)continue
      const up=i%2===0
      m.beam(at(r,up?HIGH-.05:HIGH+TOP-.05,s),at(r+step,up?HIGH+TOP-.05:HIGH-.05,s),.1,.12,white)
      veil.quad(at(r,HIGH,s+e*.09),at(r+step,HIGH,s+e*.09),at(r+step,HIGH+TOP,s+e*.09),at(r,HIGH+TOP,s+e*.09),mesh)
    }
  }
  veil.quad(at(WEST-.05,HIGH,BRIDGE-HALF),at(WEST-.05,HIGH,BRIDGE+HALF),at(WEST-.05,HIGH+TOP,BRIDGE+HALF),at(WEST-.05,HIGH+TOP,BRIDGE-HALF),mesh)
  m.axis(k,(WEST+HOUSE)/2,HIGH+TOP+.16,BRIDGE,HOUSE-WEST+.5,.12,2*HALF+.5,0xc9ccca)
  m.axis(k,(WEST+HOUSE)/2,HIGH+TOP+.07,BRIDGE,HOUSE-WEST,.04,2*HALF-.2,white)
  m.axis(k,(WEST+HOUSE)/2,HIGH-.42,BRIDGE,HOUSE-WEST,.05,2*HALF-.1,0xd8d3c9)
  for(let r=WEST+2;r<HOUSE;r+=4.2)m.axis(k,r,HIGH+TOP,BRIDGE,1.3,.05,.14,glowing)
  for(const [r,y] of COLUMNS)for(const e of [-1,1]){
    m.solid.post(at(r,y-.3,BRIDGE+e*1.6),.19,HIGH-y-.1,white,.19,14)
    m.solid.post(at(r,y-.3,BRIDGE+e*1.6),.25,.85,sleeve,.25,14)
  }
  for(const r of [52,62]){
    const h=HIGH-(HIGH-HILL)*(r-HOUSE)/30.1
    for(const e of [-1,1])m.post(at(r,29.4,BRIDGE+e*1.2),.14,h-29.7,white,.14,10)
  }
}

/** White slats around the escalator that climbs to the bridge, and a landing at its top. */
function escalatorHouse(m:StationBatch,veil:Batch){
  const from=START-.6,to=UP.top,near=BRIDGE+HALF,foot=PLATFORM
  for(const e of [-1,1]){
    const r=UP.r+e*1.12
    for(let h=.25;h<2.95;h+=.27)m.beam(at(r,foot+h,from),at(r,HIGH+h,to),.05,.13,white)
    for(const h of [-.55,2.98])m.beam(at(r,foot+h+(h<0?.4:0),from),at(r,HIGH+h,to),.14,.24,white)
    for(let i=0;i<=6;i++){
      const s=from+(to-from)*i/6,h=foot+(HIGH-foot)*i/6
      m.beam(at(r,h-.3,s),at(r,h+3,s),.1,.12,white)
    }
    // The landing. The lift comes to the bridge beside it.
    m.beam(at(r,HIGH+TOP,to),at(r,HIGH+TOP,near),.14,.2,white)
    m.beam(at(r,HIGH-.22,to),at(r,HIGH-.22,near),.14,.42,white)
    m.beam(at(r,HIGH+1.02,to),at(r,HIGH+1.02,near),.05,.05,sleeve)
    veil.quad(at(r,HIGH,to),at(r,HIGH,near),at(r,HIGH+TOP,near),at(r,HIGH+TOP,to),mesh)
  }
  m.beam(at(UP.r,foot+3.16,from),at(UP.r,HIGH+3.16,to),2.5,.12,0xc9ccca)
  m.beam(at(UP.r,HIGH+3.16,to),at(UP.r,HIGH+3.16,near),2.5,.12,0xc9ccca)
  for(let i=1;i<6;i++){
    const s=from+(to-from)*i/6,h=foot+(HIGH-foot)*i/6
    m.glow.axis(k,UP.r,h+3.02,s,1,.05,.14,glowing)
    if(i%2)m.lamp(at(UP.r,h+2.9,s),9,40)
  }
  // Legs under the upper half.
  for(const s of [25.2,31.2]){
    const h=foot+(HIGH-foot)*Math.min(1,(from-s)/(from-to))
    for(const e of [-1,1])m.solid.post(at(UP.r+e*1,foot,s),.12,h-foot-.4,white,.12,10)
  }
}

/** White steel and glass around the lift, with an open frame on top. */
function liftHouse(m:StationBatch,glass:Batch){
  const s=21.4,r=-1.5,w=1.24,d=1.36,top=HIGH+3.1,transom=30.3
  const rings=[PLATFORM+.1,transom,HIGH-.3,top]
  const spot=(e:number,f:number,h:number)=>at(r+e*w,h,s+f*d)
  for(const e of [-1,1]){
    for(const f of [-1,1])m.beam(spot(e,f,LOW),spot(e,f,top+1.5),.12,.12,white)
    for(const h of [...rings,top+1.5])m.beam(spot(e,-1,h),spot(e,1,h),.1,.14,white)
    m.beam(spot(e,-1,top),spot(e,1,top+1.5),.07,.07,white)
    glass.quad(spot(e,-1,PLATFORM),spot(e,1,PLATFORM),spot(e,1,top),spot(e,-1,top),0xa9c3c6)
  }
  for(const f of [-1,1])for(const h of [transom,top,top+1.5])m.beam(spot(-1,f,h),spot(1,f,h),.1,.14,white)
  // The platform doors open on this side, below the first crossbeam.
  glass.quad(spot(-1,1,transom),spot(1,1,transom),spot(1,1,top),spot(-1,1,top),0xa9c3c6)
}

/** Red bricks with white rows across the platform. */
function bricks(){
  const map=slabs('#7c5f55',(i,j)=>172+(i*5+j*3)%7*3,true)
  return {map,mat:platformPaint({map,color:0xd98f7d})}
}

/** The roofs of the platform, and the way over the tracks in the middle. */
export function koivukylaRoof(c:Canopy,m:StationBatch,root:Group,paving:Batch,level:(x:number,z:number,y:number)=>number){
  // The map has a third roof over the escalators, which here is part of their house.
  if(c.id==='w1556198355')return
  platformRoof(c,koivukyla,m,root,level,true)
  if(c.id!=='w1458098794')return
  const details=group('Koivukylän ylikulku'),veil=new Batch(),glass=new Batch()
  root.add(details)
  const inWell=(s:number)=>s>18&&s<43
  bridge(m,veil)
  escalatorHouse(m,veil)
  liftHouse(m,glass)
  // White rows of stones across the bricks.
  for(let s=-36;s<90;s+=9)if(!inWell(s))for(const [a,b] of [[-5.4,-2.7],[-2.7,0],[0,2.7],[2.7,5.4]] as const){
    const row=[[a,s],[b,s],[b,s+.2],[a,s+.2]].map(([r,s]):Point=>{const [x,,z]=at(r,0,s);return [x,level(x,z,PLATFORM)+.011,z]})
    m.quad(row[0],row[1],row[2],row[3],0xddd9d0)
  }
  const screen=paint({transparent:true,opacity:.55,depthWrite:false}),clear=paint({transparent:true,opacity:.3,depthWrite:false}),{map,mat}=bricks()
  veil.add(details,screen,'Sillan verkko')
  glass.add(details,clear,'Hissin lasit')
  const laid=paving.add(details,mat,'Tiilikiveys')
  if(laid)layFloor(laid,k.tx,k.tz,3.6)
  const dispose=details.userData.dispose
  details.userData.dispose=()=>{dispose();for(const item of [screen,clear,map,mat])item.dispose()}
  return (x:number,z:number)=>{
    const r=(z-k.z)*k.tx-(x-k.x)*k.tz,s=(x-k.x)*k.tx+(z-k.z)*k.tz
    // The sides of the escalator, and the space under its upper half.
    return s>24.4&&s<START-.6&&Math.abs(Math.abs(r-UP.r)-1.12)<.35||s>24.8&&s<34.5&&Math.abs(r-UP.r)<1.4
  }
}
