import {Group} from 'three'
import {footprint} from '../access/footprint.js'
import {bankLift} from '../access/inclined-lift.js'
import {createLiftCar} from '../access/lift-car.js'
import {add,normal,passage,section,type Plan} from '../access/passage.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {Batch,type Point} from '../stations/frame.js'
import type {StationContact} from '../access/walk-surface.js'
import type {PassageLayout} from '../passage/layout.js'
import type {AaltoFlight,AaltoLevels} from './layout.js'

export function liftBank(plan:AaltoLevels,f:AaltoFlight){
  const upper=f===plan.flights[0],inclined=upper&&plan.door==='B'
  const side=!upper&&plan.door==='A'?-1:1
  const edge=side<0?-2.06:f.lanes===3?3.68:2.06
  const offsets=inclined?[edge+1.04,edge+3.1]:[edge+side*1.22]
  return {upper,inclined,side,edge,offsets,end:edge+side*(inclined?4.14:2.44)}
}

export function nativeBank(route:PassageLayout,plan:AaltoLevels,f:AaltoFlight){
  const {upper,inclined,offsets,edge,end}=liftBank(plan,f)
  const {x,z,bearing}=route.sample(f.s)
  const axis:Plan=[Math.sin(bearing),-Math.cos(bearing)],right=normal(axis)
  const at=(s:number,d:number)=>add(add([x,z],axis,s),right,d)
  const span=(s:number)=>section(at(s,f.lanes===3?.9:0),axis,f.lanes*.9)
  const bank=passage(span(0),span(f.run),f.base,f.base+f.rise,{lanes:f.lanes===3?[1,-1,-1]:[1,-1]})
  const group=new Group(),art=new Batch(p=>p),sign=concourseSigns(art,route.station.fi,route.station.sv)
  const lower=f.base+f.rise
  const name='Aalto '+plan.door+(upper?' street':' platform')
  const hint=upper?'Lippuhalli · Biljetthall':'Laituri · Plattform'
  const shaft=(a:number,b:number)=>[at(a,edge),at(a,end),at(b,end),at(b,edge)]
  const terrain=upper?footprint([shaft(-1.48,inclined?9:2.06)],f.base-.018,f.base+1.6).terrain:undefined
  const water=!inclined&&lower<.25&&f.base+3>0?
    footprint([shaft(0,lower+3.1>0?f.run:2.06)],lower,f.base+3.1).water:undefined
  const cars=offsets.map((d,i)=>{
    sign.hanging(at(-.45,d),axis,f.base,1.97,'lift','lift',3.3)
    sign.hanging(at(f.run+.47,d),axis,lower,1.97,'lift','lift',3.25)
    if(inclined){
      const car=bankLift(bank,d-.9,{name:name+' '+(i+1),hint,upper:'Tietotie',lower:'ticket hall'})
      group.add(car.group)
      return {...car,update(){}}
    }
    const car=createLiftCar({cx:0,cz:1,depth:1,width:1.04,door:.69,upperSide:-1,levels:[f.base,lower],
      travel:Math.max(4,-f.rise*.78),name,cab:name+' cabin',hint,
      destinations:upper?['A Bloc',hint]:['Lippuhalli · Biljetthall',hint]})
    const [cx,cz]=at(0,d),frame=new Group()
    frame.position.set(cx,0,cz)
    frame.rotation.y=Math.atan2(axis[0],axis[1])
    frame.add(car.group);group.add(frame)
    const local=([u,y,v]:Point):Point=>[(u-cx)*axis[1]-(v-cz)*axis[0],y,(u-cx)*axis[0]+(v-cz)*axis[1]]
    const c=car.contact
    const contact:StationContact={
      floor(p,x,z){const [u,,v]=local([x,0,z]);return c.floor(local(p),u,v)},
      obstructed:(p,q)=>c.obstructed(local(p),local(q)),
      advanceSupport:(p,dt)=>c.advanceSupport!(local(p),dt),
      interaction:(p,a)=>c.interaction!(local(p),a),
      ownsFloor:p=>c.ownsFloor!(local(p)),canSave:p=>c.canSave!(local(p))
    }
    const hall=new Batch(([u,y,s])=>[u,lower+y,s])
    const len=f.run-2,mid=2+len/2
    hall.box(0,-.08,mid,2.44,.08,len,0xbfbeb6)
    hall.box(0,3.04,mid,2.44,.12,len,0x927160)
    for(const k of [-1,1]){
      hall.box(k*1.20,0,mid,.04,3.04,len,0xcacbc6)
      hall.box(k*1.12,.91,mid,.055,.05,len,0x818682)
      hall.box(k*1.17,.03,mid,.03,.13,len,0x53575a)
      hall.box(k*1.14,0,1,.16,f.base-lower+3.8,2,0x505559)
    }
    for(let s=2.7;s<f.run-.5;s+=2.4)hall.box(0,3,s,.24,.04,.94,0xfff7df)
    hall.box(0,f.base-lower+2.76,.04,2.3,1,.08,0x55595a)
    hall.box(0,2.76,1.96,2.3,f.base-lower+.99,.08,0x55595a)
    const done=hall.finish(frame)
    return {contact,contains:(p:Point)=>car.contains(local(p)),update:car.update,
      dispose(){car.dispose();done()},
      corridor:passage(section(at(2,d),axis,1.08),section(at(f.run,d),axis,1.08),lower)}
  })
  const free=[art.finish(group),sign.finish(group)]
  return {group,bank,cars,terrain,water,dispose(){cars.forEach(c=>c.dispose());free.forEach(d=>d());group.removeFromParent()}}
}
