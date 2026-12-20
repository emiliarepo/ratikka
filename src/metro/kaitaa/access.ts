import {Group} from 'three'
import {orientedLift} from '../access/lift-car.js'
import {escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {MappedStationWalk} from '../journey.js'
import type {Point,Station} from '../stations/frame.js'
import {hallContact,insideFloor} from '../west/contact.js'
import {kaitaaView} from './view.js'
import {bank,cars,depth,floors,hall,liftU,opening,platform,readers} from './plan.js'

export function kaitaaAccess(station:Station,quality:'light'|'high'){
  if(station.id!=='2000108')throw Error('Expected Kaitaa')
  // Positive u leaves the island perpendicular to its actual northeast edge.
  const [,b,c]=station.platform
  const x0=(b[0]+c[0])/2,z0=(b[2]+c[2])/2
  const span=Math.hypot(b[0]-c[0],b[2]-c[2])
  const dx=(b[2]-c[2])/span,dz=(c[0]-b[0])/span
  function world(u:number,y:number,v:number):Point{return [x0+u*dx-v*dz,y,z0+u*dz+v*dx]}
  function plan(x:number,z:number):[number,number]{
    return [(x-x0)*dx+(z-z0)*dz,(z-z0)*dx-(x-x0)*dz]
  }
  const view=kaitaaView(quality)
  view.group.position.set(x0,0,z0)
  view.group.rotation.y=Math.atan2(-dz,dx)
  const lifts=cars.map(v=>{
    const [x,,z]=world(liftU,0,v)
    return orientedLift({cx:0,cz:0,width:1.04,depth,door:.75,upperSide:1,levels:[hall,platform],
      travel:12,atBottom:true,glazed:true,name:'Kaitaa · Hissi',cab:'Hissikori',hint:'Kaitaa · A',
      destinations:['1 · Kaitaantie','M · Metro']},[x,z],[dx,dz])
  })
  const group=new Group()
  group.add(view.group,...lifts.map(l=>l.group))
  const {run,rise,centre}=bank
  function belt(u:number,v:number,y:number){
    const direction=v<centre?-1:1
    if(u<0||u>run||Math.abs(v-centre-direction*.9)>.49)return
    const height=platform+escalatorHeight(u,run,rise)
    if(Math.abs(y-height)<.18)return {height,speed:direction*escalatorSpeed(run,rise)}
  }
  const contains=([x,,z]:Point)=>{
    const [u,v]=plan(x,z)
    return u>-.55&&u<42&&v> -15.4&&v<2.8
  }
  const walk:MappedStationWalk={contains,contact:hallContact(lifts,contains,'Kaitaa · A · Kaitaantie',
    (from,x,z)=>{
      const [u,v]=plan(x,z),y=from[1]
      const lane=belt(u,v,y)
      if(lane)return lane.height
      if(u<=0&&u>=-6&&Math.abs(v)<span/2-.4&&Math.abs(y-platform)<.15)return platform
      if(Math.abs(y-hall)<.15){
        if(Math.abs(u-29)<.34&&readers.some(r=>Math.abs(v-r)<.35))return
        if(Math.abs(u-36)<.31&&((v< -13.29)||(v> -10.56&&v< -8.49)))return
        if(v< -14.46&&Math.abs(u-30)<1.02)return
      }
      for(const floor of floors)if(Math.abs(y-floor.y)<.15&&insideFloor(floor,u,v))return floor.y
    },
    ([x,y,z])=>{
      const lane=belt(...plan(x,z),y)
      if(lane)return {x:dx*lane.speed,z:dz*lane.speed}
    })}
  return {group,walk,opening,world,update:view.update,
    dispose(){group.removeFromParent();view.dispose();for(const lift of lifts)lift.dispose()}}
}
