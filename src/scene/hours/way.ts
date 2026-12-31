import {clamp,mix} from '../../core/route.js'
import type {Clearance,Place} from '../clearance.js'
import {LENGTH} from './pace.js'
import {blocked,weight} from './window.js'

export interface View extends Place {yaw:number;pitch:number;fov:number}
/** How long the camera takes to get out of the window and to the top, in seconds. */
const OUT=1.3
export const TOP=5.4
const ROOFS=70
/** Every second of the climb multiplies the height, so that the street falls away as fast as the city opens. The roofs are below after two of them. */
const STEEP=2.2
/** Houses between so many metres from a window make a street of it. */
const STREET=[11,170] as const
const TAU=2*Math.PI
const smoother=(x:number)=>{const t=clamp(x,0,1);return t*t*t*(t*(6*t-15)+10)}
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))

/** A picture from high above: its lens in degrees from the bottom to the top, how far it looks down, and its width for a height of one. */
export interface Frame {fov:number;pitch:number;aspect:number}
/** A wide picture shows how far the lines run. An upright one looks down into the streets, so that lights fill it up to the sky. */
export const framing=(aspect:number):Frame=>aspect<.9?{fov:60,pitch:-.36,aspect}:{fov:46,pitch:-.235,aspect}

/** How high the camera rises at least. Where houses are drawn whole only for so many metres around the start, it stays lower
 * and nearer, so that they still fill the picture. */
export const roofFor=(whole:number)=>mix(210,330,clamp((whole-500)/1300,0,1))
/** How far it draws back meanwhile, for the place that it left to stand at the lower edge of the picture, and more. */
const BACKS=[1.25,1.5,1.85]
/** How deep the lower edge of a picture looks. */
const edge=({fov,pitch}:Frame)=>Math.tan(fov*Math.PI/360-pitch)

/** What the city shows from above: how brightly its lines shine at a place, from 0 to 1, where water lies, and the direction
 * in which the sky keeps its colours. */
export interface Sights {
  light(x:number,z:number):number
  /** The same for the line of the player's own vehicle. */
  own(x:number,z:number):number
  sea(x:number,z:number):boolean
  glow:Readonly<{x:number;z:number}>
}
/** The lines of a day as light on a map: x, z and the vehicles for places along them. */
export function lightMap(lines:Float32Array,size=170):Sights['light']{
  const cells=new Map<number,number>(),key=(i:number,k:number)=>i*1000003+k
  for(let i=0;i<lines.length;i+=3){
    const at=key(Math.floor(lines[i]/size),Math.floor(lines[i+1]/size))
    cells.set(at,(cells.get(at)??0)+lines[i+2])
  }
  return (x,z)=>1-Math.exp(-(cells.get(key(Math.floor(x/size),Math.floor(z/size)))??0)/260)
}
/** How much of a picture shines, `high` metres over a place on the ground. Dark water at the lower edge is worth nothing. */
function worth(x:number,z:number,high:number,yaw:number,{fov,pitch,aspect}:Frame,{light,own,sea}:Sights){
  const tall=Math.tan(fov*Math.PI/360),cos=Math.cos(pitch),sin=Math.sin(pitch),sx=Math.sin(yaw),sz=-Math.cos(yaw)
  let sum=0,n=0
  for(let row=-7;row<8;row+=2){
    const v=row/8*tall,down=sin+v*cos,along=cos-v*sin
    if(down>-.07)break
    for(let column=-3;column<=3;column++){
      const far=high/-down,across=column/3.4*tall*aspect*far,u=x+sx*along*far-sz*across,w=z+sz*along*far+sx*across
      n++
      sum+=sea(u,w)?row<-1?-1.1:-.25:.1+light(u,w)+1.6*own(u,w)
    }
  }
  return sum/Math.max(1,n)
}
/** Where to look from high above and how far to draw back, so that lights fill the picture. */
export function compose({x,z,yaw:gaze}:Pick<View,'x'|'z'|'yaw'>,sights:Sights,high:number,frame:Frame){
  let best={yaw:gaze,back:high/edge(frame)},top=-Infinity
  for(let i=0;i<36;i++)for(const share of BACKS){
    const yaw=i*TAU/36,back=share*high/edge(frame),sx=Math.sin(yaw),sz=-Math.cos(yaw)
    const score=.4*worth(x-sx*back*.7,z-sz*back*.7,high*.9,yaw,frame,sights)+.6*worth(x-sx*back,z-sz*back,high,yaw,frame,sights)
      +.16*(sx*sights.glow.x+sz*sights.glow.z)-.12*(1-Math.cos(yaw-gaze))
    if(score>top){top=score;best={yaw:wrap(yaw),back}}
  }
  return best
}

