// The drawn sheet of the long-distance trains: what shows behind the windows, and the small print on the sides.
import type {Rect} from '../commuter/batch.js'
import {button,brush} from '../commuter/finish.js'

/** Panes 0 to 7 are compartments with their seats, and people in most of them. */
export const panes:readonly Rect[]=Array.from({length:8},(_,i)=>[8+i%4*252,8+(i>>2)*130,240,120] as const)
/** Behind the curtains of a sleeping car. */
export const curtains:readonly Rect[]=[[8,268,112,120],[128,268,112,120]]
export const dining:Rect=[8,396,350,50]
export const cutlery:Rect=[256,268,96,120]
const classes=['Sr1','Sr2','Sr3','Sm3','Sm6','Ed','Edo','ERd','Edm','Rx'] as const
const first:Readonly<Record<string,number>>={Sr1:3104,Sr2:3221,Sr3:3318,Sm3:7108,Sm6:7051,Ed:28412,Edo:28606,ERd:28804,Edm:28517,Rx:27201}
/** The class and number on the side of a vehicle. There are three of each. */
export function numberOf(type:string,which:number):Rect{
  const known=classes.findIndex(name=>name===type),row=known<0?5:known
  return [368+which*105,row<5?268+row*24:396+(row-5)*22,100,20]
}

const skins=['#e2b596','#c98f6b','#8a5a3c','#f0c9ae'],hairs=['#3a2a1f','#8d6a3c','#1d1a1a','#b9b2a6','#6b3a22'],coats=['#7a3b3b','#33506e','#4f6146','#b08a4a','#5d4a6b','#30363d','#a9a39a']

export function print(c:CanvasRenderingContext2D){
  const {rect,type}=brush(c)
  rect(0,0,1024,512,'white')
  for(const [i,[x,y,w,h]] of panes.entries()){
    c.save();c.beginPath();c.rect(x,y,w,h);c.clip()
    // The wall and the ceiling, with the light strip and the luggage rack.
    const wall=c.createLinearGradient(0,y,0,y+h)
    wall.addColorStop(0,'#c9bfa4');wall.addColorStop(.3,'#e6d6b0');wall.addColorStop(1,'#7a705f')
    rect(x,y,w,h,wall)
    rect(x,y+5,w,5,'#fff6da')
    rect(x,y+22,w,3,'#8d8878')
    for(let k=0;k<3;k++)if((i*5+k*3)%4)rect(x+12+k*78,y+11+(k%2)*2,34+(i*7+k*11)%22,12-(k%2)*2,coats[(i+k*3)%7])
    // Windows on the other side of the car.
    rect(x+16,y+33,92,46,'#2a3742');rect(x+132,y+33,92,46,'#2a3742')
    rect(x+16,y+33,92,3,'#5d6f7c');rect(x+132,y+33,92,3,'#5d6f7c')
    const seat=(at:number)=>{
      c.fillStyle='#2f4a42';c.beginPath();c.roundRect(at-23,y+58,46,80,11);c.fill()
      c.fillStyle='#dcd9cd';c.beginPath();c.roundRect(at-16,y+60,32,12,5);c.fill()
    }
    const person=(at:number,n:number,down:number)=>{
      const top=y+48+down,skin=skins[n%4],hair=hairs[n*3%5]
      c.fillStyle=coats[n*5%7];c.beginPath();c.roundRect(at-22,top+30,44,60,16);c.fill()
      c.fillStyle=skin;c.fillRect(at-5,top+20,10,13)
      c.beginPath();c.ellipse(at,top+13,11,14,0,0,7);c.fill()
      c.fillStyle=hair;c.beginPath();c.ellipse(at+(n%2?2:-2),top+6,12,9,0,0,7);c.fill()
      if(n%3===0){c.beginPath();c.roundRect(at-13,top+4,6,26,3);c.roundRect(at+7,top+4,6,26,3);c.fill()}
      // Somebody reads a phone.
      if(n%4===1){c.fillStyle=skin;c.fillRect(at+13,top+42,8,7);c.fillStyle='#bfe0f2';c.fillRect(at+12,top+33,8,12)}
    }
    const row=[38,96,150,206]
    for(const [k,at] of row.entries()){
      const n=i*4+k
      seat(x+at+(k%2?17:-17))
      // One pane has nobody in it.
      if(i&&(n*7+i)%(i%3?3:5)<1+(i%2))person(x+at+(k%2?6:-6),n,(n%3)*4)
    }
    if(i===3)rect(x+w-52,y,52,h,'#a4574a')
    rect(x+w/2-2,y,4,h,'#4b4a44')
    c.restore()
  }
  for(const [i,[x,y,w,h]] of curtains.entries()){
    rect(x,y,w,h,i?'#3b3a3d':'#d8c79c')
    rect(x,y,w,6,i?'#555':'#fff0c8')
    for(let k=0;k<8;k++)rect(x+k*14,y+6,7,h,i?'#4a4448':k<2||k>5?'#9c6f58':'#c9b78c')
  }
  rect(4,392,358,58,'#62b346')
  type('Ravintola  ·  Restaurang',dining[0]+175,dining[1]+26,30,335)
  // A fork and a knife.
  const [x,y]=cutlery,ink='#62b346'
  rect(x+22,y+44,9,70,ink);rect(x+12,y+38,29,9,ink)
  for(const k of [12,23,34])rect(x+k,y+6,7,36,ink)
  rect(x+64,y+58,9,56,ink)
  c.fillStyle=ink;c.beginPath();c.moveTo(x+62,y+62);c.lineTo(x+62,y+6);c.quadraticCurveTo(x+84,y+16,x+82,y+62);c.fill()
  for(const name of classes)for(let n=0;n<3;n++){
    const [u,v,w,h]=numberOf(name,n)
    type(name+' '+(first[name]+n*7),u+w/2,v+h/2+1,19,w-4,'#3c4347')
  }
}
export const paper={button,paint:(c:CanvasRenderingContext2D)=>{print(c)}}
