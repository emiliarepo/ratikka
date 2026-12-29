import {CanvasTexture,SRGBColorSpace,type Texture} from 'three'
import type {Region} from './kit.js'

const WIDE=512,HIGH=256
/** The first square stays empty, for all that carries no print. */
const cell=(x:number,y:number,w=64,h=64):Region=>[(x+1)/WIDE,1-(y+h-1)/HIGH,(x+w-1)/WIDE,1-(y+1)/HIGH]
export const legend={
  open:cell(64,0),shut:cell(128,0),bell:cell(192,0),turn:cell(256,0),lamp:cell(320,0),wiper:cell(384,0),sand:cell(448,0),
  warn:cell(0,64),heat:cell(64,64),speak:cell(128,64),light:cell(192,64),stop:cell(256,64),
  lock:cell(384,64,128,128),scale:cell(0,128,64,128),slip:cell(64,128,160,96),card:cell(224,128,160,128)
}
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
  c.fillStyle='#e9e5d6'
  c.fillRect(224,128,160,128)
  c.fillStyle='#2a5d57'
  c.fillRect(224,128,160,20)
  text('AJOVUORO',232,144,15,'#eef0ea')
  for(let i=0;i<9;i++){
    c.fillStyle=i%2?'#dedac9':'#e9e5d6'
    c.fillRect(224,150+i*12,160,12)
    const t=332+i*13
    text(`${Math.floor(t/60)}.${String(t%60).padStart(2,'0')}`,232,160+i*12,10,'#2b2e30')
    c.fillStyle='#575b5c'
    c.fillRect(268,154+i*12,38+i*29%47,3.5)
    c.fillRect(356,154+i*12,18,3.5)
  }
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  drawing=map
  return map
}
