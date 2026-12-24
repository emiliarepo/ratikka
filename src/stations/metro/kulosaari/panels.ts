import {complete,type Steps} from '../../../core/works.js'
import {exitBoard,metroRed,signSymbol,stationName} from '../../parts/platforms/wayfinding.js'
import {paint} from '../../parts/platforms/finishes.js'

type Canvas=CanvasRenderingContext2D

function* speckle(c:Canvas,w:number,h:number,count:number):Steps{
  let seed=119
  const noise=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  for(let i=0;i<count;i++){
    if(i%3000===2999)yield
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
    complete(speckle(c,512,512,32000))
  })
}
export function* underpassFinish(c:Canvas):Steps{
  c.fillStyle='#dedbd6';c.fillRect(0,0,512,512)
  for(let i=0;i<32;i++){
    c.fillStyle=i%3?'#131a2104':'#f9fcff1c'
    c.fillRect(i*16,0,8+(i*7)%8,512)
  }
  yield* speckle(c,512,512,56000)
  for(const x of [0,256]){
    const edge=c.createLinearGradient(x,0,x+78,0)
    edge.addColorStop(0,'#2d292634');edge.addColorStop(.08,'#554d4520');edge.addColorStop(1,'#77695b00')
    c.fillStyle=edge;c.fillRect(x,0,78,512)
    c.fillStyle='#41403e26';c.fillRect(x,0,2,512)
    for(const y of [68,224,422]){
      c.fillStyle='#f9f4e671';c.beginPath();c.arc(x+19,y+1,3,0,Math.PI*2);c.fill()
      c.fillStyle='#201f1d74';c.beginPath();c.arc(x+19,y,2.6,0,Math.PI*2);c.fill()
    }
  }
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

export function* canopyAndStone(c:Canvas):Steps{
  let seed=671
  const noise=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  c.fillStyle='#b9b6aa';c.fillRect(0,0,1024,1712)
  for(let i=0;i<16;i++)for(let j=0;j<20;j++){
    const n=(j<2||j>=18?169:137)+Math.floor(noise()*19)
    c.fillStyle='rgb('+(n-4)+','+n+','+(n-1)+')'
    c.fillRect(i*64+1,j*86+1,63,85)
    c.fillStyle='#f0e2d03d';c.fillRect(i*64+1,j*86+1,63,1)
  }
  for(const z of [-1,1]){
    c.fillStyle='#e7ae4c';c.fillRect(0,842+z*655,1024,27)
  }
  yield* speckle(c,1024,1710,185000)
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
    halo.addColorStop(0,'#ffebb1e3');halo.addColorStop(.24,'#ffe7a76f')
    halo.addColorStop(.63,'#ffc98022');halo.addColorStop(1,'#ffdfa000')
    c.fillStyle=halo;c.fillRect(x-99,y-99,198,198)
  }
  c.fillStyle='#29292a';c.fillRect(0,1720,1024,1352)
  for(let i=0;i<128;i++)for(let j=0;j<163;j++){
    if(!j&&i%16===0)yield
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

export const fareDivider=[2.64,.34] as const
export const bakeryPanel=[1.153,.468] as const
export const ticketScreen=[.428,.344] as const

export function hallDetails(c:Canvas){
  c.textBaseline='middle'
  c.fillStyle=metroRed;c.fillRect(0,0,1024,128)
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
  function panel(row:number,[width,height]:readonly [number,number],background:string){
    const w=252*width/height
    c.fillStyle=background;c.fillRect(0,row*256,1024,256)
    c.save()
    c.translate(512,row*256+2)
    c.scale(1024/w,1)
    return w
  }
  panel(1,fareDivider,'#094069')
  c.fillStyle='#fff';c.font='bold 98px Arial';c.fillText('Matkustusalue',0,77)
  c.font='82px Arial';c.fillText('Reseområde',0,179)
  c.restore()
  panel(2,bakeryPanel,'#f9c34e')
  c.fillStyle='#392d2b';c.font='bold 77px Arial';c.fillText('LEIPOMO',0,80)
  c.font='72px Arial';c.fillText('MYYMÄLÄ',0,181)
  c.restore()
  const cell=panel(3,ticketScreen,'#0080b2')/2
  c.fillStyle='#fff';c.font='bold 34px Arial';c.fillText('Liput',0,24)
  c.font='27px Arial';c.fillText('Biljetter · Tickets',0,57)
  for(const [j,label] of ['AB','BC','ABC','ABCD'].entries()){
    const x=(j%2-.5)*cell,y=118+83*Math.floor(j/2)
    c.fillStyle='#edf8ff';c.fillRect(x-cell/2+6,y-36,cell-12,73)
    c.fillStyle='#1f4a66';c.font='bold 43px Arial';c.fillText(label,x,y+3)
  }
  c.restore()
  stationName(c,1024,128,'Kulosaari','Brändö',1024,16)
  c.fillStyle='#fff';c.fillRect(0,1152,1024,128)
  for(const [i,[fi,sv]] of [['Svinhufvudintie','Svinhufvudsvägen'],['Kulosaaren puistotie','Brändö parkväg']].entries()){
    signSymbol(c,i?'→':'←',i?960:0,1152,64,128)
    if(!i)signSymbol(c,'bus',66,1152,64,128)
    c.textAlign=i?'right':'left';c.fillStyle='#202326'
    c.font='650 52px Manrope,Arial';c.fillText(fi,i?942:147,1187,352)
    c.font='450 49px Manrope,Arial';c.fillText(sv,i?942:147,1244,352)
  }
  for(const [i,s] of (['M','lift','access'] as const).entries())signSymbol(c,s,342*i,1280,340,256)
  runningMan(c,2048)
  for(const row of [6,7]){
    stationName(c,row*256,128,'Kulosaari','Brändö',1024,row===6?7:11.4)
    exitBoard(c,row*256+128,128,['A','',''],row===6?'↓':'↑',0,1024,row===6?135:90,true)
  }
  const reflection=c.createLinearGradient(0,2176,0,2688)
  for(const [t,col] of [[0,'#3f5961'],[.052,'#81a6ab'],[.19,'#bad7db'],[.32,'#c7e5df'],
    [.42,'#94beb6'],[.55,'#65857c'],[.58,'#506865'],[.71,'#657c73'],[.73,'#748e87'],
    [.75,'#344442'],[.9,'#516564'],[1,'#243338']] as const)reflection.addColorStop(t,col)
  c.fillStyle=reflection;c.fillRect(0,2176,1024,512)
  for(let i=0;i<8;i++){
    const x=i*157-92
    c.fillStyle='#192e3928';c.fillRect(x,2176,9,512)
    c.fillStyle='#ddf2ef55';c.fillRect(x+9,2176,3,512)
    c.fillStyle='#d3ebe54d';c.fillRect(x,2336,155,3)
    c.fillStyle='#effffb1b';c.fillRect(x,2435,155,72)
    c.fillStyle='#142d3a33'
    c.beginPath();c.moveTo(x,2176);c.lineTo(x+36,2176);c.lineTo(x+165,2308);c.fill()
  }
  for(const x of [154,335,404,492,1070]){
    const flare=c.createLinearGradient(x-40,2176,x+9,2202)
    flare.addColorStop(0,'#f8fffb00');flare.addColorStop(.9,'#f8fffb3d');flare.addColorStop(1,'#f8fffb00')
    c.fillStyle=flare;c.fillRect(0,2176,1024,512)
  }
  c.fillStyle='#343233';c.fillRect(0,2688,1024,384)
  for(let i=0;i<128;i++)for(let j=0;j<48;j++){
    const x=i*8,y=2688+j*8
    c.fillStyle='#242225';c.fillRect(x,y,7,7)
    c.fillStyle='#99918a';c.fillRect(x,y,7,1)
    c.fillStyle='#766e6c';c.fillRect(x,y,1,7)
  }
  const glow=c.createLinearGradient(0,2688,0,3072)
  glow.addColorStop(0,'#fff2e000');glow.addColorStop(.43,'#fff2e02e');glow.addColorStop(1,'#fff2e000')
  c.fillStyle=glow;c.fillRect(0,2688,1024,384)
  c.fillStyle='#065480';c.fillRect(0,3072,1024,256)
  c.save();c.translate(0,3328);c.rotate(-Math.PI/2)
  c.fillStyle='#fff';c.textAlign='center';c.font='bold 54px Arial'
  c.fillText('Liput',128,76)
  c.font='47px Arial';c.fillText('Biljetter',128,139);c.fillText('Tickets',128,196)
  for(const [j,glyph] of (['tickets','bus','M','tram','rail'] as const).entries())signSymbol(c,glyph,70,268+j*133,116)
  c.restore()
}
