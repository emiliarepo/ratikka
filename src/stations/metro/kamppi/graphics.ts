import {signPanels} from '../../parts/platforms/finishes.js'
import type {Point} from '../../parts/platforms/frame.js'
import {exitBanks,exitBoard,fitText,liftPair,metroRed,signSymbol,stationName} from '../../parts/platforms/wayfinding.js'
import type {PlatformInterior} from '../../parts/platforms/interior.js'

const labels=['terminal','health','liftsWest','liftsEast','narinkka','salomonkatu',
  'westExit','guide','blue','leaf','dusk','liftPair','enamel','exit','exitDown','recycle','city'] as const
type Print=(typeof labels)[number]

export const terminalWall=0x10121d

function terminalLettering(c:CanvasRenderingContext2D){
  c.textAlign='left'
  c.textBaseline='alphabetic'
  c.save()
  c.translate(465,192);c.scale(447,167)
  const halo=c.createRadialGradient(0,0,.07,0,0,1)
  halo.addColorStop(0,'rgba(28,117,185,.38)')
  halo.addColorStop(1,'rgba(15,78,143,0)')
  c.fillStyle=halo;c.fillRect(-1,-1,2,2)
  c.restore()
  c.shadowColor='#55c6ff'
  c.fillStyle='#f4fdff'
  c.shadowBlur=4
  c.font='bold 70px Arial'
  fitText(c,'Bussiterminaali  Busstation',78,335,884)

  c.translate(227,79)
  c.scale(.54,.54)
  c.beginPath()
  function contour(...points:number[]){
    c.moveTo(points[0],points[1])
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.closePath()
  }
  contour(0,0,44,0,44,81,84,0,133,0,84,88,135,192,85,192,44,102,44,192,0,192)
  contour(150,192,196,0,251,0,297,192,252,192,245,157,200,157,193,192)
  contour(206,124,222,42,239,124)
  contour(319,0,374,0,407,125,437,0,494,0,494,192,451,192,452,56,420,192,389,192,359,56,359,192,319,192)
  for(const x of [531,674]){
    c.moveTo(x,0);c.lineTo(x+58,0)
    c.bezierCurveTo(x+101,0,x+119,26,x+119,61)
    c.bezierCurveTo(x+119,100,x+96,122,x+60,122)
    c.lineTo(x+43,122);c.lineTo(x+43,192);c.lineTo(x,192);c.closePath()
    c.moveTo(x+43,37);c.lineTo(x+57,37)
    c.bezierCurveTo(x+87,37,x+87,87,x+57,87)
    c.lineTo(x+43,87);c.closePath()
  }
  c.rect(817,0,44,192)
  c.fill('evenodd')
  c.lineWidth=3;c.lineJoin='round';c.strokeStyle='#e7fcff';c.stroke()
  c.font='bold 76px Arial'
  const letters=[196,269,339,402,472,513,590,662]
  for(const [i,x] of letters.entries()){
    c.fillText('HELSINKI'[i],x,303)
    c.strokeText('HELSINKI'[i],x,303)
  }
}

export const healthHeight=152

export function healthBoard(c:CanvasRenderingContext2D,turn=false){
  c.fillStyle='#07090d';c.fillRect(0,0,1024,healthHeight)
  c.textAlign='left';c.textBaseline='alphabetic'
  c.fillStyle=c.strokeStyle='#e2faff'
  c.shadowColor='#69d1ff';c.shadowBlur=2.2
  c.lineWidth=10
  c.beginPath()
  const arrow=turn?123:91
  c.moveTo(arrow-50,81);c.lineTo(arrow,31);c.lineTo(arrow+50,81)
  c.moveTo(arrow,30);c.lineTo(arrow,132)
  if(turn)c.lineTo(8,132)
  c.stroke()
  c.beginPath()
  c.lineWidth=5
  c.moveTo(190,26);c.lineTo(411,26);c.lineTo(411,102)
  c.quadraticCurveTo(411,124,389,124);c.lineTo(317,124)
  c.quadraticCurveTo(305,124,300.5,132)
  c.quadraticCurveTo(296,124,284,124);c.lineTo(212,124)
  c.quadraticCurveTo(190,124,190,102);c.closePath();c.stroke()
  c.font='bold 34px Arial'
  fitText(c,'Helsinki',208,70,185);fitText(c,'Helsingfors',208,105,185)
  c.font='bold 31px Arial'
  fitText(c,'Terveys- ja hyvinvointikeskus',452,44,553)
  fitText(c,'Central för hälsa och välbefinnande',452,85,553)
  fitText(c,'Health and Well-being Centre',452,126,553)
}

export function kampinkujaExit(c:CanvasRenderingContext2D){
  c.fillStyle='#fffcf6'
  c.fillRect(0,0,1536,112)
  c.fillStyle=metroRed
  c.fillRect(0,0,1024,56)
  c.save()
  c.translate(942,0)
  stationName(c,0,56,'Kamppi','Kampen',594)
  c.restore()
  c.fillStyle='#253240'
  c.textBaseline='alphabetic'
  c.textAlign='left'
  const lines=(a:string,b:string,x:number,limit:number)=>{
    c.font='500 23px Arial'
    fitText(c,a,x,79,limit)
    fitText(c,b,x,104,limit)
  }
  const bays=(n:string,x:number)=>{
    c.font='17px Arial'
    for(const [i,t] of ['Laiturit','Plattformar','Platforms'].entries())fitText(c,t,x,71+17*i,84)
    c.font='500 46px Arial'
    fitText(c,n,x+92,101,145)
  }
  bays('65–68',64)
  signSymbol(c,'tram',308,56,56)
  lines('Kampinkuja','Kampgränden',397,169)
  signSymbol(c,'↑',574,56,56)
  signSymbol(c,'↑',942,56,56)
  lines('Ulos C','Ut  Exit',1011,91)
  lines('Kampinkuja','Kampgränden',1111,144)
  signSymbol(c,'bus',1262,56,56)
  bays('1–57',1327)
}

