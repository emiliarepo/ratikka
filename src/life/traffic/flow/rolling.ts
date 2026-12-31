import {initialLevel} from '../../../render/levels.js'
import type {Underfoot} from './underfoot.js'

/** Something that swings and comes to rest: where it is, and how fast it moves. */
type Swing=[at:number,rate:number]
/** What a vehicle near the viewer remembers between two pictures. */
interface Roll {
  time:number;yaw:number;speed:number;metres:number;steer:number;seen:number
  /** How far the body dips on its springs (nose up is positive), leans (to the left is positive) and stands above its rest. */
  dive:number;lean:number;bob:number
  /** How bright its brake lamps are, from 0 to 1. */
  stop:number
  /** It has the finest of its bodies. */
  finest?:boolean
}
interface Body extends Roll {
  /** What the brakes and a bend do to it, in m/s². */
  push:number;side:number
  nose:Swing;roll:Swing;hop:Swing;rock:Swing
  /** Until when the foot stays on the brake. */
  held:number
}
/** How a body hangs on its wheels: swings a second, and radians for each m/s² of the brakes and of a bend. */
interface Springs {rate:number;dive:number;lean:number}
export const springs={
  car:{rate:1.4,dive:.0062,lean:.0095},
  van:{rate:1.15,dive:.0058,lean:.0115},
  bus:{rate:.85,dive:.0036,lean:.0115},
  lorry:{rate:.8,dive:.0042,lean:.012},
  artic:{rate:.72,dive:.0042,lean:.011},
} satisfies Record<string,Springs>
export type Springy=keyof typeof springs

/** Metres up to which a vehicle has its round body. A large screen shows the change at 60 m, where a car is a hundred pixels wide. */
export const CLOSE=initialLevel.deep?110:60
/** It keeps the body a little further, so that none changes to and fro. */
const KEEP=1.1
/** Metres driven until the front wheels stand as the bend wants them, and how far they turn. They lead, and the body follows. */
const LAG=.6,LOCK=.55
/** A swing goes once past its rest, by a sixth, and is still. The wheels themselves hop faster and stop sooner. */
const DAMPED=.5,HOP=3.1
/** Traffic changes its speed ten times a second. The body feels it over so many seconds, however many pictures there are. */
const FELT=.14,TICK=.1
/** An engine alone slows a car by so much, in m/s². Whoever slows down harder has a foot on the brake. */
const ENGINE=.8
/** Seconds that a foot stays on the brake, and those in which the wire of a bulb begins to glow and grows cold. */
const FOOT=.25,GLOW=.045
const within=(x:number,most:number)=>Math.max(-most,Math.min(most,x))

/** So much time later. The answer is exact, so 15 and 60 pictures a second show the same swing. */
function swing(s:Swing,rest:number,rate:number,dt:number){
  const w=2*Math.PI*rate,fade=DAMPED*w,turn=w*Math.sqrt(1-DAMPED**2),e=Math.exp(-fade*dt),c=Math.cos(turn*dt),n=Math.sin(turn*dt),u=s[0]-rest,v=s[1]
  s[0]=rest+e*(u*c+(v+fade*u)/turn*n)
  s[1]=e*(v*c-(fade*v+w*w*u)/turn*n)
}

