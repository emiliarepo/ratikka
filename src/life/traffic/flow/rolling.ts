import {initialLevel} from '../../../render/levels.js'

/** What a vehicle near the viewer remembers between two pictures. */
interface Roll {
  time:number;yaw:number;speed:number;metres:number;steer:number;seen:number
  /** How far the body dips on its springs (nose up is positive) and leans (to the left is positive), and how fast that changes. */
  dive:number;lean:number;diving:number;leaning:number
  /** It has the finest of its bodies. */
  finest?:boolean
}

/** Metres up to which a vehicle has its round body. A large screen shows the change at 60 m, where a car is a hundred pixels wide. */
export const CLOSE=initialLevel.deep?110:60
/** It keeps the body a little further, so that none changes to and fro. */
const KEEP=1.1
/** Metres driven until the front wheels have followed a new bend, and how far they turn. */
const LAG=1.6,LOCK=.55
/** Radians for each m/s² of the brakes or of a bend: about 2.4 and 5 degrees at 1 g, as in a family car. */
const DIVE=.0042,LEAN=.0088
/** The springs swing at 1.35 Hz and come to rest after two or three swings. */
const SPRING=2*Math.PI*1.35,DAMPER=.64*SPRING
const within=(x:number,most:number)=>Math.max(-most,Math.min(most,x))

/** Let the body follow its wheels. `push` is forward and `side` to the left, in m/s². */
function settle(a:Roll,push:number,side:number,dt:number){
  // A road is never quite flat.
  const uneven=.0028*Math.min(1,a.speed/5),steps=Math.ceil(dt*90),h=dt/steps
  const dive=push*DIVE+uneven*Math.sin(a.metres*.9)*Math.sin(a.metres*.37+1),lean=side*LEAN+uneven*Math.sin(a.metres*.61+2)
  for(let i=0;i<steps;i++){
    a.diving+=((dive-a.dive)*SPRING**2-a.diving*DAMPER)*h
    a.leaning+=((lean-a.lean)*SPRING**2-a.leaning*DAMPER)*h
    a.dive+=a.diving*h
    a.lean+=a.leaning*h
  }
}

/** Who is near enough for a round body, how far their wheels have rolled and where the front ones point. */
export function rolling(){
  const rows=new Map<number,Roll>()
  let round=0
  return {
    /** The state of a vehicle, or nothing when it is far. `base` is the distance between its axles. */
    advance({id,yaw,speed,d}:{id:number;yaw:number;speed:number;d:number},base:number,time:number,reach=CLOSE){
      let a=rows.get(id)
      if(d>(reach*(a?KEEP:1))**2)return
      if(!a)rows.set(id,a={time,yaw,speed,metres:0,steer:0,seen:round,dive:0,lean:0,diving:0,leaning:0})
      // A tick may pass without a new picture, and a jump of the clock is no journey.
      const dt=time-a.time,way=speed*dt,going=dt>0&&dt<1
      const spin=Math.atan2(Math.sin(yaw-a.yaw),Math.cos(yaw-a.yaw))
      if(going&&way>1e-4){
        const want=Math.max(-LOCK,Math.min(LOCK,Math.atan(base*spin/way)))
        a.steer+=(want-a.steer)*Math.min(1,way/LAG)
        a.metres+=way
      }
      // A bend to the left throws the body to the right.
      if(going)settle(a,within((speed-a.speed)/dt,5),-within(speed*spin/dt,5),dt)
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

/** Which way a way bends between two headings: 1 to the right, -1 to the left, 0 for hardly at all. */
export function bends(ax:number,az:number,bx:number,bz:number):-1|0|1{
  const angle=Math.atan2(ax*bz-az*bx,ax*bx+az*bz)
  return angle>.5?1:angle<-.5?-1:0
}
