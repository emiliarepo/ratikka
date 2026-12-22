import type {StreetVehicle} from '../people/index.js'
import {seed} from '../people/kit.js'
import type {Puffs} from './puffs.js'

/** In winter one car in forty on the tram streets is a snow tractor instead. */
export const clearsSnow=(a:{id:number;type?:string})=>a.type==='car'&&seed(a.id+77)%40===0

/** The snow a moving blade throws to the right and a brush leaves behind. */
export function throwSnow(puffs:Puffs,cars:readonly StreetVehicle[],eye:{x:number;z:number},clock:number,dt:number){
  for(const a of cars){
    if(!a.plough||a.speed<1||(a.x-eye.x)**2+(a.z-eye.z)**2>95**2)continue
    const fx=-Math.sin(a.yaw),fz=-Math.cos(a.yaw),rx=-fz,rz=fx,v=Math.min(a.speed,10)
    const put=(along:number,right:number,out:number,up:number,size:number)=>puffs.add('spray',clock-dt*Math.random(),
      a.x+fx*along+rx*right,a.y+.15+.3*Math.random(),a.z+fz*along+rz*right,rx*out+fx*v*.5,up,rz*out+fz*v*.5,.6,size*.35,size,.6)
    for(let n=Math.floor(dt*30+Math.random());n>0;n--){
      const w=Math.random()
      put(2.3-.6*w,.1+.9*w,1.2+.5*v*(.35+.5*Math.random()),1+Math.random(),.75)
      if(n%2)put(-2.2,(Math.random()-.5)*1.8,0,.7,.8)
    }
  }
}
