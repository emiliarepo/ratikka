import type {Pose} from '../../core/route.js'
import {BODY} from '../../render/rain/cars.js'
import {BODIES,type Passer} from '../../render/stir/air.js'
import type {StreetVehicle} from '../people/index.js'
import type {Tram} from '../winter/wake.js'

interface Line {pose(s:number,lateral:number,out:Pose):Pose}
/** Metres around the eye within which a vehicle stirs anything, and metres above or below it. */
const REACH=62,LEVELS=6
/** Metres of a tram that one stiff piece stands for. A curve bends it between two. */
const PIECE=10
/** How much air each kind moves, beside a tram. */
const BULK:Readonly<Record<string,number>>={car:.34,van:.48,lorry:.72,bus:.85,artic:.85}

/** All that drives past the eye, piece by piece, the nearest first. With `still` it also lists what stands, and for `reach` metres. */
export function passersOf(routes:Readonly<Record<string,Line>>,{reach=REACH,most=BODIES,still=false}={}){
  const pose={} as Pose,all:(Passer&{far:number})[]=[]
  return (eye:{x:number;y:number;z:number},cars:Iterable<StreetVehicle>,trams:Iterable<Tram>):readonly Passer[]=>{
    all.length=0
    const add=(y:number,one:Passer)=>{
      const far=Math.hypot(one.x-eye.x,one.z-eye.z)-one.half
      if((still||one.speed>1)&&far<reach&&Math.abs(y-eye.y)<LEVELS)all.push({...one,far})
    }
    for(const {x,y,z,yaw,speed,type='car',plough} of cars){
      const body=BODY[type]
      if(body)add(y,{x,z,tx:-Math.sin(yaw),tz:-Math.cos(yaw),half:body[0],wide:body[1]+.15,speed,bulk:BULK[type]??.34,nose:true,tail:true,plough})
    }
    for(const {entry:{key,s,speed},train:{sections}} of trams){
      const route=routes[key]
      if(!route||!still&&Math.abs(speed)<1)continue
      let long=0
      for(const {length} of sections)long+=length
      const n=Math.max(1,Math.round(long/PIECE)),way=Math.sign(speed)||1
      for(let i=0;i<n;i++){
        // The first piece is the one that goes ahead.
        const {x,y,z,tx,tz}=route.pose(s+way*long*(.5-(i+.5)/n),0,pose)
        add(y,{x,z,tx:tx*way,tz:tz*way,half:long/n/2,wide:1.2,speed:Math.abs(speed),bulk:1,nose:i===0,tail:i===n-1})
      }
    }
    all.sort((a,b)=>a.far-b.far)
    if(all.length>most)all.length=most
    return all
  }
}
