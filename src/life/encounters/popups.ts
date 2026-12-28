import {transform,type Part} from '../people/kit.js'
import type {Anchor} from './figures.js'
import {castId} from './company.js'
import type {Shine} from './lamps.js'
import {clearing,type Land,type Spot,type Ways} from './clearing.js'

// Meadows in the regional city. Each event takes the nearest clear ground around one of these.
export const lawns=[
  [-306,-1332],[210,-1980],[1842,-3114],[-2100,-2472],
  [-7596,-834],[-9432,-744],[7134,-4572],[4674,-11496],
  [5616,-13236],[-4752,-10674],[-534,-2658],[3108,-7668],
  [3492,-1434],[-3954,-6600],[-552,-498],[624,-1170]
] as const
export const day=['kites','market','circus','pinwheels','chess','balloons'] as const
export const night=[{set:'helios'},'cinema','lanterns','planets',{set:'switchyard'},'jellyfish','tunnel',{set:'orchid'}] as const
type Show=typeof day[number]|typeof night[number]
type Act=Extract<Show,string>|'rave'
export type Rave=Exclude<Show,string>&{x:number,y:number,z:number}

function booking(site:number,hour:number,seed:number):Show|undefined{
  if(hour>=2&&hour<10)return
  const evening=hour>=18||hour<2
  // Odd strides permute all sixteen sites. Midnight belongs to the same show.
  const slot=(site*(1+2*((seed>>>4)&7))+seed+(evening?0:7))&15
  return (evening?night:day)[slot]
}

export function programme(site:number,hour:number,seed:number):Act|undefined{
  const show=booking(site,hour,seed)
  return typeof show==='object'?'rave':show
}

