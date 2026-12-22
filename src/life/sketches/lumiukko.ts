import {mod} from '../../core/route.js'
import {sides,transform,V} from '../people/kit.js'
import {beat,glance,Mover,towards,type Scene} from './staging.js'

const white=0xf4f8fc,coal=0x202329,wood=0x6b4a30,red=0xc53a36
const PLACES=5,STEP=1.25,place=(n:number)=>-1.5+n*STEP

/**
 * A snowman queues for hot glögi with a briefcase. It only moves while nobody
 * looks. At the front it takes its mug and goes, and the queue closes up.
 */
export const lumiukko:Scene={
  id:'lumiukko',station:'Myyrmäki',x:-5154,y:32.72,z:-10184,yaw:-.6,room:6.4,length:40,
  gate:{seasons:['winter'],fromHour:7,toHour:21},
  build(part){
    const body=part(1,({ball,rod,box})=>{
      ball(white,0,.42,0,.52,.46,.5)
      ball(0xeaf1f8,0,1.06,0,.39,.36,.37)
      ball(white,0,1.56,0,.27,.27,.26)
      for(const y of [.94,1.1,1.25])ball(coal,0,y,-.36+.04*Math.abs(y-1.08),.03,.03,.025)
      for(const s of sides){
        ball(coal,s*.09,1.63,-.235,.026,.028,.022)
        rod(wood,new V(s*.33,1.14,-.02),new V(s*.62,.83,-.1),.022,.015)
        for(const k of sides)rod(wood,new V(s*.6,.85,-.1),new V(s*.67+k*.03,.76,-.13+k*.04),.009)
      }
      for(let i=-2;i<=2;i++)ball(coal,i*.045,1.47+.014*i*i,-.245,.015,.015,.014)
      rod(0xee7a22,new V(0,1.56,-.24),new V(0,1.545,-.46),.036,.006)
      // A bowler for the office.
      rod(coal,new V(0,1.77,0),new V(0,1.79,0),.25,.25,14)
      ball(coal,0,1.8,0,.17,.16,.17)
      box(red,0,1.34,0,.44,.09,.44,0,.2)
      box(red,.12,1.17,-.35,.1,.3,.05,-.2)
    })
    const briefcase=part(1,({box,rod})=>{
      box(0x5a3423,0,-.17,0,.4,.28,.11)
      box(0xcaa25c,0,-.08,-.06,.05,.04,.015)
      rod(0x3d2418,new V(-.07,-.02,0),new V(.07,-.02,0),.012)
    })
    const stall=part(1,({box,rod})=>{
      box(0x8a5a35,0,.45,0,1.5,.9,.6)
      box(0xb98553,0,.92,0,1.66,.05,.74)
      for(const s of sides)rod(wood,new V(s*.74,.9,.24),new V(s*.74,2.2,.24),.03)
      box(red,0,2.22,.02,1.75,.06,.86,.12)
      box(white,0,2.29,.02,1.7,.07,.82,.12)
      rod(0x9ba3a8,new V(-.3,.94,0),new V(-.3,1.2,0),.17,.17,12)
      box(0xf6ead0,.3,.67,-.31,.62,.3,.02)
      // A mug, a mug and one more mug.
      for(let i=0;i<3;i++)rod(red,new V(.12+i*.17,.95,-.1),new V(.12+i*.17,1.05,-.1),.038,.045)
    })
    const mug=part(2,({rod})=>rod(red,new V(0,-.05,0),new V(0,.05,0),.038,.045))
    const steam=part(6,({ball})=>ball(0xe9eef2,0,0,0,.05,.08,.05),'glass')
    const people=[0,1,2,3].map(n=>new Mover(place(n),0,Math.PI/2))
    let at=PLACES-1,unseen=0,served=0,gone=false
    return ({t,dt,clock,base,player,floor,seen,cast,say})=>{
      const x=gone?3.4:place(at),z=gone?-3.6:0
      const next=gone?null:at>0?{x:place(at-1),z:0}:{x:3.4,z:-3.6}
      // Both the place it leaves and the place it takes must be out of sight.
      const hidden=!!next&&t>1&&!seen(x,z)&&!seen(next.x,next.z)
      unseen=hidden?unseen+dt:0
      if(next&&unseen>1.1&&(at>0||t-served>5)){
        unseen=0
        if(at>0){
          // The two swap places at once, so nobody is caught halfway.
          at--
          people[at].x=place(at+1)
          if(at===0)served=t
        }else gone=true
      }
      // People take the places the snowman has not.
      const order=[0,1,2,3,4].filter(n=>gone||n!==at)
      for(const [i,m] of people.entries())if(m.to(place(order[i]),0,.9,dt,Math.PI/2))m.stop(dt)
      const yaw=gone?towards(3.4,-3.6,6,-8):Math.PI/2
      const y=floor(x,z),me=transform(base,x,y,z,0,yaw,0,gone?.93:1,gone?.93:1,gone?.93:1)
      body(me)
      briefcase(me,undefined,-.67,.76,-.13)
      stall(base,undefined,-3,floor(-3,0),0,0,-Math.PI/2)
      const hot=gone||at===0&&t-served>2
      if(hot)mug(me,undefined,.66,.83,-.13)
      const pot=transform(base,-3,floor(-3,0)+1.22,-.3)
      for(let i=0;i<3;i++){
        const f=mod(clock*.4+i/3,1)
        steam(pot,undefined,.05*Math.sin(clock+i*2),f*.6,0,0,0,0,.6+f,.6+f,.6+f)
        if(hot)steam(me,undefined,.66,.92+f*.3,-.13,0,0,0,.4+f*.5,.4+f*.5,.4+f*.5)
      }
      const moved=PLACES-1-at
      if(moved>=1)say('Eikö tuo ollut äsken kauempana? · Was that not further back just now?')
      if(moved>=2)say('Ei kai. · Surely not.')
      if(!gone&&at===0&&t-served>2)say('Yksi glögi. Kuumana? · One glögi. Hot?')
      if(gone)say('Kiitos käynnistä. · Thank you for coming.')
      cast(9,{x:-3.85,z:.05,yaw:-Math.PI/2,pose:'stand',hands:{right:hot?[.2,1.02,-.3]:[.28,1.02+.03*Math.sin(clock*2),-.42]},look:[0,-.15]})
      for(const [i,m] of people.entries()){
        // The one behind it has doubts. The others mind their own business.
        const suspicious=!gone&&moved>0&&i===Math.min(at,3)
        const greet=player?beat(4-Math.hypot(player.x-m.x,player.z-m.z),0,9,1.2):0
        const look=suspicious?glance(m,x,z,.06*Math.sin(clock*5)):player&&greet?glance(m,player.x,player.z):undefined
        cast(i,{...m.figure,look:look??[.12*Math.sin(clock*.6+i*2),0]})
      }
    }
  }
}
