import {beat,glance,Mover,towards,type Scene} from './staging.js'

const GAP=2,STAND=[-4,-2,0,2,4]

/**
 * Five strangers wait with exactly the same gap between each. Anyone who joins
 * the line gets the same gap, and nobody says a word about it.
 */
export const vali:Scene={
  id:'vali',station:'Tikkurila',x:5554,y:19.39,z:-13658,yaw:.4,room:6.6,length:26,
  gate:{fromHour:6,toHour:22},
  build(){
    const line=STAND.map(x=>new Mover(x,0,0)),late=new Mover(-1.2,5,0)
    let joined=false,beside=false,shifted=-9,present=false
    return ({t,dt,player,cast,say})=>{
      const queue=joined?[...line,late]:line
      const inside=!!player&&Math.abs(player.z)<1.5&&Math.abs(player.x)<4.6
      if(inside!==present){present=inside;shifted=t}
      // Everyone keeps their place in the order and corrects their own gap.
      const first=-(queue.length-1)/2*GAP,left=player?queue.filter(m=>m.x<player.x).length:0
      for(const [i,m] of queue.entries()){
        const away=inside?i<left?left-i:i-left+1:0
        const x=inside?player.x+(i<left?-away:away)*GAP:first+i*GAP
        if(t-shifted>.12*away)m.to(Math.max(-6.4,Math.min(6.4,x)),0,.95,dt,0)
        else m.stop(dt)
      }
      if(!joined){
        // The sixth looks at the line from behind, then picks an end and stands too close.
        if(t>7&&!beside)beside=late.to(5.1,1.1,1.2,dt)&&dt>0
        else if(t>12&&beside){if(late.to(5.1,0,1.2,dt,0)){joined=true;shifted=t}}
        else late.stop(dt)
      }
      if(t>13.5)say('Onko tämä jono? · Is this a queue?')
      const asked=beat(t,13.5,17.5,.4),shake=beat(t,15.6,17.6,.25)*.42*Math.sin(t*9)
      if(t>15.6)say('Ei. · No.')
      const settled=inside?beat(t,shifted+1.6,shifted+3.4,.3):0
      for(const [i,m] of line.entries()){
        // One short look at the newcomer, all together. Then the road again.
        const turn=player&&settled?glance(m,player.x,player.z)[0]*settled:0
        cast(i,{...m.figure,look:[turn+shake*(1-settled),0]})
      }
      cast(5,{...late.figure,look:[joined?asked*.9:t<7?0:.5*Math.sin(t*1.4),t<7?-.35:0],
        yaw:!joined&&late.speed<.15&&t>9?towards(late.x,late.z,0,0):late.yaw})
    }
  }
}
