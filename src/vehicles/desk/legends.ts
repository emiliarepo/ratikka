import {CanvasTexture,SRGBColorSpace,type Texture} from 'three'
import {initialLevel} from '../../render/levels.js'
import type {Region} from './kit.js'

/** Below the first 512 points are the second pages, which a phone does without. */
const WIDE=512,HIGH=initialLevel.compact?512:640
/** The first square stays empty, for all that carries no print. */
const cell=(x:number,y:number,w=64,h=64):Region=>[(x+1)/WIDE,1-(y+h-1)/HIGH,(x+w-1)/WIDE,1-(y+1)/HIGH]
export const legend={
  open:cell(64,0),shut:cell(128,0),bell:cell(192,0),turn:cell(256,0),lamp:cell(320,0),wiper:cell(384,0),sand:cell(448,0),
  warn:cell(0,64),heat:cell(64,64),speak:cell(128,64),light:cell(192,64),stop:cell(256,64),
  lock:cell(384,64,128,128),scale:cell(0,128,64,128),slip:cell(64,128,160,96),card:cell(224,192,288,64),
  gauge:cell(0,384,128,128),holes:cell(128,384,128,128),sheet:cell(256,384,96,128),nextCard:cell(0,512,288,64),nextSheet:cell(288,512,96,128),keypad:cell(352,384,64,128)
}
/** What is engraved beside the switches of the trains. */
const words=['VETO','JARRU','OVET','VALOT','KUULUTUS','AJOVALOT','SEIS','RADIO','HÄTÄSEIS','KULKU','VIRTA','PYYHIN','PESIN','LÄMMITYS','KELLO','SUUNTA',
  'AUKI','KIINNI','OHJAAMO','ÄÄNIMERKKI','KISKOJARRU','VIRVE','AVAIN','208','150','309-D','TURVA','HIEKKA','VARA','TESTI','SOS','JKV'] as const
