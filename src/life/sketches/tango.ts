import {smooth,TAU} from '../../core/route.js'
import {beat,blend,glance,Mover,type Scene,type Spot} from './staging.js'

const DANCE=[11,31] as const,PLACES=[[-2.3,.8,-.35],[2.3,.8,.35]] as const
const HANG:readonly [Spot,Spot]=[[-.26,.8,0],[.26,.8,0]]

/** Two strangers in headphones dance a tango and go back to waiting. */
export const tango:Scene={
  id:'tango',station:'Pukinmäki',x:2636,y:10.59,z:-8108,yaw:.4,room:5.2,length:48,
  gate:{fromHour:15,toHour:23},
  build(part){
    const bag=part(2,({box,tube})=>{
      box(0xf0c23a,0,.17,0,.32,.34,.16)
      box(0xffffff,0,.19,-.082,.2,.08,.004)
      for(const z of [-.05,.05])tube(0xd4a52a,0,.34,z,.08,.008,10)
    })
    const pair=PLACES.map(([x,z,yaw])=>new Mover(x,z,yaw))
    let asked:number|undefined
    return ({t,dt,clock,base,player,floor,cast,say})=>{
      const [from,to]=DANCE,dancing=t>=from&&t<to
      const near=player?pair.findIndex(m=>Math.hypot(player.x-m.x,player.z-m.z)<2):-1
      if(dancing){
        const u=(t-from)/(to-from),a=TAU*smooth(u),turn=2*TAU*smooth(u)
        const cx=2*Math.sin(a),cz=1.1*Math.sin(2*a),apart=.475-.225*beat(t,from,to,1.2)
        const c=Math.cos(turn),s=Math.sin(turn)
        for(const [i,m] of pair.entries()){
          const k=i?1:-1,x=cx+k*apart*c,z=cz-k*apart*s
          m.speed=dt?Math.min(1.4,Math.hypot(x-m.x,z-m.z)/dt):0
          m.x=x;m.z=z;m.yaw=turn+k*Math.PI/2
        }
        if(player&&Math.hypot(player.x-cx,player.z-cz)<1.7)say('Anteeksi, käännös. · Excuse us, turning.')
      }else for(const [i,m] of pair.entries()){
        const [x,z,yaw]=PLACES[i],k=i?1:-1
        if(t>5.5&&t<from){if(m.to(k*.475,0,.75,dt))m.face(k*Math.PI/2,dt)}
        else if(t>=to+2.6){if(m.to(x,z,.75,dt)){m.stop(dt);m.face(yaw,dt)}}
        else m.stop(dt)
      }
      if(t>to+6.2)say('Kiitos tanssista. · Thank you for the dance.')
      if(t>to+9)say('Kiitos. Mitä sinä kuuntelit? · Thank you. What were you listening to?')
      if(t>to+12)say('Merisäätä. · The shipping forecast.')
      if(t>to+15&&near>=0&&asked===undefined){asked=t;say('Saanko luvan? · May I have this dance?')}

      const hold=beat(t,from-.2,to+.2,1),bow=Math.max(beat(t,from-2,from-.3),beat(t,to+.6,to+2.4)),dip=beat(t,to-3.4,to-1.2,.7)
      for(const [i,m] of pair.entries()){
        const gap=Math.hypot(pair[1].x-pair[0].x,pair[1].z-pair[0].z)
        // The first leads. Joined hands meet at one point between the two.
        const left:Spot=i?[-.2,1.36,.05-gap]:[-.42,1.38,-gap/2],right:Spot=i?[.42,1.38,-gap/2]:[-.02,1.12,-gap+.02]
        const invite=asked!==undefined&&i===near?beat(t,asked,1e9,.7):0
        const other=pair[1-i],met=Math.max(beat(t,2.4,from-2.2),beat(t,to+6,to+14.5))
        const face=glance(m,other.x,other.z),listening=.07*Math.sin(clock*(i?2.1:3.4))
        cast(i,{...m.figure,wears:'headphones',bow:.5*bow+dip*(i?-.42:.3)+.35*invite,
          look:invite&&player?glance(m,player.x,player.z,.1):[hold?0:face[0]*met,(1-hold)*listening],
          hands:{left:blend(HANG[0],left,hold),right:invite?blend(HANG[1],[.12,1.02,-.55],invite):blend(HANG[1],right,hold)}})
        const [x,z,yaw]=PLACES[i],k=i?1:-1
        bag(base,undefined,x+k*.45,floor(x+k*.45,z),z,0,yaw)
      }
    }
  }
}
