import type {Group,Texture} from 'three'
import {mountKeilaDirectory} from './directory.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {exitBoard,signSymbol,stationName} from '../../parts/platforms/wayfinding.js'
import {type GlazedVestibule,vestibuleBay} from './vestibule.js'

export function keilaFascia(c:CanvasRenderingContext2D,letter:string,width:number,height:number){
  const u=height/2
  c.fillStyle='#fffcf6';c.fillRect(0,0,width,height)
  c.save()
  c.translate(u,0)
  stationName(c,0,u,'Keilaniemi','Kägeludden',width-u)
  c.restore()
  signSymbol(c,'M',0,0,u)
  signSymbol(c,'camera',width-2*u-1,u,u)
  c.fillStyle='#007ac9';c.fillRect(width-u,u,u,u)
  c.fillStyle='#fff';c.font='650 '+u*.79+'px Manrope,Arial';c.fillText(letter,width-u*.8,u*1.79,u*.72)
}

export function glassFront(site:Group,doorFrame:Batch,frame:(u:number,h:number,v:number)=>Point,
    panes:number[],letter:string,lobby:GlazedVestibule&{directory:Texture},line?:Texture){
  const {door}=lobby
  const half=vestibuleBay/2,bays=door.secondOffset?[0,door.secondOffset]:[0]
  const width=vestibuleBay*bays.length,span=door.halfWidth,lintel=2.42,head=lintel+.48
  const stone=0x858480,metal=0x99938c,steel=0x292a2c
  const signs=batchArtwork(1472,240,c=>{
    keilaFascia(c,letter,1472,80)
    stationName(c,80,80,'Keilaniemi','Kägeludden',1472,16.9,true)
    c.fillStyle='#fffcf6';c.fillRect(0,160,1472,80)
    const a=letter==='A'
    exitBoard(c,160,80,[letter,a?'Keilaniementie':'Keilaportti',a?'Kägeluddsvägen':'Kägelporten',
      a?['bus','taxi']:['bus']],'↑',a?333:421,806,86)
  })
  const labels=new Batch(([u,h,v])=>frame(u,h,v),signs)
  function pane(u:number,v:number,lo:number,hi:number,offset:number){
    const a=frame(u,lo,offset),b=frame(v,lo,offset),c=frame(v,hi,offset),d=frame(u,hi,offset)
    panes.push(...a,...b,...c,...a,...c,...d)
  }
  const first=-half,last=width-half,centre=(first+last)/2
  labels.quad([last,lintel,.138],[first,lintel,.138],[first,head,.138],[last,head,.138],0xffffff,undefined,1,79/240,160.5/240)
  doorFrame.box(centre,lintel-.037,0,width+.046,.555,.267,steel)
  for(const u of bays){
    const left=u-half+.144,right=u+half-.144
    labels.quad([left,lintel,-.141],[right,lintel,-.141],[right,head,-.141],[left,head,-.141],
      0xffffff,undefined,1,159/240,.5/240)
    doorFrame.box(u,lintel-.041,-.23,2*span+.38,.044,.23,0xffefb9)
    doorFrame.box(u,-.029,-.27,span*2+.52,.034,1.53,0x494649)
    const mat=(k:number,t:number):Point=>[u+k*(span+.24),.006,t]
    for(const k of [-1,1]){
      doorFrame.quad(mat(0,-1.03),mat(k,-1.03),mat(k,.41),mat(0,.41),0xc2bbb0,[.51,.27,.39,1.24])
    }
    for(let i=0;i<37;i++)doorFrame.box(u,.007,-.996+i*.038,2*span+.51,.003,.009,0x35373a)
    for(let i=-12;i<=12;i++)doorFrame.box(u+i*.118,.008,-.31,.009,.003,1.42,0x8f8c88)
    doorFrame.box(u,head,.033,.055,4.95-head,.07,steel)
    for(const k of [-1,1]){
      const pillar=u+k*half
      if(k===1||u===0){
        doorFrame.box(pillar,0,-.303,.35,4.96,.5,stone)
        doorFrame.box(pillar,0,-.31,.369,.115,.518,metal)
        doorFrame.box(pillar,0,.026,.076,4.95,.104,steel)
      }
      const stile=u+k*span
      pane(stile,pillar-k*.124,.069,lintel-.05,-.076)
      pane(u,pillar,head,4.95,.012)
      doorFrame.box(stile,0,-.11,.102,lintel,.241,metal)
      doorFrame.box(stile-k*.045,.04,.025,.02,lintel-.09,.038,0xe6e1d7)
      doorFrame.box(stile+k*.159,0,-.231,.284,lintel,.217,0x474648)
      for(const row of [.94,1.37]){
        for(let i=0;i<7;i++)doorFrame.box(stile+k*(.31+i*(half-span-.48)/6),row,-.088,.028,.027,.016,0xe3e2dd)
      }
      doorFrame.box(stile+k*.142,0,-.346,.204,lintel-.037,.028,0x545353)
      doorFrame.box(u+k*(half+span)/2,.01,-.073,half-span,.094,.056,metal)
      doorFrame.box(u+k*(half+span)/2,1.01,-.073,half-span,.019,.056,0xeaeae6)
    }
  }
  const notice=line?streetDirectory(site,lobby,line,frame):undefined
  const free=labels.finish(site)
  return ()=>{notice?.();free();signs.dispose()}
}

function streetDirectory(site:Group,lobby:GlazedVestibule&{directory:Texture},line:Texture,frame:(u:number,h:number,v:number)=>Point){
  const world=([u,h,v]:Point)=>frame(...lobby.notice(u,h,v+.24))
  const posts=new Batch(world),panel=new Batch(world,line)
  const free=mountKeilaDirectory(site,lobby.directory,([u,h,v])=>world([3.47-u,h,v]),2.82)
  posts.box(1.58,-.12,0,.063,1.94,.075,0xa9a7a5)
  posts.box(1.58,.72,0,.79,1.39,.14,0xb6b8bf)
  posts.box(1.58,.76,.072,.732,1.32,.031,0x293034)
  panel.quad([1.93,.848,.092],[1.23,.848,.092],[1.23,1.986,.092],[1.93,1.986,.092],0xffffff)
  for(let i=0;i<16;i++){
    const p=(j:number,y:number,r=.207):Point=>[.719+r*Math.sin(j*Math.PI/8),y,r*Math.cos(j*Math.PI/8)]
    const v=.51+.39*Math.cos(i*.72)
    const gap=i===0||i===15
    posts.quad(p(i,-.14),p(i+1,-.14),p(i+1,.78),p(i,.78),0xb6b4af,[v*.6,v*.6,v,v])
    posts.quad(p(i,.78),p(i+1,.78),p(i+1,.925),p(i,.925),gap?0x292a28:0xa8a7a6)
    posts.quad(p(i,.925),p(i+1,.925),p(i+1,.95,0),p(i,.95,0),0xc7c6c3)
  }
  const a=posts.finish(site),b=panel.finish(site)
  return ()=>{free();a();b()}
}
