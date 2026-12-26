import type {Group} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {add,normal,passage,type Plan,type Section} from '../../parts/access/passage.js'
import {arcadeWindow} from './paving.js'

export const kompassShopEdge=13.095
export const galleryEdge=12.48
export const kompassFronts=[
  {side:-1,start:3.64,end:14.42,name:'HESBURGER',trade:'cafe',tone:0xb72d25},
  {side:-1,start:15.16,end:19.68,name:'R-kioski',trade:'kiosk',tone:0xd9a51c},
  {side:1,start:4.15,end:14.18,name:'KARKKITORI',trade:'sweets',tone:0x37242a},
] as const
export const eastCompassHalf=4.8
export const retailLintel=2.46
export const retailEdge=9.95

export function citycenterArcade(group:Group,frame:Batch,foot:Plan,axis:Plan){
  const at=(s:number,d:number)=>add(add(foot,axis,s),normal(axis),d)
  const world=([s,h,d]:Point):Point=>{
    const [x,z]=at(s,d)
    return [x,h-4.2,z]
  }
  const front=new Batch(world),glass=new Batch(world),tiles=arcadeWindow()
  const signMap=typeof document==='undefined'?undefined:batchArtwork(1024,384,c=>{
    c.textAlign='center'
    c.fillStyle='#242727';c.fillRect(0,0,1024,128)
    c.fillStyle='#cbbd98';c.font='600 64px Manrope,Arial,sans-serif'
    c.fillText('C I T Y C E N T E R',512,82)
    c.fillStyle='#514446';c.fillRect(0,128,1024,128)
    c.font='900 96px Arial,sans-serif';c.fillStyle='#fff9ff'
    c.shadowColor='#fed2e0';c.shadowBlur=14
    c.fillText('TOKMANNI',512,224)
    c.shadowBlur=0
    c.fillStyle='#293e3c';c.fillRect(0,256,1024,128)
    c.font='600 74px Manrope,Arial,sans-serif';c.fillStyle='#fffdf2'
    c.fillText('Aseman Lapset ry',512,346)
  })
  const banner=new Batch(world,signMap)
  const left=eastCompassHalf,right=retailEdge,mid=(left+right)/2,w=right-left
  const head=(s:number):Section=>[at(s,left),at(s,right)]
  const slope=Math.atan2(1.87,3.34),width=Math.hypot(1.87,3.34),length=11.8
  const arcade=(s:number,h:number,d:number):Point=>[7.62+s*Math.cos(slope)-d*Math.sin(slope),h,6.61+s*Math.sin(slope)+d*Math.cos(slope)]
  const plan=(s:number,d:number)=>{
    const [x,,z]=arcade(s,0,d)
    return at(x,z)
  }
  const span=(s:number):Section=>[plan(s,0),plan(s,width)]
  const cuts=[head(0),head(3.1),span(0),span(length)]
  const sections=cuts.slice(1).map((b,i)=>passage(cuts[i],b,-4.2,-4.2,{kind:'landing'}))
  const wall=(a:Point,b:Point,h:number,tone:number,batch=front)=>{
    const top=([x,y,z]:Point):Point=>[x,y+h,z]
    batch.quad(a,b,top(b),top(a),tone,[.71,.78,1,.97])
  }
  for(const z of [left,right]){
    const rear=z===left?3.1:5.75
    wall([0,0,z],[rear,0,z],3.1,0x714e42)
    for(let i=0;i<rear/.62;i++)for(let j=0;j<7;j++){
      const d=z+(z===left?.016:-.016),s=i*.62
      wall([s,.1+j*.41,d],[Math.min(rear,s+.61),.1+j*.41,d],.4,0x986955)
    }
  }
  wall([3.1,0,left],arcade(0,0,0),3.12,0xc0beb2)
  for(let i=0;i<18;i++){
    const a=3.1+i*4.52/18,d=left+i*1.81/18
    wall([a,.29,d+.012],[a+.23,.29,d+.105],2.65,i%3?0xc2cec0:0xc9d2c8)
  }
  front.box(3.8,2.95,mid,7.64,.13,w,0x88816e)
  for(let i=0;i<10;i++)for(let j=0;j<7;j++)
    front.box(i*.74+.375,2.933,left+j*.73+.39,.715,.016,.70,0xfffcde)
  const pillar=(s:number,z:number,r:number)=>{
    for(let i=0;i<24;i++){
      const p=(j:number,y:number,rad:number):Point=>[s+rad*Math.cos(j*Math.PI/12),y,z+rad*Math.sin(j*Math.PI/12)]
      const v=(j:number)=>.86+.25*Math.cos(j*Math.PI/12+1.4)
      for(const [a,b,t,tone] of [[0,.31,r+.021,0x878680],[.31,3.1,r,0xddd4c2]])
        front.quad(p(i,a,t),p(i+1,a,t),p(i+1,b,t),p(i,b,t),tone,[.72*v(i),.72*v(i+1),v(i+1),v(i)])
    }
  }
  for(const x of [3.5,4.67])pillar(x,7.9,.38)
  for(const [s,d] of [[8.9,1.92],[4.4,.09]]){
    const [x,,z]=arcade(s,0,d)
    pillar(x,z,.34)
  }
  const corridor=new Batch(([s,h,d])=>world(arcade(s,h,d)))
  for(const s of [.45,length-.58]){
    corridor.box(s,2.77,width/2,.83,.26,width,0x897e70)
    for(let i=0;i<10;i++)corridor.box(s-.34+i*.074,2.759,width/2,.021,.013,width-.45,0x453e36)
  }
  corridor.box(length/2,3.03,width/2,length,.09,width,0xcbbfa6)
  for(const d of [0,width]){
    corridor.box(length/2,0,d,length,3.1,.026,0x404c49)
    corridor.box(length/2,2.68,d===0?.34:width-.34,length,.35,.68,0xafa798)
    corridor.box(length/2,2.98,d===0?.82:width-.82,length,.04,.14,0xfffada)
  }
  for(let i=0;i<15;i++){
    const x=i*.8
    for(let j=0;j<7;j++)wall(arcade(x,j*.4,width-.021),arcade(Math.min(x+.79,length),j*.4,width-.021),.393,0x39504a)
    corridor.box(x+.4,.02,.025,.79,2.65,.018,0x8eaaa3)
    corridor.box(x,.01,.048,.045,2.68,.041,0xc5c2b6)
    for(const y of [.12,.78,.86])corridor.box(x+.4,y,.047,.8,.046,.026,0xddddce)
  }
  for(const d of [0,width/2,width]){
    corridor.box(0,0,d,.12,2.77,.078,0x949591)
    corridor.box(.43,.01,d,.88,.067,.053,0xc6c2b9)
    corridor.box(.84,.076,d,.06,2.11,.053,0xbebebb)
    corridor.box(.43,2.16,d,.88,.056,.053,0xb4aca6)
    wall(arcade(0,.08,d),arcade(.84,.08,d),2.08,0xb3cecc,glass)
  }
  corridor.box(0,2.21,width/2,.095,.082,width,0xdddccf)
  corridor.box(0,2.7,width/2,.12,.33,width,0xbab4aa)
  corridor.box(.16,.008,width/2,.14,.006,width,0x90908a)
  wall(arcade(0,2.29,0),arcade(0,2.29,width),.41,0x847b71,glass)
  corridor.box(length+.039,0,width/2,.08,3.2,width,0x474347)
  tiles.wall(world([-.115,0,-right+.77]),world([-.115,0,-left-.77]),2.43,frame)
  tiles.wall(world(arcade(length-.015,0,.03)),world(arcade(length-.015,0,width-.03)),2.43,frame)
  banner.quad([-.12,retailLintel,left],[-.12,retailLintel,right],[-.12,3.39,right],[-.12,3.39,left],0xffffff,undefined,1,.329,.669)
  banner.quad(arcade(length-.098,2.09,.18),arcade(length-.098,2.09,width-.18),arcade(length-.098,2.72,width-.18),arcade(length-.098,2.72,.18),0xffffff,undefined,1,.329,.335)
  banner.quad(arcade(6,1.66,width-.05),arcade(3,1.66,width-.05),arcade(3,2.08,width-.05),arcade(6,2.08,width-.05),0xffffff,undefined,1,.329)
  const disposers=[front.finish(group),corridor.finish(group),glass.finish(group,.28),tiles.finish(group),banner.finish(group)]
  return {sections,dispose(){disposers.forEach(f=>f());signMap?.dispose()}}
}