const navy=0x202137,cream=0xffeed2,amber=0xffba47,pink=0xff457e,blue=0x5565ff,mint=0x40ecda
const colours=[pink,amber,mint,blue,cream]
function props(part:Part,shine?:Shine){
  const block=part(72,({box})=>box(0xffffff,0,0,0,1,1,1))
  const bar=part(96,({box})=>box(0xffffff,0,0,0,1,1,1),'lamp')
  const orb=part(60,({ball})=>ball(0xffffff,0,0,0,1,1,1),'lamp')
  const beam=part(4,({loft})=>loft(0x82cfff,[[0,.07,.07],[9,1.15,1.15]],12),'glass')
  const hoop=part(12,({tube})=>tube(0xffffff,0,0,0,1,.033,40),'lamp')
  const base=transform(null)
  const box=(c:number,x:number,y:number,z:number,w:number,h:number,d:number,angle=0)=>
    block(base,c,x,y,z,0,0,angle,w,h,d)
  const glow=(c:number,x:number,y:number,z:number,w:number,h:number,d:number,angle=0)=>
    bar(base,c,x,y,z,0,0,angle,w,h,d)
  const light=(c:number,x:number,y:number,z:number,r:number,h=r)=>orb(base,c,x,y,z,0,0,0,r,h,r)
  const ring=(c:number,x:number,y:number,z:number,r:number,tilt=0)=>hoop(base,c,x,y,z,tilt,Math.PI/2,0,r,r,r)
  return (act:Act,x:number,y:number,z:number,t:number)=>{
    base.makeTranslation(x,y,z)
    switch(act){
      case 'rave':
        box(navy,0,.24,-3,8,.64,3.8)
        box(navy,0,4.52,-3,8.4,.22,4)
        box(navy,0,1.03,-2,3.8,.93,.8)
        for(const s of [-1,1]){
          for(const d of [-4.6,-1.4])box(navy,s*3.76,2.52,d,.14,4,.14)
          box(navy,s*3,1.76,-1.7,1.05,2.4,.86)
          for(const h of [1.22,2.27])ring(blue,s*3,h,-1.25,.39)
          beam(base,s<0?0x7972ff:0x5bcaff,s*3.2,4.28,-1.52,1.02,0,s*.7*Math.sin(t*.61))
          light(cream,s*3.2,4.25,-1.52,.14)
          // The swinging beams colour the dancers.
          shine?.(base,s*(3.2-1.4*Math.sin(t*.61)),4.25,1.2,10,14,s<0?[.5,.45,1]:[.35,.8,1])
        }
        // One plain white lamp for whoever plays the records
        light(cream,0,4.3,-1.2,.12)
        shine?.(base,0,4.3,-1.2,6,16,[1,.92,.8])
        for(let i=0;i<24;i++){
          const a=i*.68+t*3
          glow(i%3?blue:pink,(i-11.5)*.27,2.48,-4.55,.14,1.85+1.25*Math.sin(a),.12)
          glow(mint,(i-11.5)*.14,1.05,-1.58,.08,.28+.21*Math.cos(a*2),.03)
        }
        break
      case 'cinema':{
        box(navy,0,2.92,-3,8.5,4.76,.18)
        glow(0x293f88,0,2.92,-2.89,8.18,4.4,.02)
        light(cream,2.48,4.1,-2.86,.54)
        for(let i=0;i<17;i++)glow(navy,(i-8)*.48,1.24,-2.24,.47,1.17+.64*Math.sin(i*7),.08)
        const u=(t%12)/12*6-3
        glow(0x079a72,u,2.44,-2.1,1.91,.54,.06)
        for(let j=-2;j<=2;j++)glow(cream,u+j*.36,2.5,-2.05,.26,.23,.02)
        for(const s of [-1,1])box(navy,s*3.5,.36,-3,.18,1.26,.17)
        break
      }
      case 'planets':
        light(amber,0,3.5,-2,.94)
        for(let j=0;j<5;j++){
          const r=1.5+j*.57,a=t/(j+2)+j,b=.56+j*.29
          ring(colours[j],0,3.5,-2,r,b)
          light(colours[j],r*Math.cos(a),3.5+r*Math.sin(a)*Math.cos(b),-2+r*Math.sin(a)*Math.sin(b),.21)
        }
        break
      case 'lanterns':
        for(const s of [-1,1])box(navy,s*5,2.8,-2,.14,6,.14)
        for(let j=0;j<36;j++){
          const u=j%12-5.5,h=5.1-Math.floor(j/12)*1.32+.019*u*u
          const a=.1*Math.sin(t+j)
          box(navy,u*.84,h+.33,-2,.86,.036,.04,.038*u)
          light(j%2?amber:0xff6435,u*.84+a,h-.09,-2,.29,.37)
          glow(pink,u*.84+a,h-.59,-2,.05,.31,.05)
        }
        break
      case 'jellyfish':
        for(let j=0;j<5;j++){
          const h=4.4+.68*Math.sin(t+j),u=(j-2)*2.1,d=-2+j%2
          light(colours[j],u,h,d,.85,.53)
          for(let k=0;k<8;k++)glow(colours[j],u+(k-3.5)*.17,h-1.09,d+.2*Math.cos(k),.042,1.9,.04,.14*Math.sin(k+t*2))
        }
        break
      case 'tunnel':
        for(let j=0;j<11;j++)ring(colours[j%5],0,1.27,j-5,2.86+.25*Math.sin(j-t*2))
        break
      case 'market':
        for(let j=-1;j<=1;j++){
          const u=j*3.5
          box(0x805038,u,.41,-2,2.9,1.05,1.4)
          for(const s of [-1,1])box(navy,u+s*1.35,1.7,-2,.09,1.62,.09)
          for(let k=-4;k<=4;k++){
            box(k%2?cream:colours[j+1],u+k*.35,2.5,-2,.348,.12,2.2)
            light(colours[(k+5+j)%5],u+k*.29,1.11,-1.66,.15)
          }
        }
        break
      case 'chess':
        for(let j=0;j<64;j++){
          const u=j%8,d=Math.floor(j/8)
          box((u+d)%2?cream:navy,(u-3.5)*.83,.04,(d-3.5)*.83,.828,.44,.828)
          if(d<2||d>5){
            const h=d===1||d===6?.48:.76
            box(d<2?navy:cream,(u-3.5)*.83,h/2+.26,(d-3.5)*.83,.26,h,.26)
            light(d<2?navy:cream,(u-3.5)*.83,h+.3,(d-3.5)*.83,.21)
          }
        }
        break
      case 'circus':
        for(let j=0;j<3;j++){
          const u=(j-1)*3
          box(pink,u,.28,-2,1.8,.74,1.8)
          for(let k=0;k<4;k++){
            const a=t*3.7+k*Math.PI/2+j
            ring(colours[k],u+.74*Math.cos(a),3+.92*Math.sin(a),-2+k*.1,.32)
          }
        }
        break
      case 'pinwheels':
        for(let j=-3;j<=3;j++){
          const h=3.1+.68*Math.cos(j*2)
          box(navy,j*1.94,h/2,-3,.08,h,.08)
          for(let k=0;k<6;k++){
            const a=t*(1.4+j*.21)+k*Math.PI/3
            box(colours[(k+j+5)%5],j*1.94+.55*Math.sin(a),h+.55*Math.cos(a),-2.85,.29,.73,.08,-a)
          }
        }
        break
      case 'balloons':
      case 'kites':
        for(let j=0;j<9;j++){
          const u=(j-4)*1.37,h=5.5+1.3*Math.sin(j*4+t*.6),a=.12*Math.sin(t*.78+j)
          box(cream,u-h*Math.sin(a)/2,h*Math.cos(a)/2,-3,.024,h,.024,a)
          const dx=u-h*Math.sin(a),dy=h*Math.cos(a)
          if(act==='balloons')light(colours[j%5],dx,dy,-3,.49,.68)
          else{
            box(colours[j%5],dx,dy,-3,.92,.92,.06,a+.785)
            for(let k=1;k<5;k++)box(amber,dx+.22*Math.sin(t*2+k),dy-.52-k*.26,-2.91,.23,.1,.04,a)
          }
        }
    }
  }
}

