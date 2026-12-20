import {orientedLift} from '../access/lift-car.js'
import {escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {MappedStationWalk} from '../journey.js'
import type {Point,Station} from '../stations/frame.js'
import {hallContact,insideFloor} from '../west/contact.js'
import {back,banks,cars,depth,floors,front,hall,lanes,liftU,opening,pitch,platform,readers} from './plan.js'
import {kivenlahtiView} from './view.js'

export function kivenlahtiRoom(stations:readonly Station[],quality:'light'|'high'){
  const station=stations.find(s=>s.id==='2000111')
  if(!station)throw Error('Missing Kivenlahti platform')
  const room=kivenlahtiAccess(station,quality)
  const {group,walk,dispose}=room
  return {station:station.id,group,walk,dispose,crossing:()=>undefined,streetSight:()=>false,
    update(eye:{x:number;z:number},seconds:number){
      group.visible=Math.hypot(eye.x-group.position.x,eye.z-group.position.z)<300
      if(group.visible)room.update(seconds)
    }}
}

export function kivenlahtiAccess(station:Station,quality:'light'|'high'){
  if(station.id!=='2000111'||station.platform.some(p=>Math.abs(p[1]-platform)>.01))
    throw Error('Expected Kivenlahti design platform')
  const [,b,c]=station.platform
  const x0=(b[0]+c[0])/2,z0=(b[2]+c[2])/2
  const span=Math.hypot(b[0]-c[0],b[2]-c[2])
  const dx=(b[2]-c[2])/span,dz=(c[0]-b[0])/span
  function world(u:number,y:number,v:number):Point{return [x0+u*dx-v*dz,y,z0+u*dz+v*dx]}
  function plan(x:number,z:number):[number,number]{
    return [(x-x0)*dx+(z-z0)*dz,(z-z0)*dx-(x-x0)*dz]
  }
  const view=kivenlahtiView(quality),{group}=view
  group.position.set(x0,0,z0)
  group.rotation.y=Math.atan2(-dz,dx)
  const lifts=cars.map(v=>{
    const [x,,z]=world(liftU,0,v)
    const car=orientedLift({cx:0,cz:0,width:1.23,depth,door:.8,upperSide:1,levels:[hall,platform],
      travel:20,atBottom:true,glazed:true,name:'Kivenlahti · Hissi',cab:'Hissikori',hint:'Kivenlahti · A',
      destinations:['1 · Kivenlahdentori','M · Metro']},[x,z],[dx,dz])
    group.attach(car.group)
    return car
  })
  function belt(u:number,v:number,y:number){
    for(const bank of banks){
      const {run,rise,turn}=bank
      const s=turn?v-bank.v:u-bank.u,t=turn?bank.u-u:v-bank.v
      if(s<0||s>run||!lanes.some(l=>Math.abs(t-l)<.49))continue
      const height=bank.y+escalatorHeight(s,run,rise)
      if(Math.abs(y-height)>.18)continue
      const speed=(t< -pitch/2?-1:1)*escalatorSpeed(run,rise)
      return {height,x:(turn?-dz:dx)*speed,z:(turn?dx:dz)*speed}
    }
  }
  const contains=([x,,z]:Point)=>{
    const [u,v]=plan(x,z)
    return u>-.55&&u<44&&v> -8&&v<44
  }
  const contact=hallContact(lifts,contains,'Kivenlahti · A · Kivenlahdentori',
    (from,x,z)=>{
      const [u,v]=plan(x,z),y=from[1]
      const lane=belt(u,v,y)
      if(lane)return lane.height
      if(u<=0&&u>=-6&&Math.abs(v)<span/2-.4&&Math.abs(y-platform)<.15){
        // Keep the walker clear of the screen and centre pier on the island side too.
        if(u>-.3&&(v<opening.left+.24||v>opening.right-.24||Math.abs(v+1.65)<.69))return
        return platform
      }
      if(Math.abs(y-hall)<.15&&readers.some(r=>Math.hypot(u-r,v-31.4)<.36))return
      for(const floor of floors)if(Math.abs(y-floor.y)<.15&&insideFloor(floor,u,v))return floor.y
    },
    ([x,y,z])=>belt(...plan(x,z),y))
  // Check the jambs before the lift sill can supply a floor outside the car.
  const walk:MappedStationWalk={contains,contact:{...contact,floor(from,x,z){
    const [u,v]=plan(x,z)
    const atHall=Math.abs(from[1]-hall)<.15&&u>=back&&u<back+.28&&v<6.2
    const atPlatform=Math.abs(from[1]-platform)<.15&&u<=front&&u>front-.28&&v> -1.2
    if((atHall||atPlatform)&&!cars.some(c=>Math.abs(v-c)<.58))return
    return contact.floor(from,x,z)
  }}}
  return {group,walk,opening,world,update:view.update,
    dispose(){group.removeFromParent();view.dispose();for(const lift of lifts)lift.dispose()}}
}
