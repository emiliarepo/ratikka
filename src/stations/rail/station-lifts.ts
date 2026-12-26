import type {Group} from 'three'
import {orientedLift} from '../parts/access/lift-car.js'
import type {MiddleStop} from '../parts/access/vertical-lift.js'
import {xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import type {railLift} from './lift.js'

type Position={x:number,y:number,z:number}
export type StationLift={
  id:string
  center:[number,number]
  direction:[number,number]
  levels:[number,number]
  destinations:[string,string]
  intermediate?:MiddleStop&{upperSide?:boolean}
  sameSide?:boolean
}

// Haaga's platforms use the deck as their local origin. The main line uses sea level.
const shaftFrames={
  haaga:{roof:2.7,head:2.7,foot:0,width:2.6,depth:2.9,cap:.18,wall:1.08,thickness:.14,length:2.6,post:1.1,end:1.24,edge:.18},
  main:{roof:2.68,head:2.57,foot:-.05,width:2.64,depth:3.08,cap:.24,wall:1.11,thickness:.15,length:2.7,post:1.13,end:1.31,edge:.17},
}

export function platformLift(m:Batch,p:LinePose,r:number,s:number,end:number,
  {id,levels,destinations}:Pick<StationLift,'id'|'levels'|'destinations'>,
  frame:keyof typeof shaftFrames,paint:number):StationLift{
  const [x,,z]=xyz(p,r,0,s),[top,bottom]=levels
  const f=shaftFrames[frame],steel=0x46525b
  const ceiling=top-p.y+f.head,base=bottom-p.y+f.foot
  const height=ceiling-base,middle=(ceiling+base)/2
  m.axis(p,r,top-p.y+f.roof,s,f.width,f.cap,f.depth,steel)
  for(const side of [-1,1]){
    m.axis(p,r+side*f.wall,middle,s,f.thickness,height,f.length,paint)
    for(const edge of [-1,1])m.axis(p,r+side*f.post,middle,s+edge*f.end,.2,height,f.edge,steel)
  }
  return {id,center:[x,z],direction:[end*p.tx,end*p.tz],levels,destinations}
}

export function* stationLifts(root:Group,specs:StationLift[],existing?:ReturnType<typeof railLift>){
  if(existing)root.add(existing.group)
  const cars:{id:string,car:ReturnType<typeof orientedLift>,center:[number,number]}[]=[]
  for(const {id,center,direction,levels,destinations,intermediate,sameSide} of specs){
    yield
    const car=orientedLift({name:id,cx:0,cz:0,width:.97,depth:1.24,door:.65,upperSide:1,
      levels,destinations,intermediate,sameSide,glazed:true,cab:'Hissi',travel:5,room:.3},center,direction)
    root.add(car.group)
    cars.push({id,car,center})
  }
  const at=({x,y,z}:Position):Point=>[x,y,z]
  function nearby(x:number,z:number){
    let best:typeof cars[number]|undefined,distance=18
    for(const c of cars){
      const dx=x-c.center[0],dz=z-c.center[1],d=dx*dx+dz*dz
      if(Math.abs(dx)<3&&Math.abs(dz)<3&&d<distance){best=c;distance=d}
    }
    return best
  }
  return {
    lift(p:Position,apply=false){
      return nearby(p.x,p.z)?.car.contact.interaction?.(at(p),apply)??existing?.lift(p,apply)
    },
    advanceStreetLifts(p:Position,dt:number){
      existing?.advanceStreetLifts(p,dt)
      for(const {car} of cars){
        const y=car.contact.advanceSupport?.(at(p),dt)
        if(y!==undefined)p.y=y
      }
    },
    canSave(p:Position){
      return nearby(p.x,p.z)?.car.contact.canSave?.(at(p))!==false&&existing?.canSave(p)!==false
    },
    surface(x:number,z:number,y:number){
      const lift=nearby(x,z)
      if(!lift)return existing?.surface(x,z,y)
      const object=lift.car.contact,h=object.floor([x,y,z],x,z)
      if(h!==undefined)return {x,z,y:h,blocked:false,kind:'lift',id:lift.id,object}
    },
    /** Whether a place lies within the walls of a lift. */
    shaft(x:number,z:number,y:number){return nearby(x,z)?.car.shaft([x,y,z])??false},
    contact(from:Point,x:number,z:number){
      const c=nearby(x,z)?.car.contact
      if(!c)return existing?.contact(from,x,z)
      const y=c.floor(from,x,z)
      return c.obstructed(from,[x,y??from[1],z])?false:y
    },
    dispose(){
      existing?.dispose()
      for(const {car} of cars)car.dispose()
    }
  }
}
