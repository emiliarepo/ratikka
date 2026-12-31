import {isIsland,shelterBack,sheltered} from '../../town/stops/footprint.js'

/** Where the camera of a year stands, and which way it looks. */
export interface Stand {x:number;y:number;z:number;yaw:number;pitch:number;fov:number;score:number;stop:Stop}
export interface Tree {x:number;z:number;height:number;/** Whether it sheds its leaves. */sheds:boolean}
/** A stop: its middle at the edge of the platform, and the way that its trams go. */
export interface Stop {origin:{x:number;y:number;z:number;tx:number;tz:number};sign:{width?:number;side?:number;code?:string}}
interface Sights {
  stops:Iterable<Stop>
  tracks:Iterable<{nearest(x:number,z:number):{distance:number}}>
  trees:readonly Tree[]
  /** The ground at a place. */
  floor(x:number,z:number,y:number):number
  /** How many posts and trunks stand in the way between two places. */
  crossed(a:{x:number;y:number;z:number},b:{x:number;y:number;z:number}):number
}
/** Metres that the stop may be away from the player, from the back of the shelter to somebody who sits in it, and along the bench, where the display of the next departures hangs behind the eye. The eyes are `HIGH` above the ground. */
const REACH=420,LEAN=.6,ALONG=-1.25
export const HIGH=1.2
/** No track may be nearer than this, in metres from its middle. A tram would run through the eye. */
const CLEAR=2.4
/** The eye looks at the rails this many metres up the line, so that a tram stands in front of it and the street behind. */
const AHEAD=11
const FOV=48,PITCH=.075
/** Which part of its width the picture has on each side of the middle, as a slope. */
const HALF=.75

/** The view from the bench of a stop: towards the trams that come in, as the poster of a shelter stands at the other end. Of all stops near the player
 * the one with the most trees behind its rails, a shelter before a mere post, and always the same one from the same place. */
export function choose(from:{x:number;z:number},{stops,tracks,trees,floor,crossed}:Sights):Stand|undefined{
  const near=trees.filter(t=>t.height>4&&Math.hypot(t.x-from.x,t.z-from.z)<REACH+110),lines=[...tracks]
  let best:Stand|undefined
  for(const stop of stops){
    const {origin:{x,y,z,tx,tz},sign:{width=3.8,side=1,code}}=stop
    const away=Math.hypot(x-from.x,z-from.z)
    if(away>REACH||isIsland(code))continue
    const depth=side*Math.max(1.15,shelterBack(width)-LEAN),eye={x:x+tx*ALONG-tz*depth,y:0,z:z+tz*ALONG+tx*depth}
    if(lines.some(line=>line.nearest(eye.x,eye.z).distance<CLEAR))continue
    eye.y=floor(eye.x,eye.z,y+.3)+HIGH
    const rails=-side*1.35,dx=x-tx*AHEAD-tz*rails-eye.x,dz=z-tz*AHEAD+tx*rails-eye.z,l=Math.hypot(dx,dz),fx=dx/l,fz=dz/l
    let seen=0
    for(const {x,z,height,sheds} of near){
      const u=x-eye.x,v=z-eye.z,along=u*fx+v*fz
      if(along>5&&along<110&&Math.abs(v*fx-u*fz)<along*HALF)seen+=(sheds?1:.15)*Math.min(1,height/11)/(1+along/38)
    }
    const score=(.3+Math.min(8,seen))*(sheltered(width)?1:.5)*(crossed(eye,{x:eye.x+fx*9,y:eye.y,z:eye.z+fz*9})?.6:1)/(1+away/900)
    if(!best||score>best.score)best={...eye,yaw:Math.atan2(fx,-fz),pitch:PITCH,fov:FOV,score,stop}
  }
  return best
}
