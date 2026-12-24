// An articulated lorry: a tractor that pulls a trailer by a pin above its rear axle.
/** Metres ahead of the middle of the whole lorry: the front axle, the pin and the axles of the trailer. */
export const FRONT=6.9,PIN=4.6,REAR=-5.2
/** Half lengths, and the middle of the tractor ahead of the pin and of the trailer behind it. */
const tractor=[2.4,1.2] as const,trailer=[6.78,6.02] as const

interface Place {x:number;y:number;z:number}
export interface Hitched extends Place {yaw:number;pitch:number;bend:number}
/** The trailer's place, as the middle of a straight lorry, and how far the tractor turns from it. */
export function hitch(front:Place,pin:Place,rear:Place):Hitched{
  const dx=pin.x-rear.x,dz=pin.z-rear.z,flat=Math.hypot(dx,dz)||1,rise=(pin.y-rear.y)/flat
  const yaw=Math.atan2(-dx,-dz),turn=Math.atan2(pin.x-front.x,pin.z-front.z)-yaw
  return {x:pin.x-dx/flat*PIN,y:pin.y-rise*PIN,z:pin.z-dz/flat*PIN,yaw,pitch:Math.atan(rise),
    bend:Math.max(-1.3,Math.min(1.3,Math.atan2(Math.sin(turn),Math.cos(turn))))}
}
/** The two bodies of a lorry, as middle, heading and half length. */
export function halves(a:{x:number;z:number;yaw:number;bend?:number}){
  const s=-Math.sin(a.yaw),c=-Math.cos(a.yaw),x=a.x+s*PIN,z=a.z+c*PIN,yaw=a.yaw+(a.bend??0),u=-Math.sin(yaw),v=-Math.cos(yaw)
  return [{x:x+u*tractor[1],z:z+v*tractor[1],tx:u,tz:v,h:tractor[0]},
    {x:x-s*trailer[1],z:z-c*trailer[1],tx:s,tz:c,h:trailer[0]}]
}
interface Footprint extends Place {tx:number;tz:number;h:number;w:number}
/** The smallest box along a heading that holds both bodies, 2.56 m wide each. It replaces the box of a straight vehicle. */
export function cover<T extends Footprint>(p:T,lorry:Hitched):T{
  let front=-Infinity,back=Infinity,right=-Infinity,left=Infinity
  for(const b of halves(lorry))for(const end of [-b.h,b.h])for(const side of [-1.28,1.28]){
    const x=b.x+b.tx*end-b.tz*side-p.x,z=b.z+b.tz*end+b.tx*side-p.z,along=x*p.tx+z*p.tz,across=z*p.tx-x*p.tz
    front=Math.max(front,along);back=Math.min(back,along);right=Math.max(right,across);left=Math.min(left,across)
  }
  const s=(front+back)/2,o=(right+left)/2
  return {...p,x:p.x+p.tx*s-p.tz*o,z:p.z+p.tz*s+p.tx*o,h:(front-back)/2,w:(right-left)/2}
}
