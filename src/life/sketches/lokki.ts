import {mix,smooth} from '../../core/route.js'
import {sides,transform,V} from '../people/kit.js'
import {bird} from './props.js'
import {beat,blend,Mover,towards,type Scene,type Spot} from './staging.js'

const COUNTER=-.4,NEXT=1.25

/** A gull queues for ice cream like everybody else, then takes the cone it was waiting for. */
export const lokki:Scene={
  id:'lokki',station:'Vuosaari',x:10822,y:12.25,z:-4082,yaw:.9,room:5,length:34,
  gate:{seasons:['summer'],fromHour:11,toHour:20},
  build(part){
    const cart=part(1,({box,rod})=>{
      box(0xf3efe4,0,.62,0,1.3,.72,.62)
      box(0xe58ba4,0,.72,.315,1.2,.2,.02)
      box(0xc8ccd0,0,1,0,1.4,.05,.7)
      for(const s of sides)rod(0x2b3036,new V(s*.45,.2,.3),new V(s*.45,.2,.36),.2,.2,14)
      rod(0xd9dcdf,new V(.5,1,-.2),new V(.5,2.3,-.2),.02)
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4
        box(i%2?0xfff6ea:0xe58ba4,.5+.42*Math.cos(a),2.24,-.2-.42*Math.sin(a),.7,.03,.62,0,a,-.22)
      }
      for(const [i,c] of [0xfff1c9,0x7a4a2f,0xf09ab0].entries())rod(c,new V(-.35+i*.24,1.02,.1),new V(-.35+i*.24,1.05,.1),.09,.09,12)
    })
    const cone=part(1,({rod,ball})=>{
      rod(0xd69a4e,new V(0,-.15,0),new V(0,.02,0),.007,.044)
      ball(0xffefb8,0,.055,0,.056,.056,.056)
    })
    const draw=bird(part,'seagull',1.2)
    const buyer=new Mover(0,COUNTER,0),thief=new Mover(.05,NEXT,0)
    let landed=false
    return ({t,dt,clock,base,player,floor,cast,say})=>{
      if(t>2)say('Yksi vanilja, kiitos. · One vanilla, please.')
      const near=player?Math.hypot(player.x-thief.x,player.z-thief.z):9
      if(t>1&&t<7.5&&near<1.3)say('Lokki oli ensin. · The gull was first.')
      const paid=beat(t,3.5,6,.6),rest:Spot=[.36,1.22,-.16]
      const held:Spot=t<4.8?blend([.18,1,-.25],[.08,1.12,-.5],paid):blend([.08,1.12,-.5],rest,smooth((t-4.8)/1.1))
      // Hop, take, land. Nobody hurries.
      const flight=t<8?0:Math.min(1,(t-8)/2.3),took=t>9
      const flying=flight>0&&flight<1
      if(landed){
        const back=t>17.5,x=back?0:2.5,z=back?COUNTER:1.7
        if(near<2.1&&player){
          const u=thief.x-player.x,v=thief.z-player.z,d=Math.hypot(u,v)||1
          const wx=thief.x+u/d,wz=thief.z+v/d,r=Math.max(1,Math.hypot(wx,wz)/4.4)
          thief.to(wx/r,wz/r,1.3,dt)
        }else if(Math.hypot(x-thief.x,z-thief.z)>.05)thief.to(x,z,.75,dt)
        else{thief.stop(dt);thief.face(back?0:-.6,dt)}
      }
      if(t>11&&t<20){if(buyer.to(-2.1,1.3,1,dt))buyer.face(Math.PI*.9,dt)}
      if(t>=21&&buyer.to(-.1,NEXT+.35,1,dt))buyer.face(0,dt)
      if(t<=11||t>=20&&t<21)buyer.stop(dt)
      // A lick of nothing, and one look to make sure.
      const lick=beat(t,14.3,17.4,.5),puzzled=beat(t,17.8,20.4,.4)
      const hand:Spot=t<3.5?rest:lick?blend(rest,[.05,1.52,-.2],lick*(.85+.15*Math.sin(t*5))):puzzled?blend(rest,[.12,1.35,-.32],puzzled):held
      if(t>15.6)say('Kevyttä. · Light.')
      if(t>24)say('Seuraava! · Next!')
      if(t>30)say('Yksi vanilja, kiitos. Vahva ote. · One vanilla, please. A firm grip.')
      const serving=t>3.5&&t<4.8
      cast(0,{...buyer.figure,hands:t<26?{right:hand,left:t>6&&t<9.5?[-.14,1.12,-.5]:undefined}:undefined,
        look:[0,lick?.08:puzzled?-.35:0]})
      cast(1,{x:0,z:-2.35,yaw:Math.PI,pose:'stand',hands:serving?{right:blend([.2,1.1,-.25],[-.08,1.14,-.62],paid)}:undefined,
        look:[0,t>24?-.35*beat(t,24,99):0]})
      cart(base,undefined,0,floor(0,-1.4),-1.45)
      let x=thief.x,z=thief.z,y=0,yaw=thief.yaw,peck=0
      if(flight<=.43&&flight>0){
        const f=smooth(flight/.43)
        x=mix(.05,.62,f);z=mix(NEXT,COUNTER+.12,f);y=1.02*f;yaw=-.1*f
      }else if(flight>.43&&!landed){
        const f=(flight-.43)/.57
        x=mix(.62,2.5,f);z=mix(COUNTER+.12,1.7,f);y=1.02*(1-f)+.7*Math.sin(Math.PI*f)*(1-f*.4);yaw=towards(.62,COUNTER,2.5,1.7)
        if(!flying){landed=true;thief.x=2.5;thief.z=1.7;thief.yaw=yaw}
      }else if(!took)peck=.3*Math.max(0,Math.sin(clock*1.3)-.6)
      const ground=floor(x,z)
      draw(base,x,ground+y,z,yaw,{fly:flying?1:0,peck,walk:!flying&&thief.speed>.1?clock:undefined,clock})
      if(took)cone(transform(base,x,ground+y,z,0,yaw),undefined,.012,.36,-.37,.12,0,.2)
      else if(t>3.9)cone(transform(base,buyer.x,floor(buyer.x,buyer.z),buyer.z,0,buyer.yaw),undefined,held[0],held[1]+.1,held[2]-.02)
    }
  }
}
