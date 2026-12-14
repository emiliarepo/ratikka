import {audience,sculptures} from './lux.js'
import {jouluikkuna} from '../landmarks/stocka/index.js'
import {site,Wall} from '../landmarks/stocka/site.js'
import {Batch} from '../view/mesh.js'
import {transform,type Part} from '../life/kit.js'
import type {Ground} from '../core/spatial.js'
import type {Anchor} from './figures.js'

const {center,normal,width,height}=jouluikkuna
const gold=0xffc45a,snow=0xfff7df,ink=0x102343
// Keep the full relief behind the bronze centre bar and ahead of the stock display.
const pane=transform(null,center[0]-.065*normal[0],center[1],center[2]-.065*normal[2],
  0,Math.atan2(normal[0],normal[2]),0,1,1,.55)
const walls=[0,1,3].map(i=>{
  const w=new Wall(new Batch(),new Batch(),site[i],site[i+1])
  const p=w.point(w.length/2,18,.21)
  return {p,length:w.length-3,base:transform(null,...p,0,Math.atan2(w.pose.tx,w.pose.tz))}
})

export function winterLights(part:Part){
  const lux=sculptures(part)
  const town=part(1,({box,ball})=>{
    box(ink,0,0,-.139,width,height,.012)
    for(const s of [-1,1]){
      box(gold,s*2.08,0,-.118,.046,height,.012)
      box(gold,0,s*1.67,-.118,width,.046,.012)
    }
    ball(0xffedb5,1.22,1.03,-.12,.39,.39,.008)
    for(let i=0;i<11;i++){
      const x=(i-5)*.367,y=-.44+.16*Math.cos(i*2.7)
      box([0xb94f41,0xe29d56,0x457786][i%3],x,y-.44,-.108,.35,.88,.012)
      box(snow,x,y,-.101,.36,.065,.01)
      for(const s of [-1,1])for(let j=1;j<=3;j++)
        box((i+j+s)%4?gold:ink,x+s*.079,y-.18*j,-.095,.079,.114,.008)
    }
    // A cut-paper cathedral, with the little corner domes in front.
    for(const i of [-1,0,1]){
      const x=-.64+i*.48,r=i?.16:.34,y=i?.19:.68
      box(snow,x,y-.56,-.082,r*2,1.12,.014)
      ball(0x47ac9c,x,y,-.079,r,r,.016)
      box(gold,x,y+r,-.072,.036,.32,.01)
      box(gold,x,y+r+.077,-.071,.16,.03,.01)
      for(const s of [-1,1])box(0x497e97,x+s*r*.47,y-r-.16,-.069,.055,.22,.006)
    }
    for(let i=0;i<5;i++){
      const x=.46+i*.34,h=.36+.33*Math.sin(i*2)**2
      ball(0x116456,x,h/2-.78,-.079,.176,h/2+.15,.012)
      ball(gold,x,h-.63,-.058,.047,.047,.018)
    }
    box(snow,0,-1.23,-.048,4.11,.79,.016)
    box(0x52859e,0,-1.4,-.031,4.1,.37,.012)
    for(const y of [-1.29,-1.43,-1.56])box(0xbde9eb,-.35,y,-.019,2.4,.032,.006)
  },'lamp')
  const car=part(1,({box,ball})=>{
    box(0x006755,0,0,.014,1.03,.39,.036)
    box(gold,0,.179,.039,1.04,.061,.014)
    for(let i=-3;i<=3;i++)box(snow,i*.139,.044,.04,.108,.14,.012)
    for(const s of [-1,1]){
      ball(ink,s*.31,-.2,.026,.072,.072,.02)
      box(ink,s*.084,.287,.025,.025,.25,.02,0,0,s*.77)
      box(gold,s*.464,-.097,.04,.059,.055,.012)
    }
    box(ink,0,.38,.03,.41,.026,.012)
  },'lamp')
  const flake=part(28,({box})=>{
    for(let i=0;i<3;i++)box(snow,0,0,0,.014,.078,.008,0,0,i*Math.PI/3)
  },'lamp')
  const feather=part(216,({ball})=>ball(0xffffff,0,0,0,.5,.5,.5),'lamp')
  return (eye:Pick<Anchor,'x'|'y'|'z'>,ground:Pick<Ground,'surface'>,hour:number,t:number,watch:(a:Anchor)=>void)=>{
    const near=(x:number,z:number)=>Math.hypot(eye.x-x,eye.z-z)<96&&Math.abs(eye.y-center[1])<22
    let visible=false
    if(near(center[0],center[2])){
      visible=true
      town(pane)
      car(pane,0xffffff,1.48*Math.sin(t*.62),-.96,0)
      for(let i=0;i<28;i++){
        const f=(t*(.09+.01*(i%4))+i*.618)%1,size=Math.sin(f*Math.PI)
        flake(pane,snow,1.91*Math.sin(i*7)+.09*Math.sin(t+i),1.6-2.37*f,.069,0,0,t+i,size,size,1)
      }
      audience({x:center[0],y:center[1]-2.3,z:center[2],yaw:Math.atan2(normal[0],normal[2])},
        1.55,ground,watch,.15*Math.sin(t*.62))
    }
    if(hour>=8&&hour<16)return visible
    if(lux(eye,ground,t,watch))visible=true
    if(near(-204,124))audience({x:-204,y:4.5,z:126,yaw:-3.096},2.4,ground,watch,.18*Math.sin(t*.53))
    // Three schools of light fold and unfold around a travelling crest.
    for(const [k,{p,length,base}] of walls.entries()){
      if(!near(p[0],p[2]))continue
      visible=true
      for(let j=0;j<24;j++)for(let row=0;row<3;row++){
        const u=(j+.5)/24,a=6.28*u-t*(.44+k*.1)+k
        const y=2.7*Math.sin(a)+(row-1)*(1.75+1.23*Math.cos(2*a))
        const size=.68+.28*Math.sin(a+row)
        feather(base,[0x57f9eb,0xd3c2ff,0xff937d][row],length*(u-.5),y,row*.04,0,0,
          .94*Math.cos(a)+.32*(row-1),length/28,size,.024)
      }
    }
    return visible
  }
}
