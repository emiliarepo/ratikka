import {paint} from '../stations/finishes.js'

type Canvas=CanvasRenderingContext2D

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

export function departureBoard(c:Canvas,y:number,w:number,h:number,lines:string[],clock=false){
  c.fillStyle='#0a1e54';c.fillRect(0,y,w,h)
  c.fillStyle='#d7edff';c.textAlign='left';c.textBaseline='middle'
  const step=h/lines.length
  c.font='bold '+Math.round(step*.66)+'px Arial'
  lines.forEach((s,i)=>c.fillText(s,w*.025,y+(i+.5)*step,w*.94-(clock?h*1.6:0)))
  if(clock)clockFace(c,w-h*.8,y+h*.5,h*.407,1.6)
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
  })
}
