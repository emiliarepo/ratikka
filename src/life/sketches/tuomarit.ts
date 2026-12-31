import {transform} from '../people/kit.js'
import {bird} from './props.js'
import {beat,glance,type Scene} from './staging.js'

type Score=readonly [number,number,number]
const SEATS=[-1.25,0,1.25],START=4,ROUND=10
const scores:readonly Score[]=[[9,9,2],[9,8,2],[10,10,10]]
// Segments from the top, clockwise, with the middle one last.
const digits=[63,6,91,79,102,109,125,7,127,111]
const segments=[[0,.1,0],[.05,.05,1],[.05,-.05,1],[0,-.1,0],[-.05,-.05,1],[-.05,.05,1],[0,0,0]] as const

/** Three judges score the landings of one pigeon, and of anyone else who comes by. */
export const tuomarit:Scene={
  id:'tuomarit',station:'Aviapolis',x:746.1,y:47.12,z:-15096.7,yaw:-.7,room:5.4,length:38,
  gate:{fromHour:8,toHour:21},
  build(part){
    const chair=part(3,({box})=>{
      box(0x2f5d73,0,.43,.04,.44,.03,.42)
      box(0x2f5d73,0,.72,.27,.44,.3,.03,-.12)
      for(const x of [-.19,.19])for(const z of [-.14,.22])box(0xa8b0b5,x,.21,z,.025,.42,.025)
    })
    const card=part(3,({box})=>box(0xfbfaf4,0,0,0,.36,.32,.012))
    const ink=part(48,({box})=>box(0x1d2229,0,0,0,1,1,.006))
    const draw=bird(part,'pigeon',1.15)
    let watched=0,fastest=0,shown:{at:number;score:Score}|undefined,spent=false
    return ({t,dt,clock,base,player,floor,cast,say})=>{
      const round=Math.min(2,Math.max(0,Math.floor((t-START)/ROUND))),u=t<START?0:Math.min(ROUND,t-START-round*ROUND)
      const walks=round===2
      // One lap over the grass and down again. On the last try it simply walks.
      const lap=walks||u<2?0:Math.min(1,(u-2)/3),a=lap*Math.PI*2,air=Math.sin(Math.PI*lap)
      const stroll=walks?-1.3*beat(u,1.5,99,4):0
      const x=2*Math.sin(a)+stroll,z=-2.6+1.7*(1-Math.cos(a))-.7,h=1.9*Math.max(0,air)**.7
      const flying=lap>0&&lap<1
      const peck=flying||walks&&u>1.5&&u<5.5?0:Math.max(0,Math.sin(clock*2.1)-.7)*3.3
      draw(base,x,floor(x,z)+h,z,flying?-Math.PI/2-a:walks?Math.PI/2:Math.PI,{fly:flying?1:0,peck,walk:walks&&u>1.5&&u<5.5?clock:undefined,clock})

      const here=!!player&&player.z<.8&&Math.hypot(player.x,player.z+2)<4.2
      if(!here){watched=fastest=0;spent=false}
      else{watched+=dt;fastest=Math.max(fastest,player.speed)}
      // The last score stays up for everybody to see.
      const own=beat(u,6.4,walks?99:9.2,.35)
      if(watched>1.6&&!spent&&(own===0||walks&&u>9)){
        spent=true
        shown={at:t,score:fastest>3.4?[4,3,2]:fastest>.7?[8,7,2]:[5,5,2]}
        say(fastest>3.4?'Tyyli ennen vauhtia. · Style before speed.':
          fastest>.7?'Siistiä astelua. · Tidy footwork.':'Odotamme yhä suoritusta. · We are still waiting for the performance.')
      }
      const guest=shown?beat(t,shown.at,shown.at+3.4,.35):0
      const up=Math.max(own*(t>START?1:0),guest),score=guest>0?shown!.score:scores[round]
      if(t>START+6.6)say('Yhdeksän. Yhdeksän. Kaksi. · Nine. Nine. Two.')
      if(t>START+ROUND+7.4)say('Jalat olivat erillään. · The feet were apart.')
      if(t>START+2*ROUND+7.4)say('Täydellistä. · Perfect.')
      for(const [i,sx] of SEATS.entries()){
        const y=floor(sx,1.7),late=i===0?beat(up,.55,9,.45):up
        const cy=.86+.8*late,cz=-.42+.14*late,tilt=-1.15*(1-late)
        chair(base,undefined,sx,y,1.7)
        cast(i,{x:sx,z:1.7,yaw:0,pose:'sit',hands:{left:[-.17,cy-.08,cz+.02],right:[.17,cy-.08,cz+.02]},
          look:guest&&player?glance({x:sx,z:1.7,yaw:0},player.x,player.z):[glance({x:sx,z:1.7,yaw:0},x,z)[0],.12*air-.1]})
        const at=transform(base,sx,y+cy,1.7+cz,tilt)
        card(at)
        // Read from the front, so left and right change places. The strict one is last.
        const text=String(score[2-i])
        for(const [n,c] of [...text].entries()){
          const middle=text.length>1?.075-.15*n:0
          for(const [k,[dx,dy,upright]] of segments.entries())
            if(digits[+c]>>k&1)ink(at,undefined,middle-dx,dy,-.01,0,0,0,upright?.02:.09,upright?.09:.02,1)
        }
      }
    }
  }
}
