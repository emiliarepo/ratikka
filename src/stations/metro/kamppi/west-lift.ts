import {bandRed} from '../../parts/platforms/symbols.js'
import {Group,Plane,Vector3} from 'three'
import {Batch,kamppiWestEnd,kamppiWestInset,stationRoom,type Station,type Point} from '../../parts/platforms/frame.js'
import {createLiftCar} from '../../parts/access/lift-car.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {joinStationContact} from '../../parts/access/street-portal.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import {kamppiLocal,kamppiWestLower as M,kamppiWestUpper as hall,kamppiWorld,westU,westV} from './west-fit.js'

export const westShafts=[4.65,6.91] as const
const center=-4,depth=1.15,exit=center+depth
const left=3.48,right=8.06
export const liftNose=(x:number)=>3.46+4.94*Math.min(1,Math.max(0,(x-kamppiWestEnd-4)/8))
const local=(at:Point):Point=>{
  const [s,y,d]=kamppiLocal(at)
  return [-d,y,s]
}
const plan=(s:number,d:number)=>{
  const [x,,z]=kamppiWorld([s,0,d])
  return [x,z] as const
}

export function westLiftGallery(group:Group,room:Batch,station:Station){
  const {frame}=stationRoom(station)
  const [offset,,cross]=kamppiLocal(frame.world([0,0,0]))
  const aisle=(s:number,d:number)=>{
    const x=s-offset,t=d-cross+.003*x
    if(x<kamppiWestEnd||x>2.24)return false
    if(x<kamppiWestEnd+.3&&(t<3.6||t>8.1))return false
    const outside=frame.half(x)-.27
    if(t<0)return t< -8.67&&-t<outside-kamppiWestInset(x)
    return t>liftNose(x)+.18&&t<outside
  }
  const upper=hall+3.77
  const signsBatch=new Batch(p=>p),signs=concourseSigns(signsBatch,'Kamppi','Kampen')
  const cars=westShafts.map(d=>{
    const car=createLiftCar({cx:-d,cz:center,depth,width:.96,door:.64,levels:[hall,M],upperSide:-1,
      travel:23,name:'Kamppi · A B C · '+d,cab:'Hissi / Hiss',
      destinations:['A B C · Ulos / Utgång','M · Metrolaituri / Metroplattform']})
    car.group.position.set(...kamppiWorld([0,0,0]))
    car.group.rotation.y=Math.atan2(westU,westV)
    const c=car.contact
    const contact:StationContact={
      floor:(from,x,z)=>{
        const [u,,v]=local([x,from[1],z])
        return c.floor(local(from),u,v)
      },
      obstructed:(a,b)=>c.obstructed(local(a),local(b)),
      advanceSupport:(a,dt)=>c.advanceSupport!(local(a),dt),
      interaction:(a,apply)=>c.interaction!(local(a),apply),
      canSave:a=>c.canSave!(local(a)),
      ownsFloor:a=>c.ownsFloor!(local(a)),
    }
    for(const side of [-1,1])room.box(center,M,d+side*.994,depth*2,.1+upper-M,.058,0x55595a)
    return {car,contact}
  })
  for(const s of [center-depth,exit]){
    const y=s===exit?M:hall
    for(const d of [3.58,5.78,7.96])room.box(s,y,d,.096,3.8,.34,0x626568)
    room.box(s,y+2.74,5.78,.11,1.03,right-left,0x707575)
  }
  for(const [i,d] of westShafts.entries()){
    const [x,z]=plan(exit+.144,d)
    signs.face([x,z],[-westU,-westV],M+2.35,1.3,.24,'lift')
    const [a,b]=plan(exit+.146,d-.78)
    signs.face([a,b],[-westU,-westV],M+2.35,.203,.24,{letter:String(i+1)})
  }
  room.box(exit+.097,M+2.62,5.77,.145,.255,right-left,bandRed,true)
  signs.face(plan(exit+.176,5.77),[-westU,-westV],M+2.63,3.54,.236,'name')
  const axis=[westU,westV] as const
  room.box(center-depth-.113,hall+2.32,5.77,.144,.532,right-left,0x252731)
  signs.face(plan(center-depth-.189,5.77),axis,hall+2.35,right-left-.05,.47,'liftPair')
  signs.hanging(plan(2.46,10.63),[-westU,-westV],M,2.4,'liftPair','platform',[6.4,5.4])
  const free=signsBatch.finish(group),plates=signs.finish(group)
  const along=new Vector3(westU,0,westV),side=new Vector3(-westV,0,westU)
  const plane=(s:number,d:number,n:Vector3)=>new Plane(n,-n.dot(new Vector3(...kamppiWorld([s,0,d]))))
  return {
    contact:{...joinStationContact(cars[0].contact,cars[1].contact),
      ownsFloor(at:Point){
        const [s,y,d]=kamppiLocal(at)
        return Math.abs(y-M)<.15&&aisle(s,d)||cars.some(({contact})=>contact.ownsFloor?.(at))
      }},
    add(){for(const {car} of cars)group.add(car.group)},
    contains(p:Point){return cars.some(({car})=>car.contains(local(p)))},
    aisle,
    cuts:()=>[[plane(exit-.2,0,along.clone().negate()),plane(exit+.2,0,along),plane(0,left+.3,side.clone().negate()),
      plane(0,right,side),new Plane(new Vector3(0,-1,0),M+.07),new Plane(new Vector3(0,1,0),-M-2.95)]],
    dispose(){free();plates();for(const {car} of cars)car.dispose()},
  }
}
