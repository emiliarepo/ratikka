import {Group,Plane,Vector3} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {createLiftCar} from '../access/lift-car.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {joinStationContact} from '../access/street-portal.js'
import type {StationContact} from '../access/walk-surface.js'
import {kamppiLocal,kamppiWestLower as M,kamppiWestUpper as hall,kamppiWorld,westU,westV} from './west-fit.js'

export const westShafts=[4.65,6.91] as const
const center=-4,depth=1.15,exit=center+depth
const left=3.48,right=8.06,end=51.2
const local=(at:Point):Point=>{
  const [s,y,d]=kamppiLocal(at)
  return [-d,y,s]
}
const plan=(s:number,d:number)=>{
  const [x,,z]=kamppiWorld([s,0,d])
  return [x,z] as const
}

export function westLiftGallery(group:Group,room:Batch){
  const upper=hall+3.77
  const signsBatch=new Batch(p=>p),signs=concourseSigns(signsBatch,'Kamppi','Kampen')
  const cars=westShafts.map(d=>{
    const car=createLiftCar({cx:-d,cz:center,depth,width:.96,door:.64,levels:[hall,M],upperSide:-1,
      travel:23,name:'Kamppi · A B C · '+d,cab:'Hissi / Hiss',hint:'Kamppi · Kampen',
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
  room.box((exit+end)/2,M-.10,(left+right)/2,end-exit,.09,right-left,0xb7b5af)
  room.box((exit+end)/2,M+3.24,(left+right)/2,end-exit,.12,right-left,0xe4e1d8)
  for(const d of [left,right]){
    room.box((exit+end)/2,M-.05,d,end-exit,3.35,.065,0xb8b8b2)
    const across=d===left?.05:-.05
    room.box((exit+end)/2,M+2.26,d+across,end-exit,.16,.04,0xd73022)
    room.box((exit+end)/2,M+.1,d+across,end-exit,.18,.04,0x626667)
    room.box((exit+end)/2,M+.92,d+2*across,end-exit,.055,.064,0x868986)
    for(let s=exit+.24;s<end;s+=1.36){
      room.box(s,M+.26,d+across,.019,1.98,.02,0x868783)
      if(d===left)room.box(s,M-.009,5.77,.017,.007,(right-left)*.96,0x92918e)
    }
  }
  for(let s=-1;s<end;s+=3.2){
    room.box(s,M+3.13,5.77,.18,.11,3.95,0x383c3d)
    room.box(s,M+3.105,5.77,.114,.028,3.54,0xfffae7)
  }
  const axis=[westU,westV] as const
  signs.hanging(plan(-6.3,5.77),axis,hall,2.77,'lift',['A','Salomonkatu','Salomonsgatan','→'],3.77)
  for(const s of [2,24,48])signs.hanging(plan(s,5.77),axis,M,3.0,'platform','lift',3.24)
  const free=signsBatch.finish(group),plates=signs.finish(group)
  const along=new Vector3(westU,0,westV),side=new Vector3(-westV,0,westU)
  const plane=(s:number,d:number,n:Vector3)=>new Plane(n,-n.dot(new Vector3(...kamppiWorld([s,0,d]))))
  return {
    contact:joinStationContact(cars[0].contact,cars[1].contact),
    add(){for(const {car} of cars)group.add(car.group)},
    contains(p:Point){return cars.some(({car})=>car.contains(local(p)))},
    corridor:(s:number,d:number)=>s>=exit-.01&&s<end+.13&&d>left+.19&&d<right-.19,
    cuts:()=>[[plane(47,0,along.clone().negate()),plane(end,0,along),plane(0,left,side.clone().negate()),
      plane(0,right,side),new Plane(new Vector3(0,-1,0),M+.07)]],
    dispose(){free();plates();for(const {car} of cars)car.dispose()},
  }
}