export interface Start {
  eye:View
  /** What stands around the eye in its vehicle, and the people who sit there. Nothing for an eye outside. */
  walls?:Float32Array
  people?:readonly Place[]
  clearance:Pick<Clearance,'reach'|'crossed'>
  /** Says how near a way comes to what shines, for an eye that comes down here. */
  lamps?:Pick<Clearance,'glare'>
  /** Metres from the eye to the side of its vehicle in a direction. A way through the cab would lead along the inside. */
  side?:(dx:number,dz:number)=>number
}
/** How much of a street a lens sees that looks out of here in a direction, from 0 to 1: houses, neither in its face nor out of sight. */
function streets({x,y,z}:Place,clearance:Pick<Clearance,'reach'>,rays=48){
  const houses=Array.from({length:rays},(_,i)=>{
    const a=i*TAU/rays,far=clearance.reach({x,y:y+5,z},{x:x+Math.sin(a)*STREET[1],y:y+5,z:z-Math.cos(a)*STREET[1]})
    return far>STREET[0]&&far<STREET[1]-.1?1:0
  })
  return (yaw:number)=>{
    let sum=0
    for(let i=-4;i<=4;i++)sum+=houses[((Math.round(yaw/TAU*rays)+i)%rays+rays)%rays]
    return sum/9
  }
}
/** The way out of the vehicle: a window as near to the gaze as there is and rather on the side of the coming view, with a street and free air outside. */
export function exit({eye,walls,people=[],clearance,side}:Start,view=eye.yaw){
  if(!walls)return
  const seen=streets(eye,clearance)
  let best={dx:0,dz:0,yaw:eye.yaw,long:0},least=Infinity
  for(let i=-36;i<=36;i++){
    const yaw=eye.yaw+i*TAU/144*1.35,dx=Math.sin(yaw),dz=-Math.cos(yaw),wall=blocked(walls,dx,dz)
    const seated=people.filter(p=>{
      const x=p.x-eye.x,z=p.z-eye.z,along=x*dx+z*dz
      return along>.1&&along<2.6&&Math.abs(x*dz-z*dx)<.36
    }).length
    const long=3.1,free=clearance.reach(eye,{x:eye.x+dx*long,y:eye.y,z:eye.z+dz*long})
    const cost=Math.abs(i)*.045+.5*(1-Math.cos(yaw-view))+1.4*(1-seen(yaw))+(wall?3+Math.min(6,weight(walls,dx,dz)):0)+seated*2+(side?2*clamp(side(dx,dz)-2.4,0,4):0)+(free<long-.05?5*(1-free/long)+1:0)
    if(cost<least){least=cost;best={dx,dz,yaw,long:Math.min(long,free-.3)}}
  }
  return best
}

