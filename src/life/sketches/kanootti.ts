import {mix,smooth} from '../../core/route.js'
import {transform,V} from '../people/kit.js'
import {canoe} from './props.js'
import {beat,blend,glance,type Scene,type Spot} from './staging.js'

const EAST=-Math.PI/2,HALF=.95,SEAT=.91,UP=.12
// When, where and which way. The one in front wants to go right, the one behind left.
const PATH=[[0,-4.4,1.6,EAST],[3,-4.4,1.6,EAST],[8.5,.2,1.6,EAST],[9.5,.2,1.6,EAST],[12,.2,1.6,EAST-1.1],[13,.2,1.6,EAST-1.1],
  [16.5,.2,1.6,EAST+.9],[17.5,.2,1.6,EAST+.9],[26,.2,1.6,EAST-2*Math.PI],[27,.2,1.6,EAST-2*Math.PI],[31,3.4,1.6,EAST-2*Math.PI]] as const
const DOWN=32,ABOARD=37.2,ARRIVED=46

function along(s:number){
  let n=1
  while(n<PATH.length-1&&s>PATH[n][0])n++
  const [t0,x0,z0,h0]=PATH[n-1],[t1,x1,z1,h1]=PATH[n],f=smooth(Math.max(0,Math.min(1,(s-t0)/(t1-t0))))
  return {x:mix(x0,x1,f),z:mix(z0,z1,f),h:mix(h0,h1,f)}
}

/** Two people carry a canoe over their heads and see nothing. They get there in the end. */
export const kanootti:Scene={
  id:'kanootti',station:'Soukka',x:-15243.1,y:25.18,z:3280.7,yaw:0,room:7.6,length:52,
  gate:{fromHour:8,toHour:21},
  build(part){
    const boat=canoe(part)
    const paddle=part(2,({rod,ball})=>{
      rod(0xc79a62,new V(0,-.75,0),new V(0,.62,0),.015,.015,6)
      ball(0xc79a62,0,-.95,0,.085,.25,.016)
      ball(0x8a5a34,0,.63,0,.05,.02,.02)
    },'paint')
    let s=0,asked=0
    const was:[number,number][]=[]
    return ({t,dt,clock,base,player,floor,cast,say})=>{
      const spot=along(s),near=player&&Math.hypot(player.x-spot.x,player.z-spot.z)<3.4
      // Somebody to ask. They only need to be asked once.
      const asking=s>1&&s<DOWN-1&&(asked>0||!!near)&&asked<6
      if(asking)asked+=dt
      else if(t>0)s+=dt
      if(asked>0)say('Anteeksi, missä meri on? · Excuse me, which way is the sea?')
      if(asked>4)say('Kiitos. Niin mekin arvelimme. · Thank you. That is what we thought.')
      if(s>9)say('Oikealle. · Right.')
      if(s>13)say('Kumpi oikea? · Whose right?')
      if(s>22)say('Tästä on menty ennenkin. · We have been this way before.')
      if(s>31)say('Tässä on hyvä. · This will do.')
      if(s>40)say('Vesi on matalalla. · The water is low.')
      if(s>ARRIVED)say('Perillä. · We’ve arrived.')

      const {x,z,h}=along(s),c=Math.cos(h),q=Math.sin(h)
      const aside=beat(s,DOWN,ABOARD-.2,1.3),low=smooth(Math.max(0,Math.min(1,(s-DOWN-1.3)/2.2)))
      const aboard=s>=ABOARD,lift=asking?beat(asked,0,6,.8):0
      const middle=floor(x,z)
      const at=transform(base,x,middle+mix(1.93,.02,low)+.22*lift,z,0,h)
      boat(at,undefined,0,0,0,.2*lift,0,Math.PI*(1-low))
      const drive=aboard?beat(s,ABOARD+1.4,ARRIVED,.8):0
      for(const i of [0,1]){
        const k=i?1:-1,out=.86*aside,bz=k*(aboard?SEAT:HALF)
        const px=x+out*c+bz*q,pz=z-out*q+bz*c,p=was[i]??[px,pz]
        const speed=dt?Math.hypot(px-p[0],pz-p[1])/dt:0
        was[i]=[px,pz]
        const row=drive*Math.sin(clock*2.6),side=i?1:-1
        const upper:Spot=[side*.1,1.12,-.42-.12*row],lower:Spot=[side*.42,.74,-.42-.26*row]
        // Under the hull, then beside it as it goes down.
        const grip=mix(1.52,.42,low)
        const carry:readonly [Spot,Spot]=[blend([-.36,1.5,-.12],[-1.02,grip,-.14],aside),blend([.36,1.5,-.12],[-.5,grip,-.2],aside)]
        const guide=!i&&lift&&player?lift:0
        cast(i,{x:px,z:pz,yaw:h,speed:aboard?0:speed,up:aboard?UP:0,pose:aboard?'sit':speed>.15?'walk':'stand',
          bow:aboard?.12*drive+.1*row:.75*aside*low,
          look:guide&&player?glance({x:px,z:pz,yaw:h},player.x,player.z,.05):[0,aboard?.02:-.1],
          hands:aboard?side<0?{right:upper,left:lower}:{left:upper,right:lower}:{left:carry[0],right:guide?blend(carry[1],[.2,1.3,-.55],guide):carry[1]}})
        if(aboard){
          const from=new V(...lower),to=new V(...upper),dir=to.sub(from).normalize()
          const seat=transform(base,px,floor(px,pz)+UP,pz,0,h)
          paddle(seat,undefined,lower[0]+dir.x*.1,lower[1]+dir.y*.1,lower[2]+dir.z*.1,Math.atan2(dir.z,dir.y),0,-Math.asin(dir.x))
        }
      }
    }
  }
}