export type Word=typeof words[number]
const plate=(word:Word):readonly [x:number,y:number]=>{
  const i=words.indexOf(word)
  return [i%6*85,256+Math.floor(i/6)*20]
}
export const label=(word:Word)=>{
  const [x,y]=plate(word)
  return cell(x+1,y+1,83,18)
}
/** What stands on coloured keys, in dark print. */
const marks=['P','V','!','O','A','L','MG','↔','S','T','K','M','1','2','3','SOS','R','I','II','△','OVET','SEIS','AJO','X'] as const
export type Mark=typeof marks[number]
const small=(mark:Mark):readonly [x:number,y:number]=>[416+marks.indexOf(mark)%4*24,384+Math.floor(marks.indexOf(mark)/4)*20]
export const markOf=(mark:Mark)=>cell(...small(mark),24,20)
let drawing:Texture|undefined
/** Everything that is printed on the desks, drawn once for all vehicles. */
export function legends(){
  if(drawing)return drawing
  const canvas=document.createElement('canvas')
  canvas.width=WIDE
  canvas.height=HIGH
  const c=canvas.getContext('2d')
  if(!c)throw Error('Cannot draw the legends of a desk')
  const white='#e4e6e0',dark='#1b1f20'
  c.lineCap=c.lineJoin='round'
  function sign(x:number,y:number,draw:()=>void,colour=white){
    if(!c)return
    c.save()
    c.translate(x+32,y+32)
    c.strokeStyle=c.fillStyle=colour
    c.lineWidth=4.5
    draw()
    c.restore()
  }
  function line(...at:number[]){
    if(!c)return
    c.beginPath()
    for(let i=0;i<at.length;i+=2)c.lineTo(at[i],at[i+1])
    c.stroke()
  }
  function arc(x:number,y:number,r:number,from=0,to=2*Math.PI,fill=false){
    if(!c)return
    c.beginPath()
    c.arc(x,y,r,from,to)
    if(fill)c.fill()
    else c.stroke()
  }
  function doors(way:number){
    line(0,-20,0,20)
    for(const s of [-1,1]){
      line(s*9,0,s*24,0)
      line(s*(way>0?17:16),-7,s*(way>0?24:9),0,s*(way>0?17:16),7)
    }
  }
  sign(64,0,()=>doors(1),dark)
  sign(128,0,()=>doors(-1),dark)
  sign(192,0,()=>{
    arc(0,-2,14,Math.PI,2*Math.PI)
    line(-14,-2,-14,8,-19,13,19,13,14,8,14,-2)
    arc(0,18,3,0,2*Math.PI,true)
  })
  sign(256,0,()=>{
    line(-10,20,-10,-14)
    line(-18,-6,-10,-16,-2,-6)
    line(10,-20,10,14)
    line(2,6,10,16,18,6)
  })
  sign(320,0,()=>{
    arc(2,0,14,-Math.PI/2,Math.PI/2)
    line(2,-14,2,14)
    for(const y of [-11,0,11])line(-22,y+3,-6,y)
  })
  sign(384,0,()=>{
    arc(0,16,26,-Math.PI*.85,-Math.PI*.15)
    line(0,18,12,-8)
    line(-6,20,6,20)
  })
  sign(448,0,()=>{
    arc(0,-4,13)
    arc(0,-4,2,0,2*Math.PI,true)
    for(const x of [-14,-5,4,13])arc(x,18,1.6,0,2*Math.PI,true)
  })
  sign(0,64,()=>{
    line(0,-20,22,17,-22,17,0,-20)
    line(0,-8,0,5)
    arc(0,11,1,0,2*Math.PI,true)
  })
  sign(64,64,()=>{
    for(const x of [-13,0,13]){
      line(x-3,-18,x+3,-9,x-3,0,x+3,9)
    }
    line(-20,19,20,19)
  })
  sign(128,64,()=>{
    line(-18,-6,-9,-6,2,-16,2,16,-9,6,-18,6,-18,-6)
    for(const r of [11,20])arc(2,0,r,-.8,.8)
  })
  sign(192,64,()=>{
    arc(0,0,9)
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      line(15*Math.cos(a),15*Math.sin(a),22*Math.cos(a),22*Math.sin(a))
    }
  })
  sign(256,64,()=>{
    arc(0,0,20)
    line(-10,0,10,0)
  })
  const text=(value:string,x:number,y:number,px:number,colour:string,align:CanvasTextAlign='left',face='Arial, sans-serif')=>{
    c.font=px+'px '+face
    c.fillStyle=colour
    c.textAlign=align
    c.fillText(value,x,y)
  }
  // The lock, and the scratches of a key that was in a hurry.
  text('0',404,134,22,dark,'center')
  text('I',448,88,22,dark,'center')
  text('II',492,134,22,dark,'center')
  c.lineWidth=1
  for(let i=0;i<46;i++){
    const a=i*2.4,r=26+(i*37%23),turn=a+1.2+Math.sin(i*5)*.5
    const x=448+r*Math.cos(a),y=128+r*Math.sin(a),l=5+i*13%16
    c.strokeStyle=i%3?'rgba(230,232,228,.55)':'rgba(40,42,44,.5)'
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(x+l*Math.cos(turn),y+l*Math.sin(turn))
    c.stroke()
  }
  // Steps of the lever, from full power down to the last brake.
  for(let i=0;i<11;i++){
    c.fillStyle=i===5?'#d9a93a':white
    c.fillRect(i===5?14:26,136+i*11,i===5?40:20,i===5?4:2.5)
  }
  text('EI SAA',144,164,33,'#23304f','center','"Bradley Hand", "Segoe Print", cursive')
  text('PAINAA.',146,202,33,'#23304f','center','"Bradley Hand", "Segoe Print", cursive')
  // The running sheet in millimetres: a head, and two columns of times and stops. Its paper is as grey as paper in the shade, or the sun would wash the print out.
  const card=(left:number,up:number,page:number)=>{
    c.save()
    c.translate(left,up)
    c.scale(1.8,64/70)
    c.fillStyle='#b4b1a5'
    c.fillRect(0,0,160,70)
    c.fillStyle='#1f5c60'
    c.fillRect(0,0,160,13)
    text('AJOVUORO',5,10.2,10,'#eef0ea')
    text('12',155,10.2,10,'#eef0ea','right')
    for(let i=0;i<10;i++){
      const x=i<5?5:85,y=16+i%5*10.6,t=332+page*130+i*13
      text(`${Math.floor(t/60)}.${String(t%60).padStart(2,'0')}`,x,y+8,9,'#17191b')
      c.fillStyle='#26292b'
      c.fillRect(x+23,y+1.8,24+(i*29+page*7)%16,5.8)
      c.fillRect(x+63,y+1.8,8,5.8)
    }
    c.restore()
  }
  card(224,192,0)
  c.font='14px Arial, sans-serif'
  c.fillStyle='#c9ccc6'
  c.textAlign='center'
  for(const word of words){
    const [x,y]=plate(word)
    c.fillText(word,x+42.5,y+15,79)
  }
  c.font='bold 15px Arial, sans-serif'
  c.fillStyle='#14171a'
  for(const mark of marks){
    const [x,y]=small(mark)
    c.fillText(mark,x+12,y+15,21)
  }
  // A gauge of its own, up to 10 bar.
  c.fillStyle='#d9d8d0'
  c.fillRect(2,386,124,124)
  sign(32,416,()=>{
    for(let i=0;i<=50;i++){
      const a=Math.PI*(.75+1.5*i/50),far=i%10?i%5?52:49:45
      c.lineWidth=i%5?1.2:2.4
      line(far*Math.cos(a),far*Math.sin(a),57*Math.cos(a),57*Math.sin(a))
      if(i%10===0)text(String(i/5),35*Math.cos(a),35*Math.sin(a)+4.5,13,dark,'center')
    }
    text('bar',0,34,11,dark,'center')
    c.lineWidth=3
    line(-12*Math.cos(3.9),-12*Math.sin(3.9),46*Math.cos(3.9),46*Math.sin(3.9))
    arc(0,0,5,0,2*Math.PI,true)
  },dark)
  // The holes over a loudspeaker.
  c.fillStyle='#050606'
  for(let i=-6;i<=6;i++)for(let j=-6;j<=6;j++){
    const x=(i+(j&1)/2)*9.4,y=j*8.2
    if(Math.hypot(x,y)>55)continue
    c.beginPath()
    c.arc(192+x,448+y,2.6,0,2*Math.PI)
    c.fill()
  }
  // A sheet of the timetable on the same grey paper, and the keys of a telephone.
  const table=(x:number,y:number,page:number)=>{
    c.fillStyle='#b4b1a5'
    c.fillRect(x,y,96,128)
    c.fillStyle='#1f3c52'
    c.fillRect(x+6,y+6,50,7)
    for(let i=0;i<12;i++){
      const down=y+18+i*8.8
      c.fillStyle=(i+page)%4===3?'#7a2a20':'#26292b'
      c.fillRect(x+6,down,22+(i+page*5)*17%24,4.4)
      c.fillRect(x+58,down,13,4.4)
      c.fillRect(x+77,down,13,4.4)
    }
  }
  table(256,384,0)
  c.fillStyle='#8fa7a0'
  c.fillRect(358,390,52,40)
  for(let i=0;i<15;i++){
    c.fillStyle=i===12?'#a33a2c':i===14?'#3f8a55':'#9ba19f'
    c.fillRect(359+i%3*18,437+Math.floor(i/3)*14,13,9)
  }
  if(HIGH>512){
    card(0,512,1)
    table(288,512,1)
  }
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  drawing=map
  return map
}