export interface Rolling {id:number;x:number;z:number;yaw:number;speed:number;d:number;braking?:boolean}
/** Who is near enough for a round body, how far their wheels have rolled, where the front ones point and how the body moves above them. */
export function rolling(under?:Underfoot){
  const rows=new Map<number,Body>()
  let round=0
  /** Let the body follow its wheels. */
  function settle(a:Body,car:Rolling,base:number,kind:Springy,spin:number,dt:number){
    const {rate,dive,lean}=springs[kind],heavy=kind==='car'?1:rate/1.4,{speed}=car,fade=Math.exp(-dt/FELT)
    a.push+=(within(speed-a.speed,8*Math.max(dt,TICK))/dt-a.push)*(1-fade)
    // A bend to the left throws the body to the right.
    a.side+=(-within(speed*spin/dt,5)-a.side)*(1-fade)
    const go=Math.min(1,speed/5),rough=under?.rough(car.x,car.z)??0
    // A road is never quite flat, and setts are far from it.
    const uneven=.0028*go,m=a.metres
    swing(a.nose,within(a.push,7)*dive+uneven*Math.sin(m*.9)*Math.sin(m*.37+1),rate,dt)
    swing(a.roll,a.side*lean+uneven*Math.sin(m*.61+2),rate,dt)
    if(under&&speed>.5){
      const fx=-Math.sin(car.yaw),fz=-Math.cos(car.yaw),kick=Math.min(1,speed/7)*heavy
      for(let i=0;i<2;i++){
        // Each rail lifts the axle that crosses it.
        const o=(.5-i)*base,rails=under.across(car.x+fx*o,car.z+fz*o,fx,fz,speed*dt)
        a.hop[1]+=.34*kick*rails
        a.rock[1]+=(i?-.2:.2)*kick*rails
      }
    }
    swing(a.hop,0,HOP*heavy,dt)
    swing(a.rock,0,HOP*heavy,dt)
    const shake=rough*go*heavy
    a.dive=a.nose[0]+a.rock[0]+shake*.0022*Math.sin(m*2.9)*Math.sin(m*.71)
    a.lean=a.roll[0]+shake*.003*Math.sin(m*2.3+1)*Math.sin(m*.53+2)
    a.bob=a.hop[0]+shake*.004*Math.sin(m*3.3+2)*Math.sin(m*.83)
  }
  return {
    /** The state of a vehicle, or nothing when it is far. `base` is the distance between its axles, and `bulb` says that its lamps are no diodes. */
    advance(car:Rolling,base:number,time:number,reach=CLOSE,kind:Springy='car',bulb=false):Roll|undefined{
      const {id,yaw,speed,d}=car
      let a=rows.get(id)
      if(d>(reach*(a?KEEP:1))**2)return
      if(!a)rows.set(id,a={time,yaw,speed,metres:0,steer:0,seen:round,dive:0,lean:0,bob:0,stop:car.braking?1:0,push:0,side:0,
        nose:[0,0],roll:[0,0],hop:[0,0],rock:[0,0],held:0})
      // A tick may pass without a new picture, and a jump of the clock is no journey.
      const dt=time-a.time,way=speed*dt,going=dt>0&&dt<1
      const spin=Math.atan2(Math.sin(yaw-a.yaw),Math.cos(yaw-a.yaw))
      if(going&&way>1e-4){
        const want=within(Math.atan(base*spin/way),LOCK)
        a.steer+=(want-a.steer)*(1-Math.exp(-way/LAG))
        a.metres+=way
      }
      if(going)settle(a,car,base,kind,spin,dt)
      const slows=car.braking||going&&speed>.3&&a.push<-ENGINE
      if(slows)a.held=time+FOOT
      const lit=slows||going&&time<a.held?1:0
      a.stop=bulb&&going?lit+(a.stop-lit)*Math.exp(-dt/GLOW):lit
      a.time=time;a.yaw=yaw;a.speed=speed;a.seen=round
      return a
    },
    /** Forget those who left. */
    finish(){
      for(const [id,a] of rows)if(a.seen<round)rows.delete(id)
      round++
    }
  }
}

/** How bright an indicator is, from 0 to 1. `beat` counts its blinks. The wire of a bulb needs a tenth of a second to glow and as long to go dark. */
export function blinker(beat:number,bulb:boolean,rate=1.5){
  const f=beat-Math.floor(beat),on=f<.5
  if(!bulb)return on?1:0
  const cold=Math.exp(-(on?f:f-.5)/rate/GLOW)
  return on?1-cold:cold
}

/** Which way a way bends between two headings: 1 to the right, -1 to the left, 0 for hardly at all. */
export function bends(ax:number,az:number,bx:number,bz:number):-1|0|1{
  const angle=Math.atan2(ax*bz-az*bx,ax*bx+az*bz)
  return angle>.5?1:angle<-.5?-1:0
}