/** One unbroken move: out of the window, straight up over the roofs, and slowly back over the city until dawn. */
export class Way {
  private readonly out:ReturnType<typeof exit>
  private readonly aside:{x:number;z:number}
  readonly yaw:number
  /** An eye that is above the roofs already stays there, with the picture that the player has chosen. */
  private readonly own:boolean
  private readonly high:number
  private readonly back:number
  /** `above` is how far the eye is above the ground. */
  constructor(private readonly start:Start,{yaw,back}:{yaw:number;back:number},high:number,private readonly frame:Frame,above=0){
    const {eye}=start
    this.own=above>ROOFS
    this.high=this.own?0:high-above
    this.yaw=this.own?eye.yaw:eye.yaw+wrap(yaw-eye.yaw)
    this.out=exit(start,this.yaw)
    this.aside=this.free()
    this.back=0
    // Something as tall as a tower may stand there. Then the camera stays nearer.
    this.back=[1,.67,.37,.16].map(share=>back*share).find(far=>this.open(far))??0
  }
  /** Where the street is open above. Straight up is best, and else a little to a side. */
  private free(){
    const {eye,clearance,lamps}=this.start,out=this.out,x=eye.x+(out?out.dx*out.long:0),z=eye.z+(out?out.dz*out.long:0)
    let best={x:0,z:0},least=Infinity
    for(const r of [0,2,4,6.5,9.5])for(let a=0;a<(r?12:1);a++){
      const dx=r*Math.sin(a*TAU/12),dz=-r*Math.cos(a*TAU/12)
      let cost=r*.12,from:Place={x,y:eye.y,z}
      for(const share of [.12,.3,.55,.8,1]){
        const to={x:x+dx*share,y:eye.y+share**1.6*32,z:z+dz*share},gap=Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z)
        cost+=2*clearance.crossed(from,to,.5)+(lamps?3*lamps.glare(from,to,2):0)
        if(clearance.reach(from,to)<gap-.02)cost+=12
        from=to
      }
      if(cost<least){least=cost;best={x:dx,z:dz}}
    }
    return best
  }
  /** Whether nothing stands in the way of a camera that draws back so far. */
  private open(back:number){
    let from=this.at(OUT,back)
    for(let t=OUT+.1;t<LENGTH;t+=.1){
      const to=this.at(t,back)
      if(this.start.clearance.reach(from,to)<Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z)-.02)return false
      from=to
    }
    return true
  }
  /** Outside of the vehicle, so that it is drawn as others see it. */
  outside(t:number){return !this.out||this.gone(t)>.55}
  private gone(t:number){
    const x=clamp(t/OUT,0,1)
    // It starts gently and is still on its way when it begins to climb.
    return x*x*(2-x)
  }
  /** Where the camera is `t` seconds after it left. */
  at(t:number,back=this.back):View{
    const {start:{eye},out,aside,own,frame}=this,begun=out?.35:.1,lift=smoother((t-begun)/(TOP-begun)),climb=(Math.exp(STEEP*lift)-1)/(Math.exp(STEEP)-1)
    // It never comes to rest up there, or the city would look like a model.
    const late=smoother((t-TOP*.55)/(LENGTH*1.12-TOP*.55)),height=(climb*.9+late*.1)*this.high,sway=own?.3:1
    const yaw=this.yaw+mix(-.13,.13,late)*sway,sx=Math.sin(yaw),sz=-Math.cos(yaw),wide=climb**1.3
    const beside=clamp(height/32,0,1),drawn=own?0:-back*(wide*.66+late*.34),over=mix(-55,55,late)*wide*sway,step=out?this.gone(t)*out.long:0
    // The gaze goes out through the window first, and turns to the city on the way up.
    const turned=smoother((t-OUT*.45)/(TOP*.84-OUT*.45)),leave=out?smoother(t/(OUT*1.2)):0
    const before=eye.yaw+wrap((out?.yaw??eye.yaw)-eye.yaw)*leave
    return {
      x:eye.x+(out?.dx??0)*step+aside.x*beside**.625+sx*drawn-sz*over,
      y:eye.y+height+(own?12*late:0),
      z:eye.z+(out?.dz??0)*step+aside.z*beside**.625+sz*drawn+sx*over,
      yaw:mix(before,yaw,turned),
      pitch:mix(eye.pitch*(1-leave*.7),own?eye.pitch:frame.pitch,smoother(lift*1.1)),
      fov:mix(eye.fov,own?eye.fov:frame.fov,smoother(lift*1.2)),
    }
  }
}
