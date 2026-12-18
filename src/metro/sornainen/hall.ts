import {pavilion,wellLength} from './pavilion.js'
import type {Group} from 'three'
import {concourseSigns} from '../access/concourse-signs.js'
import {passageFinish} from '../access/passage-finish.js'
import type {StreetThreshold} from '../access/street-portal.js'
import {add,mix,normal,point,sample,unit,type Plan,type Passage} from '../access/passage.js'
import {clockHands} from '../east/kurvi-bank.js'
import {Batch} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import {bankHalf,lobbyWidth} from './north-apron.js'
import type {kurviPassages} from './kurvi.js'

function bankSignals(art:Batch,signs:ReturnType<typeof concourseSigns>,s:Passage){
  const n=normal(s.axis),offset=(bankHalf+lobbyWidth)/2
  for(const k of [1,-1]){
    const axis:Plan=[s.axis[0]*k,s.axis[1]*k],t=k===1?0:1,h=s.y+t*s.rise
    const centre=sample(s,t,.5)
    const p=(x:number,y:number,d:number)=>point(add(add(centre,n,d),axis,x),h+y)
    for(const d of [-offset,offset]){
      const q=add(add(centre,n,d),axis,-.119)
      signs.face(q,axis,h+2.357,2.02,.205,k===1?'lift':['A–E','','','↑'])
    }
    for(const [i,lane] of s.lanes.entries()){
      const d=(i-1)*s.laneWidth,go=lane===k
      const panel=(a:number,b:number,x:number,height:number,colour:number)=>
        art.quad(p(x,height,d+a),p(x,height,d+b),p(x,2.61,d+b),p(x,2.61,d+a),colour)
      panel(-.017,.017,-.36,2.95,ink)
      panel(-.25,.25,-.36,2.37,ink)
      for(const v of [-.132,.132]){
        const ray=(j:number,t:number,r:number)=>p(-.36-t,2.49+Math.sin(j*Math.PI/6)*r,d+v+Math.cos(j*Math.PI/6)*r)
        for(let j=0;j<12;j++){
          art.quad(ray(j,.003,.085),ray(j+1,.003,.085),ray(j+1,.009,.041),ray(j,.009,.041),go?0x098575:0x8c3424)
          art.quad(ray(j,.009,.041),ray(j+1,.009,.041),ray(j,.009,0),ray(j,.009,0),go?0x7affdd:0xff7c61)
        }
      }
    }
  }
}

const ink=0x202633,steel=0xa7acaa,glass=0x849b98,light=0xfffef5
function maps(group:Group,sections:Passage[]){
  if(typeof document==='undefined')return ()=>{}
  const paper=paint(1024,352,c=>{
    c.fillStyle='#0882bf'
    c.fillRect(0,0,1024,352)
    c.font='bold 22px Arial'
    const labels=['Lähialue   Närområde','Metro   Metro','Bussit   Bussar']
    for(let i=0;i<3;i++){
      const left=i*340+10
      c.fillStyle='#f8fcff'
      c.fillText(labels[i],left+8,31)
      c.fillRect(left,44,327,289)
      if(i===2){
        c.fillStyle='#0077bb'
        c.font='bold 16px Arial'
        c.fillText('Sörnäinen    Sörnäs',left+12,69)
        for(let j=0;j<20;j++){
          c.fillStyle=j%2?'#cee8f6':'#edf5ff'
          c.fillRect(left+8,80+j*12,307,12)
          for(let k=0;k<8;k++){
            c.fillStyle='#65787c'
            c.fillRect(left+15+k*38,84+j*12,8+(j*7+k*9)%21,4)
          }
        }
      }else if(i===0){
        c.save()
        c.beginPath()
        c.rect(left+5,49,317,278)
        c.clip()
        c.translate(left+170,185)
        c.rotate(-.4)
        for(let j=-5;j<6;j++)for(let k=-5;k<6;k++){
          c.fillStyle=(j*3+k*7)%7?'#d7ded9':'#bbdfb7'
          c.fillRect(53*j,37*k,45,29)
        }
        c.fillStyle='#dd2925'
        c.fillRect(-18,-16,36,32)
        c.fillStyle='#fff'
        c.font='bold 29px Arial'
        c.fillText('M',-12,11)
        c.restore()
      }else{
        c.fillStyle='#dd4221'
        c.fillRect(left+12,184,298,8)
        for(let j=0;j<16;j++){
          c.strokeStyle='#c42821'
          c.lineWidth=3
          c.beginPath()
          c.arc(left+17+19*j,188,5,0,Math.PI*2)
          c.fillStyle='#fff'
          c.fill()
          c.stroke()
          c.fillStyle='#718084'
          c.fillRect(left+15+19*j,j%2?201:120,4,52+j%4*4)
        }
      }
    }
  })
  const displays=new Batch(p=>p,paper)
  for(const s of sections){
    const towards=normal(s.axis),p=add(sample(s,.5,1),towards,.034)
    const u=unit(s.poly[1],s.poly[2]),a=add(p,u,-1.7),b=add(p,u,1.7)
    displays.quad(point(a,s.y+.86),point(b,s.y+.86),point(b,s.y+2.03),point(a,s.y+2.03),0xffffff)
  }
  const done=displays.finish(group)
  return ()=>{done();paper.dispose()}
}

