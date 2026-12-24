import * as T from 'three'
import {painted} from '../seen.js'
import type {VehicleState} from '../artic/index.js'

// Three folded faces share a canvas. Each column spans one cabinet.
/** `cars` has the doors on one side of each car. */
export function instruments(cars:readonly number[]){
  const canvas=document.createElement('canvas')
  canvas.width=2400
  canvas.height=320
  const c=canvas.getContext('2d')!
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.minFilter=T.LinearFilter
  texture.generateMipmaps=false
  const white='#edf1e8',black='#0c1015',grey='#40454b',amber='#ffb329',green='#46e692',red='#ff4937'
  function rect(x:number,y:number,w:number,h:number,ink:string,r=0){
    c.fillStyle=ink
    c.beginPath()
    c.roundRect(x,y,w,h,r)
    c.fill()
  }
  function text(s:string|number,x:number,y:number,size:number,color=white,width=800){
    c.font='bold '+size+'px Arial'
    c.textAlign='center'
    c.textBaseline='middle'
    c.fillStyle=color
    c.fillText(String(s),x,y,width)
  }
  function circle(x:number,y:number,r:number,ink:string){
    c.fillStyle=ink
    c.beginPath()
    c.arc(x,y,r,0,Math.PI*2)
    c.fill()
  }
  function gauge(x:number,y:number,r:number,reading:number,max:number,unit:string){
    circle(x,y,r+6,black)
    circle(x,y,r+2,'#9b9f9e')
    circle(x,y,r,'#191d22')
    c.save()
    c.translate(x,y)
    const angle=(v:number)=>Math.PI*(.77+1.46*v/max)
    for(let i=0;i<=40;i++){
      const a=angle(i*max/40),dx=Math.cos(a),dy=Math.sin(a)
      c.save()
      c.rotate(a)
      rect(.81*r,-1,i%4?.09*r:.17*r,i%4?1.5:3,white)
      c.restore()
      if(i%8===0)text(i*max/40,dx*r*.69,dy*r*.69,r*.17)
    }
    text(unit,0,r*.39,.15*r,'#bec9cf')
    c.rotate(angle(reading))
    rect(-.16*r,-2,.99*r,4,'#ffefe1')
    circle(0,0,r*.1,'#bd402d')
    c.restore()
  }
  function button(x:number,y:number,label:string,hue:string){
    rect(x,y,48,31,black,4)
    rect(x+4,y+4,40,23,hue,2)
    text(label,x+24,y+16,16,black,36)
  }
  function monitor(x:number,w:number){
    rect(x,16,w,288,black,8)
    rect(x+4,20,w-8,280,grey,6)
    rect(x+31,50,w-62,214,'#112438')
    for(let i=0;i<10;i++)for(const y of [26,270]){
      const u=x+30+i*(w-60)/10
      rect(u,y,(w-60)/10-4,22,'#acb7bd',3)
      rect(u+2,y+2,(w-60)/10-8,18,black,2)
      text(i+1,u+(w-60)/20,y+12,12)
    }
    for(let j=0;j<6;j++)rect(x+w-26,67+j*30,20,20,black,3)
  }
  const screen=painted()
  let previous=''
  function draw(state:VehicleState){
    const {speed=0,limit=0,nextStop='',distance=0,doors=0,doorSide=0,traction=0,brake=0,clock=0,line=''}=state
    const kph=Math.round(Math.abs(speed)*3.6),metres=Math.round(distance)
    const time=new Date(Math.floor(clock)*1000).toISOString().slice(11,19)
    const effort=Math.round(100*(traction-brake))
    const key=[kph,time,metres,nextStop,line,limit,doors>0,doorSide,effort].join('/')
    if(key===previous)return
    previous=key
    screen.change(()=>{
      const metal=c.createLinearGradient(0,0,0,320)
      metal.addColorStop(0,'#444a4e')
      metal.addColorStop(.16,'#838989')
      metal.addColorStop(1,'#52595b')
      c.fillStyle=metal
      c.fillRect(0,0,2400,320)
      for(let i=0;i<3;i++)for(const x of [16,784])for(const y of [15,305]){
        circle(i*800+x,y,6,black)
        circle(i*800+x,y,4,'#b1b1ac')
        rect(i*800+x-3,y-1,6,2,grey)
      }
      monitor(43,385)
      text('SEURAAVA  /  NÄSTA',235,79,20,'#9dcbe7')
      text(nextStop,235,135,49,white,302)
      text(metres+' m',235,209,46,amber)
      rect(464,25,303,165,black,5)
      rect(477,39,277,100,'#232f36')
      text('LINJA    '+line,617,65,21)
      text(time,617,109,38,green)
      for(let i=0;i<9;i++)rect(478+i*31,149,25,24,grey,2)
      button(485,225,'SOS',red)
      button(542,225,'R',white)
      rect(846,39,95,246,black,5)
      text('JKV',894,60,21)
      text(limit,894,108,43,kph>limit?red:amber)
      for(let i=0;i<9;i++)rect(859,143+i*14,69,9,i<Math.ceil(kph/20)?red:'#542123')
      rect(1031,10,224,220,black,4)
      gauge(1143,119,101,kph,200,'km/h')
      rect(1096,169,94,49,black,5)
      text(kph,1143,194,44,kph>limit?red:white)
      gauge(1392,83,52,5-1.6*brake,10,'bar')
      gauge(1519,83,52,3.8*brake,10,'bar')
      for(let i=0;i<2;i++){
        const x=1386+i*83
        rect(x,157,65,139,black,4)
        text(i?'J':'V',x+32,177,20)
        for(let j=0;j<10;j++)rect(x+15,275-9*j,35,6,j<(i?-effort:effort)/10?(i?amber:green):grey)
      }
      for(const [i,label] of ['OVET','SEIS','AJO','R'].entries()){
        button(966,31+i*49,label,[doors?amber:green,brake?red:'#a0372d',traction?green:'#428571','#aa8132'][i])
        button(1272,31+i*49,['!','△','MG','P'][i],[kph>limit?red:'#912e26',amber,'#aa6420',white][i])
      }
      rect(970,236,375,65,black,3)
      // The driver changes ends to go the other way, so this desk always drives forward.
      text(doors?'OVET AUKI':'AJO ETEEN',1124,269,32,doors?amber:green)
      for(let i=0;i<3;i++)circle(1267+i*27,268,8,i===1?amber:grey)
      monitor(1630,430)
      rect(1662,51,366,211,'#c7d4d7')
      text('JUNAN TILA',1845,79,21,black)
      const names=cars.length===2?'BA':'BCDA'
      for(let i=0;i<cars.length;i++){
        const x=1677+(i+(4-cars.length)/2)*85
        rect(x,110,82,60,grey,8)
        rect(x+3,113,76,54,'#edf6f5',7)
        text(names[i],x+41,140,21,black)
        for(const sign of [-1,1])for(const dx of cars[i]===1?[40]:[21,59]){
          rect(x+dx-9,133+sign*26,18,14,doors&&doorSide===sign?red:'#18834a')
        }
      }
      text(doors?(doorSide===1?'OIKEA':'VASEN'):'LUKITTU',1844,216,33,black)
      for(let j=0;j<5;j++)for(let i=0;i<3;i++)button(2089+i*53,36+j*52,
        ['P','V','!','O','A','L','MG','↔','S','T','K','M','1','2','3'][j*3+i],[amber,white,'#0a9a64',red][(i+j)%4])
      for(const y of [95,219]){
        circle(2315,y,35,black)
        circle(2315,y,26,grey)
        rect(2312,y-27,6,19,white)
      }
      texture.needsUpdate=true
    })
  }
  return {texture,draw,watch:screen.watch}
}