const pitch=1.44,westAxis=4.12,row=4*pitch
export const kompassPiers=[
  {x:westAxis,d:row,seat:false},
  {x:westAxis+8*pitch,d:row,seat:true},
] as const

// Heights above the Compass floor, shared by the roof and the hanging signs.
export const kompassHeight=6.6,kompassMesh=kompassHeight-.008
const depth=.32,beamLevel=kompassHeight-depth,secondaryInset=.02
export const secondaryBeam=beamLevel+secondaryInset

export function kompassRoof(batch:Batch,end:number,y:number,high:boolean){
  const roof=kompassHeight,level=y+beamLevel
  const square=(x:number,z:number,r:number,t:number,h:number,tone:number)=>{
    const at=(a:number,b:number):Point=>[x+r*a,level+h,z+t*b]
    batch.quad(at(-1,-1),at(1,-1),at(1,1),at(-1,1),tone)
  }
  square(end+5.5,0,14.5,13.2,depth,0x202126)
  const lamp=(i:number)=>i===-6||i===-2||i===3||i===9
  // The concrete has a pale underside and dark reveals towards the mesh.
  for(let i=-9;i<=11;i++){
    const x=end+westAxis+i*pitch
    for(let j=-9;j<=9;j++){
      const d=j*pitch
      if((i===0||i===8)&&Math.abs(j)===4){
        square(x,d,1.08,1.08,-.035,0xb9b8b2)
      }else if(lamp(i)&&Math.abs(j)<8&&Math.abs(j)!==4){
        square(x,d,.168,.578,.018,0x555451)
        square(x,d,.124,.54,.009,0xfffef3)
      }
    }
  }
  for(let i=-8;i<=11;i++){
    const x=end+westAxis+(i-.5)*pitch,main=i%4===0
    batch.box(x,level+(main?0:.022),0,main?.39:.26,depth,26.4,0x737572)
    square(x,0,main?.195:.13,13.2,main?-.002:secondaryInset,lamp(i)||lamp(i-1)?0xa6a59c:0x858580)
  }
  for(let j=-8;j<=9;j++){
    const d=(j-.5)*pitch,main=j%4===0
    batch.box(end+5.5,level+(main?.004:.026),d,29,.31,main?.39:.26,0x6d6c6a)
    const at=(s:number,k:number):Point=>[end+s,level+(main?.002:.024),d+k*(main?.195:.13)]
    for(let i=-10;i<12;i++){
      const a=Math.max(-9,westAxis+i*pitch),b=Math.min(20,westAxis+(i+1)*pitch)
      if(a>=b)continue
      const l=lamp(i)?1.16:.61,r=lamp(i+1)?1.16:.61
      batch.quad(at(a,-1),at(b,-1),at(b,1),at(a,1),0xa2a19c,[l,r,r,l])
    }
  }
  for(const {x,d,seat} of kompassPiers)for(const side of [-1,1]){
    const count=high?28:16,z=d*side,cx=end+x
    const ring=(i:number,r:number,h:number):Point=>[cx+Math.cos(i*Math.PI*2/count)*r,y+h,z+Math.sin(i*Math.PI*2/count)*r]
    const strip=(a:number,b:number,r:number,tone:number,top=r)=>{
      const light=(i:number)=>.79+.31*Math.cos(i*Math.PI*2/count+side*1.1)
      for(let i=0;i<count;i++){
        const l=light(i),h=light(i+1)
        batch.quad(ring(i,r,a),ring(i+1,r,a),ring(i+1,top,b),ring(i,top,b),tone,[.74*l,.74*h,h,l])
      }
    }
    strip(0,.17,.506,0x9b9586)
    strip(.17,roof-.31,.488,0xb3b4b1)
    for(const h of [.9,1,roof-.54]){
      const r=h>2?.69:.535
      strip(h,h+.026,r,0x6a655b)
      strip(h+.026,h+.037,r,0xf5e7cc)
    }
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,b=cx+.68*Math.cos(a),d=z+.68*Math.sin(a)
      batch.box(b,y+roof-.53,d,.024,.21,.024,0x64605a)
      batch.box(b,y+roof-.61,d,.068,.084,.068,0x847d73)
      square(b,d,.023,.023,-.291,0xd3e6ee)
    }
    if(!seat)continue
    for(const k of [-1,1]){
      const bin=(j:number,r:number,h:number):Point=>[cx+k*.626+r*Math.cos(j*Math.PI/6),y+h,z+r*Math.sin(j*Math.PI/6)]
      for(let j=0;j<12;j++){
        const light=(v:number)=>.37+1.24*Math.cos(v*Math.PI/3+.9)**4
        const l=light(j),h=light(j+1)
        batch.quad(bin(j,.093,.78),bin(j+1,.093,.78),bin(j+1,.106,1.08),bin(j,.106,1.08),0xb9b7ac,[l,h,h,l])
        batch.quad(bin(j,.113,1.08),bin(j+1,.113,1.08),bin(j+1,.085,1.08),bin(j,.085,1.08),0xe6e1d6)
        batch.quad(bin(j,.085,1.08),bin(j+1,.085,1.08),bin(j+1,0,1.08),bin(j,0,1.08),0x363537)
      }
    }
    for(const k of [-1,1]){
      batch.box(cx+k*.94,y,z,.42,.25,.216,0x9e9485)
      batch.box(cx,y,z+k*.94,.216,.25,.42,0x9e9485)
    }
    strip(.23,.317,1.23,0x969591)
    strip(.317,.327,1.23,0x645c51)
    strip(.327,.436,1.23,0xb8b8b6)
    strip(.23,.436,.74,0x6f645d)
    strip(.436,.451,1.23,0xd3d3cf,.742)
  }
}

