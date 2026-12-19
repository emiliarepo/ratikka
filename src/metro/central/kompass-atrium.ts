import type {Group} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import {add,normal,passage,type Plan,type Section} from '../access/passage.js'
import {arcadeWindow} from './paving.js'

export const kompassShopEdge=10.14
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
  const signMap=typeof document==='undefined'?undefined:paint(1024,384,c=>{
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
