import {paint} from '../stations/finishes.js'
import {Batch,type Point} from '../stations/frame.js'
import {exitBanks,exitBoard,signSymbol,stationName} from '../stations/wayfinding.js'
import type {PlatformInterior} from '../stations/interior.js'

const labels=['terminal','health','liftsWest','liftsEast','one','two','narinkka','salomonkatu',
  'guide','blue','leaf','dusk','enamel','exit','recycle','city'] as const
type Print=(typeof labels)[number]

export function healthBoard(c:CanvasRenderingContext2D){
  c.fillStyle='#10141d';c.fillRect(0,0,1024,176)
  c.textAlign='left';c.textBaseline='alphabetic'
  c.fillStyle='#ebfbff';c.shadowColor='#9eddf9';c.shadowBlur=6
  c.font='112px Arial';c.fillText('↑',27,123,136)
  c.strokeStyle='#e3f7fc';c.lineWidth=4;c.strokeRect(165,25,244,126)
  c.font='bold 41px Arial'
  c.fillText('Helsinki',183,76);c.fillText('Helsingfors',183,126,207)
  c.font='bold 32px Arial'
  c.fillText('Terveys- ja hyvinvointikeskus',443,49,562)
  c.fillText('Central för hälsa och välbefinnande',443,101,562)
  c.fillText('Health and Well-being Centre',443,148,562)
}

function poster(c:CanvasRenderingContext2D,key:'blue'|'leaf'|'dusk'|'city'){
  c.scale(4,1)
  const [sky,water,sun,text]={
    blue:['#32599b','#174079','#f7a44d','SAARET'],leaf:['#348c82','#113b3a','#f0f3ae','METSÄ'],
    dusk:['#cc437d','#392b65','#ffb467','HÄMÄRÄ'],city:['#e36842','#6e263b','#ffdd8f','HELSINKI'],
  }[key]
  const gradient=c.createLinearGradient(0,0,0,195)
  gradient.addColorStop(0,sky);gradient.addColorStop(1,sun)
  c.fillStyle=gradient;c.fillRect(0,0,192,256)
  c.fillStyle=sun;c.beginPath();c.arc(112,109,48,0,Math.PI*2);c.fill()
  c.fillStyle=water
  for(let i=0;i<34;i++){
    const x=i*6,h=114+19*Math.sin(i*.27)+7*Math.cos(i*1.1)
    if(key==='leaf'){
      c.beginPath();c.moveTo(x,63+h*.4+31*Math.sin(i));c.lineTo(x-23,h+40)
      c.lineTo(x+23,h+40);c.fill()
    }else if(key==='city'){
      c.fillRect(x,h-16,15,120)
      c.fillStyle=sun
      for(let j=0;j<4;j++)c.fillRect(x+2,h-12+j*6,2,2)
      c.fillStyle=water
    }else c.fillRect(x,94+h*.4,9,119)
  }
  c.fillRect(0,155,192,108)
  if(key==='blue'||key==='dusk'){
    c.fillStyle='#fffbec'
    c.beginPath();c.moveTo(91,74);c.lineTo(91,163);c.lineTo(57,163);c.fill()
    c.beginPath();c.moveTo(95,87);c.lineTo(95,163);c.lineTo(129,163);c.fill()
    c.fillRect(54,167,78,6)
    for(let i=0;i<53;i++)c.fillRect((i*67)%192,175+((i*37)%24),i%13+4,.85)
  }
  c.textAlign='center';c.fillStyle='#fffced'
  c.font='bold 27px Arial';c.fillText(text,96,220,172)
  c.font='bold 10px Arial';c.fillText('H E L S I N K I    •    F I',96,241)
  c.font='bold 9px Arial';c.fillText('KAUPUNKI      /      STADEN',96,22)
}

