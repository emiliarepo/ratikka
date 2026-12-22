import type {StreetVehicle} from '../life/index.js'
import {seed} from '../life/kit.js'
import type {Puffs} from './puffs.js'

/** A few of the big vehicles that already drive about are snow lorries in winter. */
export const clearsSnow=(a:{id:number;type?:string})=>
  (a.type==='bus'?seed(a.id+77)%7===0:a.type==='lorry'&&seed(a.id+77)%3===0)

/** The snow a moving blade throws to the right. */
export function throwSnow(puffs:Puffs,cars:readonly StreetVehicle[],eye:{x:number;z:number},clock:number,dt:number){
  for(const a of cars){
    if(!a.plough||a.speed<1.5||(a.x-eye.x)**2+(a.z-eye.z)**2>95**2)continue
    const fx=-Math.sin(a.yaw),fz=-Math.cos(a.yaw),rx=-fz,rz=fx,v=Math.min(a.speed,10)
    for(let n=Math.floor(dt*34+Math.random());n>0;n--){
      const w=Math.random(),out=1.5+.55*v*(.35+.5*Math.random())
      puffs.add('spray',clock-dt*Math.random(),a.x+fx*(5.1-w)+rx*(.3+1.2*w),a.y+.25+.4*Math.random(),a.z+fz*(5.1-w)+rz*(.3+1.2*w),
        rx*out+fx*v*.5,1.1+1.1*Math.random(),rz*out+fz*v*.5,.62,.22,.95,.55)
    }
  }
}
