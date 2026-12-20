import {Group} from 'three'
import {orientedLift} from '../access/lift-car.js'
import type {StationContact} from '../access/walk-surface.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {stationFrame,type Point,type Station} from '../stations/frame.js'
import {hallContact} from '../west/contact.js'
import {createFinnoonsilta} from './finnoonsilta.js'
import {createMeritie} from './meritie.js'
import {finishVestibule} from './west-view.js'

// HSL 1 Oct 2026 establishes M–V connectivity only. All dimensions beyond
// the packed west edge, including the through-car arrangement, are inferred.
// u runs west perpendicular to that edge, v runs north along it.
export function finnooWestPlan(station:Station){
  if(station.id!=='2000107')throw Error('Expected Finnoo')
  const frame=stationFrame(station),half=frame.half(0)
  const [x,low,z]=frame.world([0,0,0]),[a,,b]=frame.world([0,0,-1])
  const dx=b-z,dz=x-a
  const world=(u:number,y:number,v:number):Point=>[x+dx*u-dz*v,y,z+dz*u+dx*v]
  const local=(X:number,Z:number)=>[(X-x)*dx+(Z-z)*dz,(Z-z)*dx-(X-x)*dz] as const
  const foot=5,run=14.4,rise=6.4,head=foot+run,high=low+rise
  const pitch=1.8,centre=-2.95
  const lanes=[centre-pitch,centre,centre+pitch]
  return {world,local,dx,dz,half,low,high,foot,head,run,rise,pitch,centre,lanes,
    cars:[1.45,3.95],depth:1.1,end:head+6,wall:5.95,roof:4.19}
}

export function createFinnooWest(station:Station,quality:'light'|'high'){
  const plan=finnooWestPlan(station)
  const {world,local,dx,dz,half,low,high,foot,head,run,rise,pitch,centre,lanes,cars,depth,end,wall}=plan
  const group=new Group(),room=new Group()
  room.position.set(...world(0,0,0))
  room.rotation.y=Math.atan2(-dz,dx)
  group.add(room)
  const finish=finishVestibule(room,plan)
  const meritie=createMeritie(group,plan,quality)
  const c=createFinnoonsilta(group,plan)
  const bank=createEscalator({run,rise,width:3*pitch,lanes:3,skirt:'metal',quality})
  bank.group.position.set(foot,low,centre-pitch/2)
  room.add(bank.group)
  const lifts=cars.map((v,i)=>{
    const [x,,z]=world(head-depth,low,v)
    const lift=orientedLift({cx:0,cz:0,width:1,depth,door:.69,levels:[high,low],upperSide:1,
      travel:6,glazed:true,atBottom:true,name:'Finnoo M–V '+(i+1),cab:'Finnoo '+(i+1),
      hint:'Finnoo · M / V',destinations:['V · Meritie A, B · Finnoonsilta C','M · Finnoo']},[x,z],[dx,dz])
    group.add(lift.group)
    return lift
  })
  lifts.push(...meritie.lifts,...c.lifts)
  const liftFace=head-2*depth
  const atDoor=(v:number)=>cars.some(c=>Math.abs(c-v)<.45)
  const lane=(v:number)=>lanes.findIndex(c=>Math.abs(v-c)<.39)
  const speed=escalatorSpeed(run,rise)
  function floor(from:Point,x:number,z:number){
    const [u,v]=local(x,z)
    const extension=meritie.floor(from,x,z)??c.floor(from,u,v)
    if(extension!==undefined)return extension
    if(u>=20.24&&u<=end-.25&&Math.abs(v)<=wall&&Math.abs(v)>wall-.25&&Math.abs(from[1]-high)<.24)return high
    if(u<-.35||u>end-.25||Math.abs(v)>wall-.25)return
    if(u<.36&&Math.abs(Math.abs(v)-half*.42)>half*.225-.25)return
    let y:number
    if(u>=head){
      if(u<head+.26&&v<0&&lane(v)<0)return
      if(u<head+.22&&v>=0&&!atDoor(v))return
      y=high
    }else if(u<foot){
      if(u>foot-.32&&v<.35&&lane(v)<0)return
      y=low
    }else if(v>.35){
      if(u>liftFace||u>liftFace-.22&&!atDoor(v))return
      y=low
    }else{
      if(lane(v)<0)return
      y=low+escalatorHeight(u-foot,run,rise)
    }
    if(Math.abs(y-from[1])<.24)return y
  }
  const base=hallContact(lifts,p=>{
    const [u]=local(p[0],p[2])
    return meritie.incline.contains(p)||u>=0&&(floor(p,p[0],p[2])!==undefined||lifts.some(l=>l.contains(p)))
  },'Finnoo · M / V · Meritie A, B · Finnoonsilta C',floor,([x,y,z])=>{
    const drift=meritie.carry([x,y,z])
    if(drift)return drift
    const [u,v]=local(x,z),i=lane(v)
    if(i<0||u<foot||u>head||Math.abs(y-low-escalatorHeight(u-foot,run,rise))>.24)return
    const signed=i===0?-speed:speed
    return {x:dx*signed,z:dz*signed}
  })
  const incline=meritie.incline.contact
  const contact:StationContact={...base,advanceCarrier:incline.advanceCarrier,
    obstructed:(p,q)=>incline.obstructed(p,q)||base.obstructed(p,q),
    interaction:(p,a)=>incline.interaction!(p,a)??base.interaction!(p,a)}
  return {group,contact,plan,meritie:meritie.plan,finnoonsilta:c.plan,update(seconds:number){
    bank.update(seconds)
    meritie.update(seconds)
  },dispose(){
    c.dispose()
    meritie.dispose()
    group.removeFromParent()
    for(const lift of lifts)lift.dispose()
    bank.dispose()
    finish()
    group.clear()
  }}
}
