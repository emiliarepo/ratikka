import type {Pose} from '../../core/route.js'

/** Where the camera of a year stands, and which way it looks. */
export interface Stand {x:number;y:number;z:number;yaw:number;pitch:number;fov:number;score:number}
export interface Tree {x:number;z:number;height:number;/** Whether it sheds its leaves. */sheds:boolean}
interface Line {length:number;stops:readonly {s:number}[];pose(s:number,lateral?:number):Pose;nearest(x:number,z:number):{distance:number}}
interface Sights {
  lines:Iterable<Line>
  trees:readonly Tree[]
  /** The ground at a place, if somebody could stand there. */
  floor(x:number,z:number,y:number):number|undefined
  /** How many posts and trunks stand in the way between two places. */
  crossed(a:{x:number;y:number;z:number},b:{x:number;y:number;z:number}):number
}
/** Metres that it may be away from the player, between two places that are tried, beside the track, above the ground, and to what it looks at. */
const REACH=420,EACH=9,ASIDE=[4.8,5.8,7],HIGH=1.75,AHEAD=46
/** No track may be nearer than this, in metres from its middle. A tram beside the eye would fill the picture. */
const CLEAR=4.6
const FOV=46
/** How far the picture looks up, for the crowns to fill it, and which part of its width is left of the middle. */
const PITCH=.085,HALF=.62

/** The view of an avenue beside its track: trees on both sides near and far, all rails in the picture, and a stop ahead. Always the same one from the same place. */
export function choose(from:{x:number;z:number},{lines,trees,floor,crossed}:Sights):Stand|undefined{
  const seen=new Set<string>(),near=trees.filter(t=>t.height>4&&Math.hypot(t.x-from.x,t.z-from.z)<REACH+110)
  const tracks=[...lines],onTrack=(x:number,z:number)=>tracks.some(line=>line.nearest(x,z).distance<CLEAR)
  let best:Stand|undefined
  for(const line of tracks)for(let s=20;s<line.length-20;s+=EACH){
    const here=line.pose(s)
    if(Math.hypot(here.x-from.x,here.z-from.z)>REACH)continue
    for(const way of [1,-1]){
      const far=s+way*AHEAD
      if(far<0||far>line.length)continue
      const key=[Math.round(here.x/6),Math.round(here.z/6),Math.round(Math.atan2(here.tx*way,here.tz*way)*4)].join()
      if(seen.has(key))continue
      seen.add(key)
      // The track has to run on into the picture and out at its end.
      const aim=line.pose(far),on=line.pose(Math.max(0,Math.min(line.length,s+way*AHEAD*2)))
      const bend=Math.abs((aim.x-here.x)*(on.z-here.z)-(aim.z-here.z)*(on.x-here.x))/(AHEAD*Math.max(1,Math.hypot(on.x-here.x,on.z-here.z)))
      if(bend>.16)continue
      for(const aside of ASIDE)for(const side of [1,-1]){
        const at=line.pose(s,side*aside),floorY=floor(at.x,at.z,at.y)
        if(floorY===undefined||Math.abs(floorY-here.y)>1.2)continue
        const y=floorY+HIGH,dx=aim.x-at.x,dz=aim.z-at.z,l=Math.hypot(dx,dz),fx=dx/l,fz=dz/l
        let left=0,right=0,close=false
        for(const {x,z,height,sheds} of near){
          const u=x-at.x,v=z-at.z,along=u*fx+v*fz,across=v*fx-u*fz,d=Math.hypot(u,v)
          if(d<3.2){close=true;break}
          if(along<5||along>110||Math.abs(across)>along*HALF+2)continue
          const worth=(sheds?1:.15)*Math.min(1,height/11)/(1+along/38)
          if(across<0)left+=worth;else right+=worth
        }
        if(close||crossed({x:at.x,y,z:at.z},{x:at.x+fx*14,y,z:at.z+fz*14}))continue
        const stop=line.stops.some(o=>{const d=(o.s-s)*way;return d>8&&d<60})?1.15:1
        const score=(Math.min(left,right)*2+Math.min(6,left+right))*stop*(1-bend*3)/(1+Math.hypot(at.x-from.x,at.z-from.z)/900)
        if(score>0&&(!best||score>best.score))best=onTrack(at.x,at.z)?best:{x:at.x,y,z:at.z,yaw:Math.atan2(fx,-fz),pitch:PITCH,fov:FOV,score}
      }
    }
  }
  return best
}
