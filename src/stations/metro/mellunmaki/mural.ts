import type {Group} from 'three'
import type {Work} from '../../../core/works.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {paint} from '../../parts/platforms/finishes.js'

const chalk=['#e8e4d6','#d98a5a','#7fb6c4','#e3c25a','#b86a86','#8fb07a']

/** Drawings in chalk colours on the dark walls beside the trains of Kontula. These are our own: a suburb with its houses, fish, birds and trees. */
function drawings(c:CanvasRenderingContext2D){
  let seed=7
  const luck=()=>(seed=(seed*16807)%2147483647)/2147483647
  c.fillStyle='#12141f';c.fillRect(0,0,2048,256)
  c.lineCap=c.lineJoin='round'
  const line=(points:number[][],close=false)=>{
    c.beginPath()
    for(const [i,[x,y]] of points.entries())if(i)c.lineTo(x,y)
    else c.moveTo(x,y)
    if(close)c.closePath()
    c.stroke()
  }
  const round=(x:number,y:number,a:number,b=a,from=0,to=Math.PI*2)=>{c.beginPath();c.ellipse(x,y,a,b,0,from,to);c.stroke()}
  for(let x=34;x<2030;x+=50+luck()*34){
    const colour=chalk[Math.floor(luck()*chalk.length)],kind=Math.floor(luck()*6),size=26+luck()*34,y=128+(luck()-.5)*84
    c.strokeStyle=c.fillStyle=colour
    c.lineWidth=1.6+luck()*1.6
    if(kind===0){
      const h=size*(1.3+luck()),w=size*.8
      c.globalAlpha=.25+luck()*.5;c.fillRect(x-w/2,232-h,w,h);c.globalAlpha=1
      c.strokeRect(x-w/2,232-h,w,h)
      c.fillStyle='#e3c25a'
      for(let v=240-h;v<220;v+=14)for(let u=x-w/2+6;u<x+w/2-6;u+=12)if(luck()>.4)c.fillRect(u,v,6,7)
    }else if(kind===1){
      round(x,y,size*.7,size*.32);round(x-size*.42,y-3,2)
      line([[x+size*.66,y],[x+size,y-size*.3],[x+size,y+size*.3]],true)
      for(let k=-1;k<3;k++)round(x+k*size*.17,y,size*.1,size*.2,-1.4,1.4)
    }else if(kind===2){
      line([[x,238],[x+4,y]])
      for(let k=0;k<7;k++)round(x+4+Math.cos(k*.9)*size*.34,y+Math.sin(k*.9)*size*.34,size*.2)
      c.beginPath();c.arc(x+4,y,size*.15,0,7);c.fill()
    }else if(kind===3){
      line([[x-size*.7,y-size*.3],[x-size*.2,y-size*.5],[x,y],[x+size*.2,y-size*.5],[x+size*.7,y-size*.3]])
      line([[x-size*.3,y+size*.5],[x,y+size*.2],[x+size*.3,y+size*.5]])
    }else if(kind===4){
      line([[x,240],[x,y]])
      for(let k=0;k<5;k++)line([[x-size*(.2+k*.12),y+k*size*.3],[x,y-size*.35+k*size*.3],[x+size*(.2+k*.12),y+k*size*.3]])
    }else{
      const turns:number[][]=[]
      for(let k=0;k<50;k++)turns.push([x+Math.cos(k*.42)*k*size*.013,y+Math.sin(k*.42)*k*size*.013])
      line(turns)
    }
    if(luck()>.5)for(let k=0;k<6;k++){c.beginPath();c.arc(x+(luck()-.5)*70,18+luck()*210,1+luck()*2.4,0,7);c.fill()}
  }
}

/** Hang the drawings along both walls, `wall` metres from the middle of the platform. */
export function* mural(group:Group,world:(p:Point)=>Point,length:number,wall:number):Work<()=>void>{
  const map=paint(2048,256,drawings),batch=new Batch(world,map)
  for(const side of [-1,1])for(let x=6;x+17.6<length;x+=17.6)
    batch.quad([x,-.35,side*wall],[x+17.6,-.35,side*wall],[x+17.6,1.85,side*wall],[x,1.85,side*wall],0xffffff,[.62,.62,.9,.9])
  const free=yield* batch.finishing(group)
  return ()=>{free();map.dispose()}
}
