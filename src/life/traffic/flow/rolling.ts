import {initialLevel} from '../../../render/levels.js'

/** What a vehicle near the viewer remembers between two pictures. */
interface Roll {time:number;yaw:number;metres:number;steer:number;seen:number}

/** Metres up to which a vehicle has its round body. A large screen shows the change at 60 m, where a car is a hundred pixels wide. */
export const CLOSE=initialLevel.deep?110:60
/** It keeps the body a little further, so that none changes to and fro. */
const KEEP=1.1
/** Metres driven until the front wheels have followed a new bend, and how far they turn. */
const LAG=1.6,LOCK=.55

/** Who is near enough for a round body, how far their wheels have rolled and where the front ones point. */
export function rolling(){
  const rows=new Map<number,Roll>()
  let round=0
  return {
    /** The state of a vehicle, or nothing when it is far. `base` is the distance between its axles. */
    advance({id,yaw,speed,d}:{id:number;yaw:number;speed:number;d:number},base:number,time:number,reach=CLOSE){
      let a=rows.get(id)
      if(d>(reach*(a?KEEP:1))**2)return
      if(!a)rows.set(id,a={time,yaw,metres:0,steer:0,seen:round})
      // A tick may pass without a new picture, and a jump of the clock is no journey.
      const dt=time-a.time,way=speed*dt
      if(dt>0&&dt<1&&way>1e-4){
        const spin=Math.atan2(Math.sin(yaw-a.yaw),Math.cos(yaw-a.yaw)),want=Math.max(-LOCK,Math.min(LOCK,Math.atan(base*spin/way)))
        a.steer+=(want-a.steer)*Math.min(1,way/LAG)
        a.metres+=way
      }
      a.time=time;a.yaw=yaw;a.seen=round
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
