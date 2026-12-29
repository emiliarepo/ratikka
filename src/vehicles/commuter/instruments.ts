import type {TrainStock} from '../train-type.js'
import * as T from 'three'
import {painted} from '../seen.js'
import type {VehicleState} from '../artic/index.js'

// Three folded faces share a canvas. Each column spans one cabinet.
/** `cars` has the doors on one side of each car. */
export function instruments(cars:readonly number[],stock:TrainStock='sm5'){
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
  function lamp(x:number,y:number,on:boolean,ink:string){
    circle(x,y,21,black)
    circle(x,y,18,'#93918b')
    circle(x,y,15,on?ink:'#372e2a')
    circle(x-4,y-5,4,on?white:'#746962')
  }
  function display(x:number,w:number,keys:string){
    rect(x,18,w,284,black,10)
    rect(x+29,49,w-58,220,'#102233',4)
    for(let i=0;i<9;i++)for(const y of [26,276])
      rect(x+30+i*(w-60)/9,y,(w-60)/9-6,17,keys,2)
    for(let i=0;i<7;i++)rect(x+w-23,57+30*i,16,22,keys,2)
  }
  const screen=painted()
  let previous=''
  function draw(state:VehicleState){
    const {speed=0,limit=0,nextStop='',distance=0,doors=0,doorSide=0,traction=0,brake=0,clock=0,line=''}=state
    const kph=Math.round(Math.abs(speed)*3.6),metres=Math.round(distance)
    const time=new Date(Math.floor(clock)*1000).toISOString().slice(11,19)
    const effort=Math.round(100*(traction-brake))
    const dim=Math.round((state.night??0)*12)
    const key=[kph,stock==='sm2'?'':time,stock==='sm2'?0:metres,nextStop,line,limit,doors>0,doorSide,effort,dim].join('/')
    if(key===previous)return
    previous=key
    screen.change(()=>{
      const metal=c.createLinearGradient(0,0,0,320)
      const finish={sm2:['#706857','#c8bda2','#918977'],sm4:['#171a1e','#474d51','#272c30'],
        sm5:['#444a4e','#838989','#52595b'],sm7:['#202c39','#50637a','#283b51']}[stock]
      metal.addColorStop(0,finish[0])
      metal.addColorStop(.16,finish[1])
      metal.addColorStop(1,finish[2])
      c.fillStyle=metal
      c.fillRect(0,0,2400,320)
      for(let i=0;i<3;i++)for(const x of [16,784])for(const y of [15,305]){
        circle(i*800+x,y,6,black)
        circle(i*800+x,y,4,'#b1b1ac')
        rect(i*800+x-3,y-1,6,2,grey)
      }
      if(dim)rect(0,0,2400,320,'rgba(2,7,14,'+dim*.045+')')
      texture.needsUpdate=true
      if(stock==='sm2'){
        // A mechanical speed recorder, pressure dial and an annunciator strip.
        rect(930,11,549,78,black,5)
        for(const [i,label] of ['OVET','SEIS','AJO','JKV','MG','R'].entries()){
          const on=[doors>0,brake>0,traction>0,kph>limit,false,false][i]
          rect(944+i*88,30,78,35,on?[amber,red,green,red,amber,white][i]:'#58534a',3)
          text(label,983+i*88,48,20,on?black:'#c2b9a2')
        }
        rect(992,88,248,220,black,8)
        gauge(1116,196,98,kph,150,'km/h')
        gauge(1369,200,84,5-1.6*brake,10,'bar')
        for(const x of [894,1520])for(const y of [145,246])lamp(x,y,y===145&&doors>0,red)
        for(const x of [343,1696]){
          rect(x,44,352,231,black,7)
          for(let i=0;i<6;i++)for(let j=0;j<3;j++)
            lamp(x+40+i*54,88+j*69,i===2&&j===0||i===4&&j===1&&doors>0,j?red:amber)
        }
        return
      }
      if(stock==='sm4'){
        // The two small monitors sit to the left of the speedometer.
        display(351,408,'#d3a135')
        text(nextStop,548,123,36,white,300)
        text(metres+' m',548,203,40,amber)
        display(821,333,'#d3a135')
        text(time,984,94,28)
        text(limit,984,162,65,kph>limit?red:amber)
        text(doors?'OVET AUKI':'AJO ETEEN',984,229,22,green)
        rect(1166,28,270,262,black,6)
        gauge(1301,159,115,kph,200,'km/h')
        lamp(1502,117,doors>0,amber)
        lamp(1502,203,brake>0,red)
        for(let i=0;i<2;i++){
          gauge(1740+208*i,96,75,i?brake*3.8:5-1.6*brake,10,'bar')
          for(let j=0;j<3;j++)lamp(1678+i*220+j*63,226,j===1&&i===0,green)
        }
        return
      }
      if(stock==='sm7'){
        display(112,654,'#536471')
        display(830,388,'#617385')
        display(1234,336,'#617385')
        display(1633,555,'#536471')
        text(line,250,104,43,green)
        text(time,550,104,35)
        text(nextStop,430,197,47,white,530)
        // A digital speed band. The amber mark follows the line limit.
        for(let i=0;i<=40;i++){
          c.save()
          c.translate(1021,168)
          c.rotate(Math.PI*(.77+1.46*i/40))
          rect(i%4?87:78,-2,i%4?10:19,4,i*5<=kph?'#5adcee':'#647b8d')
          c.restore()
        }
        c.save()
        c.translate(1021,168)
        c.rotate(Math.PI*(.77+1.46*limit/200))
        rect(73,-4,30,8,amber)
        c.restore()
        text(kph,1021,153,66,kph>limit?red:white)
        text('km/h',1021,203,21,'#9ccde2')
        text(limit,1021,242,26,amber)
        rect(1269,60,267,37,'#244965')
        text(time,1402,80,23)
        text(nextStop,1402,128,26,white,237)
        text(metres+' m',1402,172,40,amber,235)
        rect(1269,211,267,44,doors?'#8f4e12':'#12574d')
        text(doors?'OVET AUKI':'AJO ETEEN',1402,234,22)
        for(let i=0;i<cars.length;i++){
          const x=1681+i*113
          rect(x,101,108,76,'#b3c2ca',8)
          for(const side of [-1,1])for(const dx of [21,68])
            rect(x+dx,129+side*35,18,19,doors&&doorSide===side?red:'#138168')
        }
        text(limit,1907,225,38,kph>limit?red:white)
        for(let i=0;i<4;i++)lamp(2296,62+i*62,i===1&&traction>0,green)
        return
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
    })
  }
  return {texture,draw,watch:screen.watch}
}
