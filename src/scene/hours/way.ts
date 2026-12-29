import {clamp,mix} from '../../core/route.js'
import type {Clearance,Place} from '../clearance.js'
import {LENGTH} from './pace.js'
import {blocked,weight} from './window.js'

export interface View extends Place {yaw:number;pitch:number;fov:number}
/** How long the camera takes to get out of the window, to the top and back from there, in seconds. */
const OUT=2.1,UP=12.4,DOWN=11
/** Metres from the street to the highest view. */
const HIGH=330,ROOFS=70
/** Every second of the climb multiplies the height, so that the street falls away as fast as the city opens. */
const STEEP=3.7
const TAU=2*Math.PI
const smoother=(x:number)=>{const t=clamp(x,0,1);return t*t*t*(t*(6*t-15)+10)}
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
const hill=(x:number,low:number,high:number)=>{const t=clamp((x-low)/(high-low),0,1);return Math.sin(Math.PI*t)**2}

/** What the city shows in a direction: how much runs there, and where the open sea lies. */
export interface Sights {
  /** x, z and the vehicles of a day for places on the network. */
  lines:Float32Array
  sea(x:number,z:number):boolean
}
/** Where to look from high above: over the busiest lines, with the sea behind them, and rather towards the sun. */
export function compose({x,z}:Pick<Place,'x'|'z'>,{lines,sea}:Sights,half=.62){
  const slots=48,busy=new Float64Array(slots),open=new Float64Array(slots)
  const add=(to:Float64Array,dx:number,dz:number,value:number)=>{
    const yaw=Math.atan2(dx,-dz)
    for(let i=0;i<slots;i++){
      const off=Math.abs(wrap(i*TAU/slots-yaw))
      if(off<half)to[i]+=value*(1-.6*off/half)
    }
  }
  for(let i=0;i<lines.length;i+=3){
    const dx=lines[i]-x,dz=lines[i+1]-z,far=Math.hypot(dx,dz)
    if(far>350&&far<4200)add(busy,dx,dz,lines[i+2]/(far+500))
  }
  let rays=0
  for(let r=600;r<5200;r+=350)for(let a=0;a<48;a++){
    const dx=Math.sin(a*TAU/48)*r,dz=-Math.cos(a*TAU/48)*r
    if(sea(x+dx,z+dz))add(open,dx,dz,1)
    if(!a)rays++
  }
  const most=Math.max(...busy,1e-9),full=rays*48*half/Math.PI*.7
  let best=0,top=-Infinity
  for(let i=0;i<slots;i++){
    const water=open[i]/full
    // A third of the picture is enough sea. More of it leaves the city out.
    const score=busy[i]/most+.75*(1-Math.min(1,Math.abs(water-.33)/.33))-.6*Math.max(0,water-.6)-.22*Math.cos(i*TAU/slots)
    if(score>top){top=score;best=i}
  }
  return wrap(best*TAU/slots)
}

export interface Start {
  eye:View
  /** What stands around the eye in its vehicle, and the people who sit there. Nothing for an eye outside. */
  walls?:Float32Array
  people?:readonly Place[]
  clearance:Pick<Clearance,'reach'|'crossed'>
}
/** The way out of the vehicle: a window as near to the gaze as there is, with free air outside. */
export function exit({eye,walls,people=[],clearance}:Start){
  if(!walls)return
  let best={dx:0,dz:0,yaw:eye.yaw,long:0},least=Infinity
  for(let i=-36;i<=36;i++){
    const yaw=eye.yaw+i*TAU/144*1.35,dx=Math.sin(yaw),dz=-Math.cos(yaw),wall=blocked(walls,dx,dz)
    const seated=people.filter(p=>{
      const x=p.x-eye.x,z=p.z-eye.z,along=x*dx+z*dz
      return along>.1&&along<2.6&&Math.abs(x*dz-z*dx)<.36
    }).length
    const long=3.1,free=clearance.reach(eye,{x:eye.x+dx*long,y:eye.y,z:eye.z+dz*long})
    const cost=Math.abs(i)*.045+(wall?3+Math.min(6,weight(walls,dx,dz)):0)+seated*2+(free<long-.05?5*(1-free/long)+1:0)
    if(cost<least){least=cost;best={dx,dz,yaw,long:Math.min(long,free-.3)}}
  }
  return best
}