export function kurviHall(group:Group,main:Passage[],east:ReturnType<typeof kurviPassages>,head:number,threshold:StreetThreshold){
  const art=new Batch(p=>p),signs=concourseSigns(art,'Sörnäinen','Sörnäs')
  const s=east.sections
  const facade=passageFinish(art,{stone:0xdbd6c7,way:0x413f41,walls:0x554d49,ceiling:0xb8b5aa},head)
  const vault=passageFinish(art,{stone:0x715b4c,way:0x38333e,walls:0x302938,ceiling:0x393435},head)
  for(const part of [...main,...s]){
    if(part===main[12]){vault.finish(part);continue}
    const shop=part===main[7]||part===main[8]||part===s[22]||part===main[1]||part===s[19]
    facade.finish(part,shop?0:undefined,part===main[1]?part.len:part===main[2]?wellLength:0)
  }
  for(const {a,b,y} of east.caps)facade.wall(a,b,y,y,'light')
  signs.entrance(threshold,'A')
  for(const {door,at,rim,y,axis} of east.entrances){
    const open=door.label==='D'||door.label==='E'
    signs.entrance(door.threshold,door.label,open)
    if(door.label==='B'){
      for(const k of [-1,1]){
        const v=add(at(-.19),normal(axis),1.04*k)
        signs.face(v,axis,y+2.209,1.82,.161,'lift')
      }
      const p=at(-.096)
      art.box(p[0],y,p[1],.21,2.41,.2,ink)
    }
    if(!open)continue
    for(const i of [0,1] as const){
      const a=rim(0)[i],b=rim(8.05)[i],n=normal(axis),dir=i===0?1:-1
      const outer=add(a,n,dir*.137),end=add(b,n,dir*.137)
      const band=(l:Plan,r:Plan,lo:number,hi:number,c:number)=>
        art.quad(point(l,y+lo),point(r,y+lo),point(r,y+hi),point(l,y+hi),c,[.58,.65,.99,.96])
      band(a,b,-4.32,.37,0x93918e)
      band(outer,end,-.29,.37,0x696963)
      band(a,outer,-.085,.37,steel)
      band(a,b,.37,1.04,glass)
      band(a,b,1.04,1.105,steel)
      band(add(a,n,-.009*dir),add(b,n,-.009*dir),.16,.22,light)
      for(let j=0;j<=7;j++){
        const [x,z]=mix(a,b,j/7)
        art.box(x,y+.34,z,.052,.77,.052,steel)
      }
    }
    const [a,b]=rim(8.05)
    art.quad(point(a,y-1.04),point(b,y-1.04),point(b,y+1.105),point(a,y+1.105),0x6a6b69)
    signs.face(add(at(8.05),axis,-.04),axis,y+.17,door.threshold.halfWidth*1.94,.39,'name')
  }
  bankSignals(art,signs,main[12])
  const gate=main[11],h=gate.y
  const readers=[.029,.227,.410,.590,.773,.971].map(w=>sample(gate,.28,w))
  for(const [x,z] of readers){
    art.box(x,h,z,.198,.064,.198,steel)
    art.box(x,h+.064,z,.074,.938,.074,steel)
    art.box(x,h+.973,z,.181,.254,.123,ink)
    art.box(x,h+1.195,z,.188,.055,.131,0x05aaf4)
    for(const k of [-1,1])art.box(x,h+1.07,z+.066*k,.148,.098,.009,0x267bc3)
  }
  for(const [offset,width,c] of [[.27,.46,0x62656a],[.71,.034,0xe7b637]]){
    const a=sample(gate,offset,0),b=sample(gate,offset,1),l=add(a,gate.axis,width),r=add(b,gate.axis,width)
    art.quad(point(a,h+.011),point(b,h+.011),point(r,h+.011),point(l,h+.011),c)
  }
  for(const [a,b] of [[sample(main[5],.53,0),sample(main[5],.53,.5)],
                      [sample(s[20],.47,1),sample(s[20],.47,.5)],[sample(s[24],.44,0),sample(s[24],.44,.5)]]){
    const n=normal(unit(a,b)),p=(u:Plan,t:number)=>point(add(u,n,t),h+.009)
    art.quad(p(a,-.087),p(a,.087),p(b,.087),p(b,-.087),0x413f41)
  }
  const board=(part:Passage,t:number,exit:Parameters<typeof signs.hanging>[5],width=2.76,reverse=false)=>{
    const [x,z]=part.axis
    signs.hanging(sample(part,t,.5),reverse?[-x,-z]:part.axis,part.y,width,'platform',exit,head)
  }
  board(main[7],.52,['A–E','Hämeentie','Tavastvägen','↑'],3.32)
  board(main[10],.27,['A–E','Helsinginkatu','Helsingegatan','↑'],2.86)
  board(s[19],.54,['C–E','Hämeentie','Tavastvägen','↑'],3.09,true)
  board(s[21],.48,['C','Helsinginkatu','Helsingegatan','↑'],2.8,true)
  board(s[22],.64,['D E','Hämeentie','Tavastvägen','↑'],3.13,true)
  board(s[25],.57,['E','Hämeentie','Tavastvägen','↑'],2.92,true)
  signs.hanging([837.78,-1998.05],[1,0],h,2.38,'lift','platform')
  signs.hanging([867.46,-1970.35],[-1,0],h,2.18,['D','Helsinginkatu','Helsingegatan','↑'],'platform')
  const base=sample(gate,.15,.226),axis=gate.axis,n=normal(axis)
  const [x,z]=add(base,axis,-.022),clock=clockHands({x,y:h-.328,z,bearing:Math.atan2(axis[0],-axis[1])})
  group.add(clock.hands)
  for(let i=0;i<48;i++){
    const r=(a:number,size:number,m:number)=>point(add(add(base,n,Math.sin(a)*size),axis,m),h+2.552+Math.cos(a)*size)
    const a=i*Math.PI/24,b=a+Math.PI/24
    for(const [size,m,c] of [[.335,0,ink],[.305,-.011,light]])
      art.quad(r(a,0,m),r(a,size,m),r(b,size,m),r(a,0,m),c)
    if(!(i%4))art.quad(r(a,.282,-.016),r(a+.057,.282,-.016),r(a+.057,.226,-.016),r(a,.226,-.016),ink)
  }
  art.box(base[0],h+2.87,base[1],.037,.14,.037,steel)
  const release=[pavilion(group,art,main[1],main[2]),art.finish(group),facade.disposeWith(group),vault.disposeWith(group),signs.finish(group),maps(group,[main[7],s[22]]),clock.dispose]
  return {readers,update:clock.update,dispose(){for(const f of release)f()}}
}
