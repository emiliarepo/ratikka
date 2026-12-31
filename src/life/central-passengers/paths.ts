import {lobbies,lobby,westWays} from '../../town/landmarks/asema/hall-plan.js'

/** Metres in the frame of the station, `u` across the tracks and `v` along them. Trains leave towards smaller `v`. */
export interface Spot {u:number;v:number}
export interface Curve {length:number;at(distance:number):Spot & {yaw:number}}

const turn=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))

/** A walk through these points that rounds every corner. */
export function curve(points:readonly Spot[],radius=1.1):Curve{
  const line:Spot[]=[points[0]]
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],c=points[i+1]
    if(!c){line.push(b);break}
    const back=Math.hypot(a.u-b.u,a.v-b.v),on=Math.hypot(c.u-b.u,c.v-b.v)
    if(back<.01||on<.01)continue
    const r=Math.min(radius,back/2,on/2)
    const from={u:b.u+(a.u-b.u)*r/back,v:b.v+(a.v-b.v)*r/back},to={u:b.u+(c.u-b.u)*r/on,v:b.v+(c.v-b.v)*r/on}
    for(let k=0;k<=6;k++){
      const t=k/6,p=(1-t)**2,q=2*t*(1-t),w=t*t
      line.push({u:p*from.u+q*b.u+w*to.u,v:p*from.v+q*b.v+w*to.v})
    }
  }
  const legs:{from:Spot;du:number;dv:number;start:number;end:number;yaw:number}[]=[]
  let length=0
  for(let i=1;i<line.length;i++){
    const from=line[i-1],du=line[i].u-from.u,dv=line[i].v-from.v,n=Math.hypot(du,dv)
    if(n<1e-6)continue
    legs.push({from,du:du/n,dv:dv/n,start:length,end:length+=n,yaw:Math.atan2(-du,-dv)})
  }
  return {length,at(distance){
    const d=Math.max(0,Math.min(length,distance))
    let low=0,high=legs.length-1
    while(low<high){
      const mid=(low+high)>>1
      if(legs[mid].end<d)low=mid+1
      else high=mid
    }
    const {from,du,dv,start,yaw}=legs[low]
    return {u:from.u+du*(d-start),v:from.v+dv*(d-start),yaw}
  }}
}

export const towards=(yaw:number,target:number,most:number)=>yaw+turn(target-yaw)*most

/** Step aside for the player in time, or stop. Nobody jumps. */
export function yieldTo(p:{aside:number;way:number},at:Spot&{yaw:number},walker:Spot|null,dt:number,clear:(u:number,v:number)=>boolean){
  let wish=0,stop=false
  if(walker){
    const du=walker.u-at.u,dv=walker.v-at.v,cos=Math.cos(at.yaw),sin=Math.sin(at.yaw)
    const ahead=-(du*sin+dv*cos),right=du*cos-dv*sin
    if(ahead>-.6&&ahead<3.2&&Math.abs(right)<1.05){
      p.way||=right>0?-1:1
      const fits=(way:number)=>clear(at.u+cos*way*.9,at.v-sin*way*.9)
      if(!fits(p.way)&&fits(-p.way))p.way*=-1
      if(fits(p.way))wish=Math.max(-1.1,Math.min(1.1,right+p.way*.95))
      stop=ahead>0&&ahead<1&&Math.abs(right-p.aside)<.6
    }else if(!p.aside)p.way=0
  }
  p.aside+=Math.max(-1.3*dt,Math.min(1.3*dt,wish-p.aside))
  return stop
}

/** Where people enter and leave the picture: down the stairs to the Metro, and in the hallway of the west wing, by the toilets. */
export type Entry='metro'|'passage'
/** The place before the stairs where people turn, and the end of the way under the ground. */
export const STAIRS={head:-13.5,foot:-4.52,end:-4.3} as const

/** People keep to the right, so those on their way out to the trains use the eastern doors of a lobby. */
const doorOf=(gate:number,out:boolean,wide:(half:number)=>number)=>lobbies[gate]+(out?2.5:-2.5)+wide(.6)
/** From an entry to a place in the long hall. The kiosks and benches stand beside these ways. */
export function wayIn(entry:Entry,out:boolean,wide:(half:number)=>number):Spot[]{
  if(entry==='passage'){
    // Out through the northern doorway of the long hall, where people keep to the right as well.
    const u=-92.68+(out?.7:-.7)+wide(.2),v=westWays[0]+(out?.55:-.5)+wide(.35),room=-112.1+(out?.5:-.5)+wide(.25)
    return [{u:-98.4+wide(.5),v:-106.6},{u:-98.4,v:room},{u,v:room},{u,v},{u:-79.4+wide(.8),v}]
  }
  const stair=-47.5+(out?.85:-.85)+wide(.45),u=-47.5+(out?1.9:-1.9)+wide(1.7)
  return [{u:stair,v:STAIRS.end},{u:stair,v:STAIRS.head-1.6},{u,v:-19},{u,v:-46.4+wide(1.5)}]
}
/** On through the glass doors to the head of the platforms. */
export function wayThrough(from:Spot,gate:number,out:boolean,wide:(half:number)=>number):Spot[]{
  const door=doorOf(gate,out,wide)
  return [{u:door,v:from.v},{u:door,v:lobby.front-2}]
}

/**
 * The way from an entry through the halls and over the platforms to a lane beside track `track`.
 * People keep to different sides on the way out and back.
 */
export function wayOut(track:number,lane:number,gate:number,out:boolean,wide:(half:number)=>number,entry:Entry):Spot[]{
  const points=wayIn(entry,out,wide)
  points.push(...wayThrough(points[points.length-1],gate,out,wide))
  const door=points[points.length-1].u
  const cross=(from:number,to:number,v:number)=>points.push({u:from,v},{u:to,v})
  const head=(out?-70.6:-62.1)+wide(.55)
  if(track>=4&&track<=11){
    cross(door,lane,head)
    return points
  }
  // The outer tracks end further north. Their platforms join those of tracks 4 and 11.
  const east=track<4
  const side=east?(out?-17.9:-17.1)+wide(.2):(out?-81.1:-77.9)+wide(.22)
  const far=(east?(out?-250.6:-245.4):(out?-204.8:-202.2))+wide(.35)
  cross(door,side,head)
  if(track!==3)cross(side,lane,far)
  else points.push({u:side,v:-236},{u:lane,v:-246})
  return points
}
export const gates=lobbies.length
/** The nearest doors most often, and now and then others. */
export function gateFor(track:number,pick:number){
  const near=track<5?2:track<9?1:0
  return pick<.6?near:pick<.8?Math.min(gates-1,near+1):Math.max(0,near-1)
}
