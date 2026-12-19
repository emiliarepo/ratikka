import {signSymbol} from '../stations/wayfinding.js'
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

export function clockFace(c:Canvas,x:number,y:number,r:number,aspect=1){
  c.save()
  c.translate(x,y)
  c.scale(aspect,1)
  c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fillStyle='#f9fbf9';c.fill()
  c.fillStyle='#1b2130'
  for(let i=0;i<60;i++){
    c.rotate(Math.PI/30)
    c.fillRect(-r*.018,-r*.96,r*.036,i%5?r*.074:r*.18)
  }
  c.rotate(-Math.PI*.34)
  c.fillRect(-r*.042,-r*.59,r*.084,r*.72)
  c.rotate(Math.PI*.69)
  c.fillRect(-r*.032,-r*.77,r*.064,r*.89)
  c.restore()
}

export function departureBoard(c:Canvas,y:number,w:number,h:number,lines:string[],clock?:1|-1){
  const pane=c.createLinearGradient(0,y,0,y+h)
  pane.addColorStop(0,'#1c3465');pane.addColorStop(.24,'#0c2255');pane.addColorStop(1,'#081638')
  c.fillStyle=pane;c.fillRect(0,y,w,h)
  const left=clock===-1?h*1.6:0
  if(clock){
    c.fillStyle='#0e101a';c.fillRect(left?0:w-h*1.6,y,h*1.6,h)
  }
  c.fillStyle='#d7edff';c.textAlign='left';c.textBaseline='middle'
  const step=h/lines.length
  c.font='bold '+Math.round(step*.66)+'px Arial'
  lines.forEach((s,i)=>c.fillText(s,left+w*.025,y+(i+.5)*step,w*.94-(clock?h*1.6:0)))
  if(clock)clockFace(c,left?h*.8:w-h*.8,y+h*.5,h*.407,1.6)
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
  for(const [j,[number,name,stop]] of [
    ['59','Malminkartano','22'],['59','Herttoniemi','21'],['81','Länsi-Herttoniemi','12'],['81','Kulosaari','11'],
    ['500','Munkkivuori','22'],['500','Itäkeskus','21'],['510','Kivenlahti','22'],['510','Herttoniemi','21']
  ].entries()){
    const v=75+j*39
    c.fillStyle=j%2?'#dae7ef':'#fff';c.fillRect(575,v-17,428,36)
    c.fillStyle=j<4?'#067ab8':'#e75216';c.font='bold 23px Arial';c.fillText(number,590,v)
    c.fillStyle='#1b3d58';c.font='21px Arial';c.fillText(name,663,v)
    c.fillText(stop,895,v)
    c.fillStyle='#067ab8';c.fillRect(948,v-14,28,28);c.fillStyle='#fff';c.fillText('A',955,v)
  }
  c.restore()
}

export function canopyAndStone(c:Canvas){
  let seed=671
  const noise=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  c.fillStyle='#8c8a83';c.fillRect(0,0,1024,868)
  for(let i=0;i<16;i++)for(let j=0;j<10;j++){
    const n=(j<7?158:207)+Math.floor(noise()*13)
    c.fillStyle='rgb('+n+','+(n-1)+','+(n-5)+')'
    c.fillRect(i*64+1,j*86+1,63,85)
  }
  c.fillStyle='#e6ac50';c.fillRect(0,646,1024,27)
  speckle(c,1024,860,104000)
  const shade=c.createLinearGradient(0,0,0,860)
  shade.addColorStop(0,'#141e2c80');shade.addColorStop(.44,'#1e2b393f')
  shade.addColorStop(.61,'#1e2b392f');shade.addColorStop(.64,'#ffffea1a')
  shade.addColorStop(.79,'#fffada22');shade.addColorStop(1,'#fffef10c')
  c.fillStyle=shade;c.fillRect(0,0,1024,860)
  for(let i=-1;i<4;i++){
    const x=i*256
    const shadow=c.createLinearGradient(x,530,x+104,498)
    for(const [j,t] of ['00','27',i%2?'33':'66','23','00'].entries())
      shadow.addColorStop(j/4,'#102038'+t)
    c.fillStyle=shadow;c.fillRect(0,533,1024,327)
  }
  for(const x of [0,512,1024]){
    const halo=c.createRadialGradient(x,665,0,x,665,85)
    halo.addColorStop(0,'#ffecac8c');halo.addColorStop(.52,'#ffe5aa23');halo.addColorStop(1,'#ffdfa000')
    c.fillStyle=halo;c.fillRect(x-85,580,170,170)
  }
  c.fillStyle='#414141';c.fillRect(0,862,1024,1186)
  for(let i=0;i<128;i++)for(let j=0;j<144;j++){
    const x=i*8,y=872+j*8
    const n=Math.floor(72+noise()*10-15*Math.cos(i*.098)-13*Math.cos(j*.17))
    c.fillStyle='rgb('+n+','+n+','+(n+1)+')'
    c.fillRect(x,y,7,7)
    c.fillStyle='#e7e2d242';c.fillRect(x,y,7,1);c.fillRect(x,y,1,7)
  }
}

export function hallDetails(c:Canvas){
  c.textBaseline='middle'
  c.fillStyle='#d91f20';c.fillRect(0,0,1024,128)
  signSymbol(c,'M',0,0,73,128)
  c.fillStyle='#fff';c.fillRect(73,0,3,128)
  c.fillStyle='#fff';c.font='bold 87px Arial';c.textAlign='left'
  c.fillText('Kulosaari',92,70,321)
  c.font='85px Arial';c.fillText('Brändö',439,70,252)
  c.fillRect(0,128,1024,128)
  signSymbol(c,'lift',0,128,73,128)
  signSymbol(c,'access',76,128,73,128)
  c.fillStyle='#0079b8';c.fillRect(874,128,73,128);c.fillRect(950,128,74,128)
  c.fillStyle='#fff';c.textAlign='center';c.font='bold 112px Arial'
  c.fillText('A',987,201,57)
  c.save();c.translate(909,187);c.scale(1,1.71);c.rotate(-.53)
  c.fillRect(-24,-11,48,21);c.fillRect(-20,11,12,5);c.fillRect(2,7,5,21)
  c.restore()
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
}
