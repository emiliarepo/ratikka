import {ClampToEdgeWrapping,DataTexture,LinearFilter,LinearMipmapLinearFilter,MirroredRepeatWrapping,RGFormat,UnsignedByteType} from 'three'

/** Texels of one pane, a metre and a half wide and one high. */
export const WIDE=1024,HIGH=704
/** A tip that still grows. `kind` counts how often its stem has forked, and `plant` is the stem that it belongs to. */
interface Tip {x:number;y:number;turn:number;curl:number;left:number;kind:0|1|2;plant:number;since:number}
/** Steps from one pair of barbs to the next, on a stem and on a barb. */
const APART=[6,5] as const
const LONGEST=560

/** Ice flowers on one pane: ferns that start in the corners and along the frame, grow all at once, fork at about the angle of a snow crystal and
 * stop where they meet each other. The first number of a texel is how much ice there is, the second how early it froze. */
export function grow(){
  let state=7
  const random=()=>{
    state=(Math.imul(state,1664525)+1013904223)|0
    return (state>>>0)/4294967296
  }
  const owner=new Uint16Array(WIDE*HIGH),ice=new Uint8Array(WIDE*HIGH*2)
  let tips:Tip[]=[],plants=0
  const sow=(x:number,y:number,turn:number,left:number,late=0)=>tips.push({x,y,turn,curl:(random()-.5)*.011,left,kind:0,plant:++plants,since:late+random()*20})
  for(const right of [false,true])for(const top of [false,true])for(let n=0;n<7;n++){
    // The heater under the window keeps the middle clear, and its warm air rises along the pane.
    const share=n/6,along=Math.abs(share-.5)*2,out=along*along*150,up=share<.5,x=up?2:out,y=up?out:2,turn=(up?.42:1.15)+(random()-.5)*.35
    sow(right?WIDE-1-x:x,top?HIGH-1-y:y,Math.atan2((top?-1:1)*Math.sin(turn),(right?-1:1)*Math.cos(turn)),(top?.5:1)*LONGEST*(.45+.55*random())*(1-.45*along))
  }
  for(let n=0;n<60;n++){
    const x=(n+random())/60*WIDE,corner=Math.abs(x/WIDE-.5)*2
    sow(x,1,Math.PI/2+(random()-.5)*.9,(26+150*corner**4)*(.4+random()),40)
    if(random()<.6)sow(x,HIGH-2,-Math.PI/2+(random()-.5)*.9,(12+60*corner**4)*(.4+random()),40)
  }
  for(let n=0;n<34;n++)for(const x of [1,WIDE-2])sow(x,random()*HIGH,(x>1?Math.PI:0)+(random()-.5)*.9,30+random()*85,40)
  const freeze=(x:number,y:number,strong:number,early:number)=>{
    for(let v=Math.floor(y)-1;v<=y+2;v++)for(let u=Math.floor(x)-1;u<=x+2;u++){
      if(u<0||v<0||u>=WIDE||v>=HIGH)continue
      const at=(v*WIDE+u)*2
      ice[at]=Math.max(ice[at]!,strong*Math.max(0,1-Math.hypot(u-x,v-y)/1.8))
      ice[at+1]=Math.max(ice[at+1]!,early)
    }
  }
  for(let clock=0;tips.length;clock++){
    const next:Tip[]=[]
    for(const tip of tips){
      if(clock<tip.since){next.push(tip);continue}
      const {kind,plant}=tip
      tip.turn+=tip.curl+(kind?0:(random()-.5)*.03)
      tip.x+=Math.cos(tip.turn)
      tip.y+=Math.sin(tip.turn)
      const u=Math.round(tip.x),v=Math.round(tip.y),cell=v*WIDE+u,steps=Math.floor(clock-tip.since)
      if(u<0||v<0||u>=WIDE||v>=HIGH||--tip.left<0||owner[cell]&&owner[cell]!==plant)continue
      owner[cell]=plant
      freeze(tip.x,tip.y,[255,190,120][kind]!*(kind?Math.min(1,.45+tip.left/14):1),255*Math.max(0,1-clock/LONGEST))
      next.push(tip)
      if(kind<2&&steps>2&&steps%APART[kind as 0|1]===0)for(const side of [1,-1])next.push({x:tip.x,y:tip.y,turn:tip.turn+side*(kind?.75:.95),curl:kind?0:-side*.007,
        kind:kind+1 as 1|2,plant,since:clock+1,left:Math.min(kind?9:66,tip.left*.42+2)*(.55+random()*.45)})
    }
    tips=next
  }
  return ice
}
let pane:DataTexture|undefined
/** One pane for every window, turned over from each to the next. */
export function flowers(){
  if(pane)return pane
  pane=new DataTexture(grow(),WIDE,HIGH,RGFormat,UnsignedByteType,undefined,MirroredRepeatWrapping,ClampToEdgeWrapping,LinearFilter,LinearMipmapLinearFilter,4)
  pane.name='Ice flowers'
  pane.generateMipmaps=true
  pane.needsUpdate=true
  return pane
}
