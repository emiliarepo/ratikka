import {mod} from '../core/route.js'
import {sides,transform,V} from '../life/kit.js'
import {beat,blend,glance,Mover,towards,type Scene} from './staging.js'

const steel=0xb9c3ca
// Where the ground ends and the sea begins, straight behind the scene.
const SHORE=4,SEA=-.13

/** A swimmer swears that the water is lovely. Everything about them disagrees. */
export const avanto:Scene={
  id:'avanto',station:'Rastila',x:9379.2,y:.35,z:-4178.8,yaw:-2.356,room:3.7,length:44,
  gate:{fromHour:8,toHour:21},
  build(part){
    // Handrails that lead down to the water. In winter they end at the ice hole.
    const rails=part(1,({rod,box})=>{
      for(const s of sides){
        rod(steel,new V(s*.45,0,-.5),new V(s*.45,1,-.5),.024)
        rod(steel,new V(s*.45,1,-.5),new V(s*.45,.72,.7),.024)
        rod(steel,new V(s*.45,.72,.7),new V(s*.45,-.3,.7),.024)
      }
      for(let i=0;i<4;i++)box(0x2f7f83,0,.02,-.8-i*.33,.8,.03,.3)
    })
    // Dark water with a sawn edge, and the blocks that came out of it.
    const hole=part(1,({box})=>{
      box(0x0d2329,0,.02,0,1.7,.02,1.9)
      for(const s of sides){
        box(0xdceef4,s*.89,.035,0,.1,.05,2)
        box(0xdceef4,0,.035,s*.97,1.7,.05,.1)
      }
      for(let i=0;i<4;i++)box(i%2?0xb9dbe6:0xcfe8ef,1.35+.04*Math.sin(i*5),.13,-.75+.5*i,.55,.2,.4,0,.12*Math.sin(i*7))
    },'paint')
    const flask=part(1,({rod})=>{
      rod(0x2d6a4f,new V(0,-.13,0),new V(0,.12,0),.045)
      rod(steel,new V(0,.12,0),new V(0,.17,0),.036)
    })
    const cup=part(1,({rod})=>rod(steel,new V(0,-.04,0),new V(0,.04,0),.032,.04))
    const drop=part(14,({ball})=>ball(0x8a5a2b,0,0,0,.016,.016,.016))
    const towel=part(1,({box})=>{
      box(0xe8c34a,0,.02,0,.62,.035,.4,0,.3)
      box(0xf4e6b2,.06,.05,.02,.4,.035,.3,0,-.4)
      box(0xe8c34a,-.12,.08,-.04,.25,.03,.22,.1,.9)
    })
    const swimmer=new Mover(0,1.6,0),friend=new Mover(.2,-2.1,Math.PI)
    let fell:number|undefined
    return ({t,dt,clock,base,player,floor,season,cast,say})=>{
      const cold=season==='winter'?1:season==='summer'?.6:.85
      if(t>1.5)swimmer.to(-.15,-.7,.85,dt)
      if(t>5)swimmer.stop(dt)
      // The friend goes to see for themselves, and comes back wiser.
      const testing=t>24&&t<36
      if(testing){
        if(friend.x>-1.05&&friend.z<-.4)friend.to(-1.05,-.6,1.3,dt)
        else if(friend.to(0,SHORE-.75,1.3,dt))friend.face(Math.PI,dt)
      }else{
        // Rather faster on the way back, round the swimmer.
        const wide=friend.z>-.7,back=t>=36&&!friend.to(wide?-1.1:.2,wide?-.75:-2.1,1.6,dt)
        if(!back){friend.stop(dt);friend.face(towards(friend.x,friend.z,swimmer.x,swimmer.z),dt)}
      }
      const close=player?beat(3.6-Math.hypot(player.x-swimmer.x,player.z-swimmer.z),0,9,.8):0
      if(t>6)swimmer.face(close>.5&&player?towards(swimmer.x,swimmer.z,player.x,player.z):towards(swimmer.x,swimmer.z,friend.x,friend.z),dt,2)
      if(t>6)say('Ei se kylmää ole. · It isn’t cold.')
      if(close>.5)say('Tule sinäkin! · You should try it!')
      if(t>12)say('Ihan lämmintä. · Quite warm, really.')
      if(t>19)say('Kun on kerran kastunut. · Once you are in.')
      if(t>38.5)say('On se kylmää. · It is cold.')
      if(t>41)say('No on. · Well. Yes.')
      const shiver=cold*(.014+.012*beat(t,9,60,6)),shake=Math.sin(clock*41)*shiver,rattle=Math.sin(clock*53+1)*shiver
      const holds=t>9.5,mug=blend([.16,1.12,-.3],[.05,1.36,-.24],beat(t,16,18.5,.7))
      const hand=[mug[0]+shake*2.4,mug[1]+rattle*2.4,mug[2]] as const
      cast(0,{...swimmer.figure,x:swimmer.x+shake,z:swimmer.z+rattle*.6,robe:true,yaw:swimmer.yaw+shake*1.5,
        hands:{left:[-.12+shake,1.08+rattle,-.2],right:holds?hand:[.12-shake,1.12-rattle,-.2]},
        look:[shake*3,t>41?-.2:.05+rattle*2]})
      const giving=beat(t,8,10.4,.7),touch=beat(t,30.5,35,.5)
      const flaskAt=blend([-.16,1.02,-.26],[-.05,1.12,-.42],giving)
      cast(1,{...friend.figure,bow:.85*touch,
        hands:{left:flaskAt,right:touch?blend([.2,.95,-.1],[.2,.55,-.6],touch):giving?blend([.2,.95,-.1],[.1,1.14,-.5],giving):undefined},
        look:t>20&&t<24?glance(friend,0,3):t>38.5?[.25*Math.sin(clock*8)*beat(t,38.5,40.5),-.05]:[0,.02]})
      const hers=transform(base,friend.x,floor(friend.x,friend.z),friend.z,0,friend.yaw)
      flask(hers,undefined,...flaskAt)
      const his=transform(base,swimmer.x,floor(swimmer.x,swimmer.z),swimmer.z,0,swimmer.yaw)
      if(holds){
        cup(his,undefined,hand[0],hand[1]+.05,hand[2],rattle*9,0,shake*9)
        // The tea leaves faster than anybody could drink it.
        for(let i=0;i<12;i++){
          const f=mod(clock*1.7+i*.31,1),a=i*2.4
          if(t<34)drop(his,undefined,hand[0]+Math.cos(a)*.22*f,hand[1]+.1+.45*f-1.9*f*f,hand[2]+Math.sin(a)*.22*f)
        }
      }
      if(t>14.5)fell??=t
      const f=fell===undefined?0:Math.min(1,(t-fell)/.55)
      towel(his,undefined,-.32,1.02*(1-f*f)+.01,.05,0,0,(1-f)*1.4)
      rails(base,undefined,0,floor(0,SHORE-.8),SHORE-.6)
      if(season==='winter')hole(base,undefined,0,SEA,SHORE+1.1)
    }
  }
}
