import {exitBoard,signSymbol,stationName} from '../stations/wayfinding.js'
import {paint} from '../stations/finishes.js'

type Canvas=CanvasRenderingContext2D

function speckle(c:Canvas,w:number,h:number,count:number){
  let seed=119
  const noise=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  for(let i=0;i<count;i++){
    c.fillStyle=i%3?'#131a2121':'#fcf9e937'
    c.fillRect(noise()*w,noise()*h,noise()*2.5,noise()*2.5)
  }
}

export function paving(){
  return typeof document==='undefined'?undefined:paint(512,512,c=>{
    c.fillStyle='#aa9e94';c.fillRect(0,0,512,512)
    for(let i=0;i<8;i++)for(let j=0;j<4;j++){
      const n=224+(i*5+j*7)%19
      c.fillStyle='rgb('+n+','+n+','+n+')'
      c.fillRect(j*128+(i%2)*64-63,i*64+1,127,63)
      if(!j&&!(i%2))c.fillRect(449,i*64+1,63,63)
    }
    speckle(c,512,512,32000)
  })
}

export function exitStrip(c:Canvas,y:number,side:number){
  c.fillStyle='#fafbfc';c.fillRect(0,y,1024,128)
  const right=side<0
  for(const [i,symbol] of ([right?'→':'←','lift','access'] as const).entries())
    signSymbol(c,symbol,right?926-99*i:99*i,y,98,128)
  c.textAlign=right?'right':'left';c.textBaseline='middle'
  c.fillStyle='#181e2a';c.font='bold 54px Arial'
  c.fillText('Ulos A',right?713:311,y+35)
  c.font='50px Arial';c.fillText('Ut  Exit',right?713:311,y+96)
}

export function runningMan(c:Canvas,y:number){
  c.save();c.translate(0,y);c.scale(4,1)
  c.fillStyle='#08794d';c.fillRect(0,0,256,128)
  c.fillStyle='#f9fff9';c.fillRect(133,13,91,102)
  c.font='bold 116px Arial';c.textAlign='center';c.textBaseline='middle'
  c.fillText('↑',68,58)
  c.fillStyle='#08794d';c.fillRect(141,21,75,94)
  c.fillStyle='#f9fff9';c.beginPath();c.arc(194,36,10,0,Math.PI*2);c.fill()
  c.lineWidth=10;c.strokeStyle='#f9fff9'
  for(const line of [[[148,92],[166,92],[184,52],[204,72],[226,72]],[[151,68],[162,46],[185,53]],[[176,74],[193,89],[193,116]]]){
    c.beginPath();for(const [x,v] of line)c.lineTo(x,v);c.stroke()
  }
  c.restore()
}

