import {angle} from '../../core/route.js'
import {sides,transform,V} from '../people/kit.js'
import {beat,glance,Mover,towards,type Scene} from './staging.js'

const MAT=[-2.9,2.2] as const
const ROUTE=[[-2.6,-2.6],[2.6,-3],[2.4,.4]] as const

/** A robot mower goes for a walk along the path. Its owner follows, too proud to run. */
export const leikkuri:Scene={
  id:'leikkuri',station:'Leinelä',x:5203.5,y:41.88,z:-17231.9,yaw:-.39,room:4.4,length:34,
  gate:{seasons:['spring','summer','autumn'],fromHour:9,toHour:19},
  build(part){
    const shell=part(1,({ball,rod,box})=>{
      // A pennant, from the last time it got away.
      rod(0xe8eaec,new V(0,.2,.26),new V(0,1.15,.34),.008)
      for(let i=0;i<4;i++)box(0xf7d23e,0,1.08-.005*i,.4+.07*i,.012,.16-.036*i,.07)
      ball(0xe2702c,0,.16,.02,.27,.12,.36)
      ball(0x3a4349,0,.215,.06,.17,.075,.22)
      box(0x20262b,0,.09,-.3,.36,.08,.1)
      for(const s of sides){
        rod(0x1d2125,new V(s*.22,.12,.18),new V(s*.3,.12,.18),.12,.12,12)
        rod(0x1d2125,new V(s*.14,.05,-.26),new V(s*.18,.05,-.26),.05,.05,8)
      }
    })
    const lamp=part(1,({ball})=>ball(0x7dff9b,0,.285,.12,.018,.012,.018),'lamp')
    const station=part(1,({box})=>{
      box(0x4a5358,0,.02,0,.75,.03,.95)
      box(0xe2702c,0,.2,.45,.42,.36,.1)
    })
    const mower=new Mover(MAT[0],MAT[1],-Math.PI/2),owner=new Mover(MAT[0]+1.3,MAT[1]+.4,Math.PI/2)
    let leg=0,blocked=0,met:number|undefined,home:number|undefined
    return ({t,dt,clock,base,player,floor,cast,say})=>{
      const ahead=player&&home===undefined?Math.hypot(player.x-mower.x,player.z-mower.z):9
      const facing=player?Math.abs(angle(mower.yaw,towards(mower.x,mower.z,player.x,player.z)))<1.1:false
      const stopped=ahead<.6||ahead<1.35&&facing
      if(stopped&&t>1.2){
        mower.stop(dt)
        blocked+=dt
        // It thinks, gives up and turns for home. Until then it waits politely.
        if(blocked>1.5&&leg<ROUTE.length){leg=ROUTE.length;met=t}
        if(blocked>1.5)mower.face(towards(mower.x,mower.z,...MAT),dt,1.4)
      }else if(t>1.2&&home===undefined){
        blocked=0
        const [x,z]=ROUTE[leg]??MAT,want=towards(mower.x,mower.z,x,z)
        if(Math.abs(angle(mower.yaw,want))>.3&&Math.hypot(x-mower.x,z-mower.z)>.1){mower.stop(dt);mower.face(want,dt,1.4)}
        else if(mower.to(x,z,.75,dt)&&dt){if(leg<ROUTE.length)leg++;else home=t}
      }else mower.stop(dt)
      const gap=Math.hypot(mower.x-owner.x,mower.z-owner.z)
      if(gap>1.75)owner.to(mower.x,mower.z,1.1,dt)
      else{owner.stop(dt);owner.face(towards(owner.x,owner.z,mower.x,mower.z),dt,2)}
      const thanks=met===undefined?0:beat(t,met,met+3)
      if(t>6)say('Se vain ulkoilee. · It is only getting some air.')
      if(met!==undefined)say('Kiitos. Viimeksi se pääsi Tikkurilaan. · Thank you. Last time it got as far as Tikkurila.')
      if(home!==undefined&&t>home+1.5)say('No niin. Huomenna uudestaan. · Right. Same again tomorrow.')
      const at=transform(base,mower.x,floor(mower.x,mower.z),mower.z,0,mower.yaw)
      shell(at)
      if(Math.sin(clock*(stopped?9:3))>0)lamp(at)
      station(base,undefined,MAT[0],floor(...MAT),MAT[1])
      const nod=home===undefined?0:beat(t,home+1,home+3)
      // Hands behind the back, as on any walk.
      cast(0,{...owner.figure,hands:{left:[-.05,.98,.22],right:[.05,.94,.22]},
        look:thanks&&player?[glance(owner,player.x,player.z)[0]*thanks,-.3*thanks*Math.max(0,Math.sin((t-met!)*3))]:[0,-.28-.2*nod]})
    }
  }
}
