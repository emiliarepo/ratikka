import {approach} from '../../core/route.js'
import {transform,V} from '../people/kit.js'
import {beat,glance,Mover,towards,type Scene,type Spot} from './staging.js'

const R=4.7,TEAM=4,GIVE_UP=27,FIRST_PUNCH=29,PUNCH=2.7
const track=(d:number)=>{const a=d/R;return {x:R*Math.cos(a),z:-R*Math.sin(a),yaw:a}}

/** Somebody has hung an orienteering control on a commuter. The runners keep finding it. */
export const rasti:Scene={
  id:'rasti',station:'Malminkartano',x:-4577,y:22.79,z:-8754,yaw:0,room:6.4,length:50,
  gate:{fromHour:7,toHour:18},
  build(part){
    const flag=part(1,({rod})=>{
      rod(0xf47b20,new V(0,-.15,0),new V(0,0,0),.17,.17,3)
      rod(0xfbfaf6,new V(0,0,0),new V(0,.15,0),.17,.17,3)
      rod(0x33383d,new V(0,.15,0),new V(0,.24,-.1),.006,.006,5)
    })
    const map=part(TEAM,({box})=>{
      box(0xf8f6ea,0,0,0,.24,.004,.3)
      box(0xe9c45a,.02,.003,.03,.17,.003,.18)
      box(0x7dbb72,-.05,.004,-.06,.08,.003,.1)
    })
    const team=Array.from({length:TEAM},(_,i)=>{const d=-5.2-i*1.15,p=track(d);return {d,m:new Mover(p.x,p.z,p.yaw),punched:false}})
    let d=0,pace=0
    return ({t,dt,clock,base,player,floor,cast,say})=>{
      const p=track(d),ahead=track(d+1)
      const inWay=!!player&&Math.min(Math.hypot(player.x-ahead.x,player.z-ahead.z),Math.hypot(player.x-p.x,player.z-p.z))<1.1
      const halt=inWay||t<1||t>14.5&&t<20||t>GIVE_UP
      pace=approach(pace,halt?0:t<9?1.15:1.75,(halt?4:1.2)*dt)
      d+=pace*dt
      if(inWay&&t<GIVE_UP)say('Anteeksi, minulla on jono. · Excuse me, I have a queue.')
      if(t>4)say('Rasti seitsemän! · Control seven!')
      if(t>15)say('Minä olen menossa töihin. · I’m on my way to work.')
      if(t>17.6)say('Rasti liikkuu. · The control moves.')
      if(t>GIVE_UP)say('No, olkaa hyvät. · Oh, go ahead.')
      if(t>41.5)say('Saanko nyt mennä? · May I go now?')
      const near=player&&Math.hypot(player.x-p.x,player.z-p.z)<6
      if(t>44.5)say(near?'Hetkinen. Rasti kahdeksan? · One moment. Control eight?':'Toki. Rasti kahdeksan on bussissa. · Of course. Control eight is on the bus.')

      const now=track(d),tired=beat(t,GIVE_UP,1e9),turn=beat(t,15,19.4)
      cast(0,{...now,speed:pace,pose:pace>.15?'walk':'stand',look:[1*turn+.5*beat(t,41.4,44.4),-.28*tired*(1-beat(t,41.4,44.4))]})
      flag(transform(base,now.x,floor(now.x,now.z),now.z,0,now.yaw),undefined,0,1.12+.02*Math.sin(d*5),.36,0,.05*Math.sin(clock*1.7))
      // One of them punches at a time. The rest wait where they stopped.
      const turnOf=Math.floor((t-FIRST_PUNCH)/PUNCH)
      for(const [i,r] of team.entries()){
        const m=r.m
        if(t<FIRST_PUNCH+i*PUNCH){
          const want=d-1.35-i*1.1,step=t>4+i*.35?Math.min(Math.max(0,want-r.d),2.7*dt):0
          r.d+=step
          const q=track(r.d)
          m.speed=dt?step/dt:0
          m.x=q.x;m.z=q.z;m.yaw=q.yaw
        }else if(turnOf===i){
          const q=track(d-.78)
          if(m.to(q.x,q.z,2,dt)){m.stop(dt);m.face(now.yaw,dt)}
        }else{
          // Through the middle, to compare times.
          const a=d/R-.95+i*.42,x=2.35*Math.cos(a),z=-2.35*Math.sin(a)
          if(m.to(x,z,1.7,dt)){m.stop(dt);m.face(towards(x,z,now.x,now.z),dt)}
        }
        const u=t-FIRST_PUNCH-i*PUNCH,reach=beat(u,.9,2.4,.4)
        const paper:Spot=[-.16,1.1,-.34],look=t>45&&near&&player?glance(m,player.x,player.z):
          m.speed>.3?[0,.02] as const:[.12*Math.sin(clock*.8+i),-.38] as const
        cast(i+1,{...m.figure,look,hands:{left:paper,right:reach?[.06,1+.12*reach,-.12-.28*reach]:m.speed>.3?undefined:[.02,1.12,-.36]}})
        map(transform(base,m.x,floor(m.x,m.z),m.z,0,m.yaw),undefined,-.07,1.12,-.42,.5)
      }
    }
  }
}
