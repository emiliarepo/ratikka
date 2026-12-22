import {mod,TAU} from '../../core/route.js'
import {transform,V} from '../people/kit.js'
import {beat,blend,Mover,towards,type Scene,type Spot} from './staging.js'

const RING=3.5

/** A forest fire warning is in force, so the Midsummer bonfire is one tea light. */
export const kokko:Scene={
  id:'kokko',station:'Rastila',x:9692,y:13.4,z:-3834,yaw:.2,room:4.2,length:32,
  gate:{seasons:['summer'],fromHour:22,toHour:1},
  build(part){
    const stump=part(8,({rod})=>{
      rod(0x6d4d33,new V(0,0,0),new V(0,.41,0),.23,.2,12)
      rod(0xd8b27e,new V(0,.41,0),new V(0,.43,0),.2,.2,12)
    })
    const hearth=part(1,({ball,rod})=>{
      for(let i=0;i<9;i++)ball(i%2?0x7e8385:0x95999a,.42*Math.cos(i*TAU/9),.06,.42*Math.sin(i*TAU/9),.12,.1,.11,0,i)
      rod(0xc9ced2,new V(0,.0,0),new V(0,.05,0),.05,.05,12)
    })
    const flame=part(1,({ball})=>ball(0xffc760,0,.03,0,.017,.038,.017),'lamp')
    // The stones and the sand between them hold the light where lamps cast none, on Light and on phones.
    const embers=part(1,({ball,rod})=>{
      rod(0x8a6636,new V(0,0,0),new V(0,.008,0),.37,.37,18)
      rod(0xb98a4a,new V(0,.008,0),new V(0,.012,0),.2,.2,14)
      for(let i=0;i<9;i++)ball(0xa87440,.395*Math.cos(i*TAU/9),.06,.395*Math.sin(i*TAU/9),.108,.088,.1,0,i)
    },'lamp')
    const puff=part(5,({ball})=>ball(0xe4e8ea,0,0,0,.05,.05,.05),'glass')
    const can=part(1,({rod,tube})=>{
      rod(0x3f7d58,new V(0,-.36,0),new V(0,-.12,0),.11,.1,12)
      rod(0x3f7d58,new V(0,-.3,-.09),new V(0,-.08,-.36),.022,.016)
      rod(0x3f7d58,new V(0,-.09,-.35),new V(0,-.05,-.4),.02,.045)
      tube(0x2e5f42,0,-.12,0,.1,.012,12)
      rod(0x2e5f42,new V(0,-.13,.09),new V(0,0,0),.011)
    })
    const drop=part(16,({ball})=>ball(0x9fc4d6,0,0,0,.012,.02,.012))
    const warden=new Mover(1.25,0,0)
    let s=0
    return ({t,dt,clock,base,player,floor,crowd,cast,light,say})=>{
      const lit=s<19.6
      // Nothing goes on while somebody stands inside the safety distance.
      const inside=!!player&&Math.hypot(player.x,player.z)<2.5
      const held=inside&&s>1&&lit
      if(!held)s+=t>0?dt:0
      if(held)say('Turvaväli, kiitos. · Safe distance, please.')
      if(s>2)say('Metsäpalovaroitus on voimassa. · A forest fire warning is in force.')
      if(s>14)say('Liekki on kaksi senttiä. · The flame is two centimetres.')
      if(s>26)say('Kokko on sammutettu. Hyvää juhannusta. · The bonfire is out. Happy Midsummer.')
      const lap=Math.min(1,Math.max(0,(s-3)/8.5))*TAU
      if(held&&player){warden.stop(dt);warden.face(towards(warden.x,warden.z,player.x,player.z),dt)}
      else{
        warden.to(1.25*Math.cos(lap),1.25*Math.sin(lap),1.1,dt)
        if(s<3||s>11.6){warden.stop(dt);warden.face(towards(warden.x,warden.z,0,0),dt)}
      }
      const inspect=beat(s,12.4,15.6,.7),pour=beat(s,17.6,21.4,.6),bow=.75*inspect+.35*pour
      const carry:Spot=blend([.25,.78,-.04],[.12,.98,-.6],pour)
      cast(20,{...warden.figure,officer:true,bow,hands:{right:carry,left:held?[-.24,1.42,-.42]:undefined},look:held?[0,.02]:[0,-.3]})
      can(transform(base,warden.x,floor(warden.x,warden.z),warden.z,0,warden.yaw),undefined,...carry,-.95*pour)
      if(pour>.85)for(let i=0;i<16;i++){
        const f=mod(clock*2.2+i/16,1),r=1.25-(.6+.44)-.2*f
        drop(base,undefined,(r+.02*Math.sin(i*7))*Math.cos(lap),floor(0,0)+.78*(1-f*f)+.03,(r+.02*Math.cos(i*5))*Math.sin(lap))
      }
      const y=floor(0,0)
      hearth(base,undefined,0,y,0)
      if(lit){const f=1+.18*Math.sin(clock*13)+.1*Math.sin(clock*29);flame(base,undefined,0,y+.05,0,0,0,0,1,f,1)
        embers(base,undefined,0,y,0)
        // From above the stones, or they would keep it all to themselves.
        light(0,y+2.5,0,8,(27+18*(f-1))*(1-.55*beat(s,18.4,99,1.2)),[1,.62,.24])}
      else if(s<24)for(let i=0;i<5;i++){
        const f=mod(clock*.5+i/5,1),k=(.4+f)*(1-Math.max(0,s-21)/3)
        if(k>0)puff(base,undefined,.06*Math.sin(clock*2+i),y+.1+f*.9,0,0,0,0,k,k,k)
      }
      const n=crowd?8:5
      for(let i=0;i<n;i++){
        const a=(i+.5)*TAU/n,x=RING*Math.cos(a),z=RING*Math.sin(a)
        // Three claps, exactly together.
        const clap=[23,23.8,24.6].some(at=>Math.abs(s-at)<.12)?.03:s>22.4&&s<25.2?.17:0
        stump(base,undefined,x,floor(x,z),z)
        cast(i,{x,z,yaw:towards(x,z,0,0),pose:'sit',look:[0,-.12-.05*Math.sin(clock*.7+i)],
          hands:clap?{left:[-clap,1.02,-.36],right:[clap,1.02,-.36]}:{left:[-.12,.68,-.34],right:[.12,.68,-.34]}})
      }
    }
  }
}
