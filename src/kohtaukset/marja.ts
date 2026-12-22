import {transform,V} from '../life/kit.js'
import {beat,blend,glance,Mover,towards,type Scene,type Spot} from './staging.js'

const PICK=4.6
const TRAILS=[
  [[-4.6,-2.2],[-2.7,1],[-1.4,-.7],[-.42,0]],
  [[4.6,2.2],[2.7,-1.2],[1.4,.8],[.42,0]]
] as const

/** Two mushroom pickers guard the same secret spot from everybody, and from each other. */
export const marja:Scene={
  id:'marja',station:'Mellunmäki',x:9080,y:16.33,z:-7812,yaw:.2,room:6.6,length:50,
  gate:{seasons:['autumn'],fromHour:7,toHour:19},
  build(part){
    const chanterelles=part(24,({rod,ball})=>{
      for(const [x,z,s] of [[0,0,1],[.09,.05,.75],[-.06,.08,.6]] as const){
        rod(0xe8a92c,new V(x,0,z),new V(x,.075*s,z),.012*s,.04*s,8)
        ball(0xf2bb3a,x,.078*s,z,.042*s,.008,.042*s)
      }
    })
    const basket=part(2,({rod,ball,tube})=>{
      rod(0x9a6b3c,new V(0,-.36,0),new V(0,-.18,0),.11,.15,12)
      tube(0x7d532c,0,-.18,0,.15,.012,14)
      const arc=(a:number)=>new V(.15*Math.cos(a),-.18+.19*Math.sin(a),0)
      for(let i=0;i<6;i++)rod(0x7d532c,arc(i*Math.PI/6),arc((i+1)*Math.PI/6),.01,.01,5)
      for(let i=0;i<7;i++)ball(0xf2bb3a,.085*Math.cos(i*2.4)*(i?1:0),-.17+(i?0:.03),.085*Math.sin(i*2.4)*(i?1:0),.05,.03,.05)
    })
    const pickers=TRAILS.map(([[x,z]],i)=>({m:new Mover(x,z,i?-1.2:1.9),leg:0,picked:0,hide:0,home:false}))
    let met:number|undefined
    return ({t,dt,clock,base,player,floor,cast,say})=>{
      const u=met===undefined?-1:t-met
      const watched=pickers.map(p=>!!player&&u<0&&Math.hypot(player.x-p.m.x,player.z-p.m.z)<2.8)
      for(const [i,p] of pickers.entries()){
        const m=p.m,trail=TRAILS[i],k=i?1:-1
        if(watched[i]){m.stop(dt);if(player)m.face(towards(m.x,m.z,player.x,player.z),dt)}
        else if(u<0){
          if(p.leg<3&&p.picked<PICK){m.stop(dt);if(t>0)p.picked+=dt}
          else if(p.leg<3){
            const [x,z]=trail[p.leg+1],last=p.leg===2
            // The last steps are backwards, eyes on the ground.
            if(m.to(x,z,last?.45:.8,dt,last?-k*Math.PI/2:undefined)&&dt){p.leg++;p.picked=0;p.home=p.leg===3}
          }else{m.stop(dt);m.face(-k*Math.PI/2,dt)}
        }else if(u>12){
          // Neither turns their back on the other.
          if(m.to(k*4.6,k*.7,.6,dt,k*Math.PI/2))m.stop(dt)
        }else if(u>.7){
          if(m.to(k*.8,0,.5,dt,k*Math.PI/2))m.stop(dt)
        }else m.stop(dt)
      }
      if(met===undefined&&pickers.every(p=>p.home))met=t
      if(watched[0])say('Ei täällä mitään ole. Kokeile tuolta. · There’s nothing here. Try over there.')
      if(watched[1])say('Eikä täällä. · Nor here.')
      if(u>3)say('No, löytyikö? · Well, any luck?')
      if(u>5.5)say('Ei mitään. Entä sinä? · Nothing. And you?')
      if(u>8)say('Ei mitään. · Nothing.')
      if(u>10.5)say('Huono vuosi. · Bad year.')

      for(const [i,[from]] of TRAILS.entries())for(const [n,[x,z]] of [from,TRAILS[i][1],TRAILS[i][2]].entries())
        for(const j of [0,1,2]){
          const a=j*2.1+n+i*3,px=x+.55*Math.cos(a),pz=z+.55*Math.sin(a)
          chanterelles(base,undefined,px,floor(px,pz),pz,0,a)
        }
      for(const [i,p] of pickers.entries()){
        const m=p.m,secret=watched[i]||u>.5
        // Behind the back in a third of a second, whatever the frame rate.
        p.hide=Math.max(0,Math.min(1,p.hide+(secret?3:-1.5)*dt))
        const picking=!secret&&u<0&&p.leg<3?beat(p.picked,.3,PICK-.2,.7):0
        const basketAt:Spot=p.hide<.5?blend([-.32,.8,-.06],[-.4,.86,.12],p.hide*2):blend([-.4,.86,.12],[-.1,.9,.27],p.hide*2-1)
        const reach=.5+.5*Math.sin(clock*2.6+i),down:Spot=blend([.12,.32,-.6],[-.1,.62,-.42],reach)
        const pointing=watched[i]?p.hide:0,shrug=u>2.6&&u<11.5?.5+.5*Math.sin(u*1.3+i*Math.PI):0
        const right:Spot=pointing?blend([.26,.8,0],[.66,1.38,-.2],pointing):picking?blend([.26,.8,0],down,picking):blend([.26,.8,0],[.38,1.05,-.22],shrug)
        const other=pickers[1-i].m,to=watched[i]&&player?player:u>.5?other:undefined
        cast(i,{...m.figure,bow:.95*picking,hands:{left:basketAt,right},look:to?glance(m,to.x,to.z,.04):[0,-.3]})
        const at=transform(base,m.x,floor(m.x,m.z),m.z,0,m.yaw)
        basket(at,undefined,...basketAt,0,Math.PI/2)
      }
    }
  }
}