/** One unbroken move: out of the window, up over the roofs, slowly along the sky, and back the same way. */
export class Way {
  private readonly out:ReturnType<typeof exit>
  private readonly aside:{x:number;z:number}
  readonly yaw:number
  /** An eye that is above the roofs already stays there, with the picture that the player has chosen. */
  private readonly own:boolean
  private readonly high:number
  /** `above` is how far the eye is above the ground. */
  constructor(private readonly start:Start,yaw:number,above=0){
    const {eye}=start
    this.own=above>ROOFS
    this.high=this.own?0:HIGH-above
    this.yaw=this.own?eye.yaw:eye.yaw+wrap(yaw-eye.yaw)
    this.out=exit(start)
    this.aside=this.free()
  }
  /** Where the street is open above. Straight up is best, and else a little to a side. */
  private free(){
    const {eye,clearance}=this.start,out=this.out,x=eye.x+(out?out.dx*out.long:0),z=eye.z+(out?out.dz*out.long:0)
    let best={x:0,z:0},least=Infinity
    for(const r of [0,2,4,6.5,9.5])for(let a=0;a<(r?12:1);a++){
      const dx=r*Math.sin(a*TAU/12),dz=-r*Math.cos(a*TAU/12)
      let cost=r*.12,from:Place={x,y:eye.y,z}
      for(const share of [.12,.3,.55,.8,1]){
        const to={x:x+dx*share,y:eye.y+share**1.6*32,z:z+dz*share},gap=Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z)
        cost+=2*clearance.crossed(from,to,.5)
        if(clearance.reach(from,to)<gap-.02)cost+=12
        from=to
      }
      if(cost<least){least=cost;best={x:dx,z:dz}}
    }
    return best
  }
  /** Outside of the vehicle, so that it is drawn as others see it. */
  outside(t:number){return !this.out||this.gone(t)>.55}
  /** Seconds since the camera left, whether it leaves or comes home. */
  private since(t:number){return t<LENGTH/2?t:(LENGTH-t)*UP/DOWN}
  private gone(t:number){
    const x=clamp(this.since(t)/OUT,0,1)
    // It starts gently and is still on its way when it begins to climb.
    return x*x*(2-x)
  }
  /** Whether time may pass: never while the camera is still near the window. */
  at(t:number):View{
    const {eye}=this.start,{out,aside}=this,since=this.since(t),lift=smoother((since-(out?OUT*.55:.2))/(UP-(out?OUT*.55:.2)))
    const climb=(Math.exp(STEEP*lift)-1)/(Math.exp(STEEP)-1),height=climb*this.high,far=this.own?0:1,sway=this.own?.35:1
    // The whole minute through the camera moves a little, or the city would look like a model.
    const drift=smoother((t-UP*.6)/(LENGTH-(UP+DOWN)*.6))
    const yaw=this.yaw+mix(-.17,.17,drift)*sway,sx=Math.sin(yaw),sz=-Math.cos(yaw)
    const beside=clamp(height/32,0,1),wide=climb**1.7,back=-190*wide*far,over=mix(-95,95,drift)*wide*sway
    const step=out?this.gone(t)*out.long:0
    // The gaze goes out first, then down into the street, and comes up again with the horizon.
    const turned=smoother((since-OUT*.6)/(UP*.86-OUT*.6)),leave=out?smoother(since/(OUT*1.2)):0
    const before=eye.yaw+wrap((out?.yaw??eye.yaw)-eye.yaw)*leave
    const level=this.own?eye.pitch:mix(-.285,-.255,drift),down=-.62*far*hill(lift,.05,.93)
    return {
      x:eye.x+(out?.dx??0)*step+aside.x*beside**.625+sx*back-sz*over,
      y:eye.y+height+14*Math.sin(Math.PI*drift)*wide,
      z:eye.z+(out?.dz??0)*step+aside.z*beside**.625+sz*back+sx*over,
      yaw:mix(before,yaw,turned),
      pitch:mix(eye.pitch*(1-leave*.6),level,smoother(lift*1.15))+down,
      fov:mix(eye.fov,this.own?eye.fov:49,smoother(lift*1.3)),
    }
  }
}