export function graphics({group,frame:{world},line,station}:PlatformInterior){
  const [west,east]=exitBanks(station)
  const height=256
  const map=paint(768,height*labels.length,c=>{
    for(const [i,key] of labels.entries()){
      c.save()
      c.translate(0,height*(labels.length-i-1))
      c.beginPath();c.rect(0,0,768,height);c.clip()
      const rect=(x:number,y:number,w:number,h:number,color:string)=>{
        c.fillStyle=color;c.fillRect(x,y,w,h)
      }
      const text=(s:string,x:number,y:number,px:number,color:string,w=710)=>{
        c.font='bold '+px+'px Arial, sans-serif';c.fillStyle=color;c.fillText(s,x,y,w)
      }
      const white='#fbfbf4',ink='#213245'
      c.textBaseline='middle'
      rect(0,0,768,height,ink)
      if(key==='terminal'){
        rect(0,0,768,height,'#172034')
        c.shadowBlur=30;c.shadowColor='#68d7ff'
        c.textAlign='center'
        text('KAMPPI',384,82,94,white)
        text('H E L S I N K I',384,148,29,white)
        text('Bussiterminaali  Busstation',384,207,47,white)
      }else if(key==='health'){
        c.scale(.75,height/176)
        healthBoard(c)
      }else if(key==='guide'){
        rect(0,0,768,height,'#f2ebd6')
        rect(0,0,768,34,'#067eb9')
        text('Kamppi   Kampen',32,18,26,white)
        rect(48,58,14,174,'#ed5728')
        for(const [j,s] of line.entries()){
          const y=58+174*j/Math.max(1,line.length-1)
          if(s.id===station.id)rect(79,y-4,681,9,'#a8def1')
          rect(41,y-3,28,6,s.id===station.id?ink:'#e7572a')
          text(s.fi,90,y,9,ink,298);text(s.sv,414,y,9,ink,322)
        }
      }else if(key==='blue'||key==='leaf'||key==='dusk'||key==='city'){
        poster(c,key)
      }else if(key==='exit'){
        rect(0,0,768,256,'#00985f')
        text('↑',53,115,239,white,207)
        rect(335,26,86,206,white)
        c.fillStyle=white;c.beginPath();c.arc(518,51,25,0,Math.PI*2);c.fill()
        c.strokeStyle=white;c.lineWidth=28;c.lineJoin='round'
        c.beginPath();c.moveTo(425,136);c.lineTo(502,88);c.lineTo(602,121);c.lineTo(667,84)
        c.moveTo(567,114);c.lineTo(497,156);c.lineTo(621,221)
        c.moveTo(497,156);c.lineTo(412,197);c.stroke()
      }else if(key==='recycle'){
        rect(0,0,768,height,'#e1e3d8')
        rect(12,7,744,36,'#176442')
        c.textAlign='center'
        text('P A P E R I   /   P A P P E R',384,25,28,white)
        text('♻',384,125,155,'#206344',577)
        text('Kiitos!  Tack!',384,218,32,'#206344')
      }else if(key==='one'||key==='two'){
        const one=key==='one'
        rect(0,0,768,height,'#151c25');rect(14,15,596,226,'#1c40a4')
        text(one?'Vuosaari / Nordsjö':'Kivenlahti / Stensvik',104,80,54,white,475)
        text(one?'Mellunmäki / Mellungsbacka':'Tapiola / Hagalund',104,177,54,white,475)
        for(const j of [0,1])text('M'+(j+1),28,80+j*97,43,white)
        c.textAlign='center';text(one?'1':'2',685,128,141,white)
      }else if(key==='enamel'){
        stationName(c,0,128,station.fi,station.sv,768,20)
        rect(0,128,768,128,white)
        signSymbol(c,'M',0,128,39,128)
        signSymbol(c,'bus',40,128,39,128)
      }else{
        const ac=key==='salomonkatu'||key==='liftsWest',lift=key==='liftsEast'||key==='liftsWest'
        exitBoard(c,0,height,ac?west:east??west,'↑',0,768,123,lift)
      }
      c.restore()
    }
  })
  const prints=new Batch(world,map)
  function print(key:Print,a:Point,b:Point,h:number){
    prints.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff,undefined,1,.985/labels.length,(labels.indexOf(key)+.0075)/labels.length)
  }
  return {print,finish(){
    const free=prints.finish(group)
    return ()=>{free();map.dispose()}
  }}
}
export type PrintPanel=ReturnType<typeof graphics>['print']