export function information(c:Canvas,y:number){
  c.save()
  c.translate(0,y)
  c.fillStyle='#edf5fa';c.fillRect(0,0,1024,384)
  c.textAlign='left';c.textBaseline='middle';c.fillStyle='#085a89';c.font='bold 30px Arial'
  c.fillText('Kulosaari    Brändö',23,30)
  c.fillText('Bussit    Bussar',587,30)
  for(const [j,label] of ['Kalasatama','Kulosaari','Herttoniemi','Siilitie','Itäkeskus'].entries()){
    const x=58+j*110
    c.fillStyle='#dc4224'
    if(j)c.fillRect(x-110,100,110,7)
    c.beginPath();c.arc(x,103,j===1?12:9,0,Math.PI*2);c.fill()
    c.fillStyle='#f7f5eb';c.fillRect(x-4,99,8,8)
    c.fillStyle='#102234';c.font='bold 17px Arial';c.textAlign='center'
    c.fillText(label,x,j%2?78:133)
  }
  c.fillStyle='#067eb7';c.fillRect(0,165,558,219)
  for(const [i,label] of ['Keskusta     Centrum','Itäkeskus     Östra centrum'].entries()){
    const x=16+i*270
    c.fillStyle='white';c.fillRect(x,181,255,186)
    c.fillStyle='#16629a';c.font='bold 17px Arial';c.textAlign='left'
    c.fillText(label,x+10,201,236)
    for(const [k,line] of (i?['M1   Vuosaari','         Nordsjö','M2   Mellunmäki','         Mellungsbacka']:
      ['M1   Kivenlahti','         Stensvik','M2   Tapiola','         Hagalund']).entries()){
      c.fillStyle=k%2?'#284564':'#0684bd';c.font=k%2?'18px Arial':'bold 20px Arial'
      c.fillText(line,x+12,239+k*33)
    }
  }
  for(const [j,[number,fi,sv,stop]] of [
    ['59','Malminkartano','Malmgård','22'],['59','Herttoniemi','Hertonäs','21'],
    ['81','Länsi-Herttoniemi','Västra Hertonäs','12'],['81','Kulosaarentie','Brändövägen','11'],
    ['500','Munkkivuori','Munkshöjden','22'],['500','Itäkeskus','Östra centrum','21'],
    ['510','Kivenlahti','Stensvik','22'],['510','Herttoniemi','Hertonäs','21']
  ].entries()){
    const v=75+j*39
    c.fillStyle=j%2?'#dae7ef':'#fff';c.fillRect(575,v-17,428,36)
    c.fillStyle=j<4?'#067ab8':'#e75216';c.font='bold 23px Arial';c.fillText(number,590,v)
    c.fillStyle='#1b3d58';c.font='bold 18px Arial';c.fillText(fi,663,v-7)
    c.font='15px Arial';c.fillText(sv,663,v+9)
    c.font='21px Arial';c.fillText(stop,895,v)
    c.fillStyle='#067ab8';c.fillRect(948,v-14,28,28);c.fillStyle='#fff';c.fillText('A',955,v)
  }
  c.restore()
}

export function canopyAndStone(c:Canvas){
  let seed=671
  const noise=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  c.fillStyle='#838075';c.fillRect(0,0,1024,1712)
  for(let i=0;i<16;i++)for(let j=0;j<20;j++){
    const n=(j<2||j>=18?189:155)+Math.floor(noise()*15)
    c.fillStyle='rgb('+n+','+(n-2)+','+(n-7)+')'
    c.fillRect(i*64+1,j*86+1,63,85)
    c.fillStyle='#f0e2d03d';c.fillRect(i*64+1,j*86+1,63,1)
  }
  for(const z of [-1,1]){
    c.fillStyle='#e7ae4c';c.fillRect(0,842+z*655,1024,27)
  }
  speckle(c,1024,1710,185000)
  const shade=c.createLinearGradient(0,0,0,1710)
  shade.addColorStop(0,'#fffada22');shade.addColorStop(.33,'#fefbe31a')
  shade.addColorStop(.42,'#26303980');shade.addColorStop(.56,'#1f263075')
  shade.addColorStop(.86,'#222e3933');shade.addColorStop(1,'#fffaed00')
  c.fillStyle=shade;c.fillRect(0,0,1024,1710)
  for(let i=-1;i<6;i++){
    const x=i*256
    const shadow=c.createLinearGradient(x-51,0,x+51,-23)
    for(const [j,t] of ['00','27',i%4?'34':'74',i%4?'48':'94','19','00'].entries())
      shadow.addColorStop(j/5,'#132436'+t)
    c.fillStyle=shadow;c.fillRect(0,0,1024,684)
  }
  for(const y of [170,491,656]){
    const strip=c.createLinearGradient(0,y-33,0,y+33)
    strip.addColorStop(0,'#25394800');strip.addColorStop(.5,'#172a407b');strip.addColorStop(1,'#25394800')
    c.fillStyle=strip;c.fillRect(0,y-33,1024,66)
  }
  for(const x of [0,512,1024])for(const y of [214,1496]){
    const halo=c.createRadialGradient(x,y,0,x,y,99)
    halo.addColorStop(0,'#ffecac92');halo.addColorStop(.52,'#ffe5aa23');halo.addColorStop(1,'#ffdfa000')
    c.fillStyle=halo;c.fillRect(x-99,y-99,198,198)
  }
  c.fillStyle='#29292a';c.fillRect(0,1720,1024,1352)
  for(let i=0;i<128;i++)for(let j=0;j<163;j++){
    const x=i*8,y=1721+j*8
    const n=Math.floor(62+noise()*10-15*Math.cos(i*.098)-13*Math.cos(j*.17))
    c.fillStyle='rgb('+n+','+n+','+(n+1)+')'
    c.fillRect(x,y,7,7)
    c.fillStyle='#e7e2d242';c.fillRect(x,y,7,1);c.fillRect(x,y,1,7)
  }
}