function poster(c:CanvasRenderingContext2D,key:'blue'|'leaf'|'dusk'|'city'){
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
  c.font='bold 27px Arial';fitText(c,text,96,220,172)
  c.font='bold 10px Arial';fitText(c,'H E L S I N K I    •    F I',96,241,178)
  c.font='bold 9px Arial';fitText(c,'KAUPUNKI      /      STADEN',96,22,179)
}

export function graphics({group,frame:{world},line,station}:PlatformInterior){
  const [west,east]=exitBanks(station)
  const panels=signPanels<Print>((c,key,h)=>{
    const white='#fbfbf4',ink='#213245'
    const rect=(x:number,y:number,w:number,r:number,color:string)=>{
      c.fillStyle=color;c.fillRect(x,y,w,r)
    }
    const text=(s:string,x:number,y:number,px:number,color:string,w=1024)=>{
      c.font='bold '+px+'px Arial, sans-serif';c.fillStyle=color;fitText(c,s,x,y,w)
    }
    const frame=(width:number,height:number)=>{
      const scale=Math.min(1024/width,h/height)
      c.translate((1024-scale*width)/2,(h-scale*height)/2)
      c.scale(scale,scale)
    }
    c.textBaseline='middle'
    if(key==='terminal'){
      rect(0,0,1024,h,'#'+terminalWall.toString(16))
      frame(1024,360)
      terminalLettering(c)
    }else if(key==='health'){
      rect(0,0,1024,h,'#10141d')
      frame(1024,healthHeight)
      healthBoard(c)
    }else if(key==='guide'){
      rect(0,0,1024,h,'#f2ebd6')
      rect(0,0,1024,132,'#067eb9')
      text('Kamppi   Kampen',58,69,83,white,890)
      const step=(h-280)/(line.length-1)
      rect(70,208,19,h-280,'#ed5728')
      for(const [j,s] of line.entries()){
        const y=208+step*j
        if(s.id===station.id)rect(113,y-step*.45,911,step*.9,'#a8def1')
        rect(56,y-9,47,18,s.id===station.id?ink:'#e7572a')
        const size=Math.min(step*.71,49)
        text(s.fi,135,y,size,ink,396);text(s.sv,548,y,size,ink,454)
      }
    }else if(key==='blue'||key==='leaf'||key==='dusk'||key==='city'){
      rect(0,0,1024,h,ink)
      frame(192,256)
      poster(c,key)
    }else if(key==='exit'||key==='exitDown'){
      rect(0,0,1024,h,'#009b84')
      frame(768,384)
      text(key==='exit'?'↑':'↓',32,162,287,white,227)
      rect(312,63,86,254,white)
      c.fillStyle=white;c.beginPath();c.arc(518,106,29,0,Math.PI*2);c.fill()
      c.strokeStyle=white;c.lineWidth=28;c.lineJoin='round'
      c.beginPath();c.moveTo(425,191);c.lineTo(502,143);c.lineTo(602,176);c.lineTo(667,139)
      c.moveTo(567,169);c.lineTo(497,211);c.lineTo(621,276)
      c.moveTo(497,211);c.lineTo(412,252);c.stroke()
    }else if(key==='recycle'){
      rect(0,0,1024,h,'#e1e3d8')
      rect(12,7,1000,167,'#176442')
      c.textAlign='center'
      text('PAPERI  /  PAPPER',512,95,96,white,940)
      text('♻',512,h*.49,702,'#206344',891)
      text('Kiitos!  Tack!',512,h*.86,108,'#206344',956)
    }else if(key==='liftPair'){
      liftPair(c,h,station.fi,station.sv)
    }else if(key==='westExit'){
      const cell=h/2
      rect(0,0,1024,cell,'#d91f20')
      rect(0,cell,1024,cell,white)
      const x=1024-3*cell
      text('Ulos A–C',x-2.61*cell,1.31*cell,.47*cell,ink,2.44*cell)
      text('Ut  Exit',x-2.61*cell,1.77*cell,.4*cell,ink,2.44*cell)
      signSymbol(c,'taxi',x,cell,cell)
      signSymbol(c,'trunk',x+cell,cell,cell)
      signSymbol(c,'tram',x+2*cell,cell,cell)
    }else if(key==='enamel'){
      stationName(c,0,h/2,station.fi,station.sv)
      rect(0,h/2,1024,h/2,white)
      signSymbol(c,'M',0,h/2,h/2)
      signSymbol(c,'bus',h/2,h/2,h/2)
    }else{
      const ac=key==='salomonkatu'||key==='liftsWest',lift=key==='liftsEast'||key==='liftsWest'
      exitBoard(c,0,h,ac?west:east??west,'↑',0,1024,h,lift)
    }
  })
  function print(key:Print,a:Point,b:Point,h:number){
    panels.face(a,b,h,key)
  }
  return {print,finishing:()=>panels.finishing(group,world)}
}
export type PrintPanel=ReturnType<typeof graphics>['print']