export function asematunneliColumn(g:Batch,center:Point,height:number,n:number,roof=height,guard=false){
  const v=(i:number,y:number,r:number):Point=>[center[0]+r*Math.cos(i*2*Math.PI/n),center[1]+y,center[2]+r*Math.sin(i*2*Math.PI/n)]
  const ring=(y:number,h:number,r:number,t:number,c:number,bottom:number,top:number)=>{
    if(y>=roof)return
    const shade=(i:number)=>.86+.25*Math.cos(i*2*Math.PI/n)+.09*Math.sin(i*4*Math.PI/n)
    for(let i=0;i<n;i++){
      const a=shade(i),b=shade(i+1)
      g.quad(v(i,y,r),v(i+1,y,r),v(i+1,Math.min(h,roof),t),v(i,Math.min(h,roof),t),c,[a*bottom,b*bottom,b*top,a*top])
    }
  }
  ring(0,.13,.416,.416,0xada7a1,.39,1.14)
  ring(.13,.16,.416,.382,0x918c84,.75,1.26)
  ring(.16,.88,.382,.382,0xd7d0c4,.49,1.06)
  ring(.88,height-.36,.382,.382,0xd7d0c4,1.06,.87)
  ring(height-.36,height-.12,.382,.635,0xcac1b6,.87,.61)
  ring(height-.12,height,.635,.635,0xac9f90,.91,.52)
  if(guard)for(const y of [.79,.91]){
    ring(y,y+.029,.481,.481,0x93928d,.55,1.28)
    ring(y+.029,y+.039,.481,.464,0xede7dc,1.24,1)
  }
}