export function glazedTiles(c:Canvas,y:number){
  c.fillStyle='#617374';c.fillRect(0,y,1024,512)
  for(let j=0;j<22;j++)for(let i=0;i<17;i++){
    const n=39+(i*3+j*5)%9
    c.fillStyle='rgb('+n+','+(n+20)+','+(n+18)+')'
    c.fillRect(i*61,y+j*24,60,23)
    c.fillStyle='#a8e8d322';c.fillRect(i*61,y+j*24,60,1)
  }
  const lamp=c.createRadialGradient(660,y+80,0,660,y+80,130)
  lamp.addColorStop(0,'#fdd48769');lamp.addColorStop(1,'#e78a3e00')
  c.fillStyle=lamp;c.fillRect(0,y,1024,512)
}

export function hallDetails(c:Canvas){
  c.textBaseline='middle'
  c.fillStyle='#d91f20';c.fillRect(0,0,1024,128)
  signSymbol(c,'M',0,0,73,128)
  c.fillStyle='#fff';c.fillRect(73,0,3,128)
  c.fillStyle='#fff';c.font='650 92px Manrope,Arial';c.textAlign='left'
  c.fillText('Kulosaari',87,65,257)
  c.font='450 92px Manrope,Arial';c.fillText('Brändö',373,65,198)
  c.fillRect(0,128,1024,128)
  signSymbol(c,'lift',0,128,73,128)
  signSymbol(c,'access',76,128,73,128)
  c.fillStyle='#0079b8';c.fillRect(874,128,73,128);c.fillRect(950,128,74,128)
  c.fillStyle='#fff';c.textAlign='center';c.font='bold 112px Arial'
  c.fillText('A',987,201,57)
  signSymbol(c,'camera',874,128,73,128)
  c.fillStyle='#094069';c.fillRect(0,256,1024,256)
  c.fillStyle='#fff';c.font='bold 82px Arial';c.fillText('Matkustusalue',512,338)
  c.font='65px Arial';c.fillText('Reseområde',512,439)
  c.fillStyle='#f9c34e';c.fillRect(0,512,1024,256)
  c.fillStyle='#392d2b';c.font='bold 70px Arial';c.fillText('LEIPOMO',512,591)
  c.font='67px Arial';c.fillText('MYYMÄLÄ',512,689)
  c.fillStyle='#0080b2';c.fillRect(0,768,1024,256)
  c.fillStyle='#fff';c.font='bold 49px Arial'
  c.fillText('Liput     Biljetter     Tickets',512,813)
  for(const [j,l] of ['AB','BC','ABC','ABCD'].entries()){
    c.fillStyle='#edf8ff';c.fillRect(24+249*j,870,227,126)
    c.fillStyle='#1f4a66';c.font='bold 65px Arial';c.fillText(l,136+249*j,939)
  }
  stationName(c,1024,128,'Kulosaari','Brändö',1024,16)
  c.fillStyle='#fff';c.fillRect(0,1152,1024,128)
  for(const [i,[fi,sv]] of [['Svinhufvudintie','Svinhufvudsvägen'],['Kulosaaren puistotie','Brändö parkväg']].entries()){
    signSymbol(c,i?'→':'←',i?960:0,1152,64,128)
    if(!i)signSymbol(c,'bus',66,1152,64,128)
    c.textAlign=i?'right':'left';c.fillStyle='#202326'
    c.font='650 52px Manrope,Arial';c.fillText(fi,i?942:147,1206,352)
    c.font='450 52px Manrope,Arial';c.fillText(sv,i?942:147,1260,352)
  }
  for(const [i,s] of (['M','lift','access'] as const).entries())signSymbol(c,s,342*i,1280,340,256)
  runningMan(c,2048)
  for(const row of [6,7]){
    stationName(c,row*256,128,'Kulosaari','Brändö',1024,row===6?7:11.4)
    exitBoard(c,row*256+128,128,['A','',''],row===6?'↓':'↑',0,1024,row===6?135:90,true)
  }
}