export function popups(part:Part,seed:number,ways:Ways,shine?:Shine){
  const places=new Map<number,Spot|null>()
  let search:{lawn:number;steps:ReturnType<typeof clearing>}|undefined
  let show:ReturnType<typeof props>|undefined
  return (eye:Pick<Anchor,'x'|'y'|'z'>,ground:Land,hour:number,t:number,actor:(a:Anchor,time:number)=>void,stories?:import('../stories.js').Stories)=>{
    // The 145 m drawing circles do not overlap.
    for(const [i,[lawnX,lawnZ]] of lawns.entries()){
      if((eye.x-lawnX)**2+(eye.z-lawnZ)**2>145**2)continue
      const event=booking(i,hour,seed)
      if(!event)continue
      const act=typeof event==='string'?event:'rave'
      let place=places.get(i)
      if(place===undefined){
        if(search?.lawn!==i)search={lawn:i,steps:clearing(ground,ways,lawnX,lawnZ)}
        const {done,value}=search.steps.next()
        if(!done)return
        search=undefined
        places.set(i,place=value??null)
      }
      if(!place)continue
      const {x,z}=place,hit=ground.surface(x,z)
      if(hit.blocked||hit.kind!=='meadow'||Math.abs(eye.y-hit.y)>28)continue
      if(stories&&!stories.show(act,place))continue
      show??=props(part,shine)
      show(act,x,hit.y,z,t)
      const dancing=act==='rave'
      if(dancing)actor({x,y:hit.y+.56,z:z-2.78,role:'disco',i:1,id:castId('dj',i),yaw:Math.PI},t)
      if(act==='circus')for(const j of [-1,0,1])actor({x:x+j*3,y:hit.y+.65,z:z-2,role:'disco',i:j+1,id:castId('circus',i*3+j),yaw:Math.PI},t+j)
      for(let j=0;j<(dancing?38:9);j++){
        const px=x+(j%9-4)*1.19+.23*Math.sin(j*3),pz=z+(act==='chess'?4.5:1)+Math.floor(j/9)*1.26+.24*Math.cos(j*5)
        const p=ground.surface(px,pz)
        if(p.blocked||p.kind!=='meadow'||Math.abs(p.y-hit.y)>.6)continue
        actor({x:px,y:p.y,z:pz,role:dancing?'disco':'watcher',i:j%5,id:castId('lawn',i*40+j),yaw:Math.atan2(px-x,pz-z+2)},t+.13*j)
      }
      return {rave:typeof event==='object'?{...event,x,y:hit.y+1.5,z}:undefined}
    }
    // Ground can unload once the player has left, so start again next time.
    search=undefined
  }
}
