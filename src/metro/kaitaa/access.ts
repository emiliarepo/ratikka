import {Group} from 'three'
import type {StreetPortal} from '../access/street-portal.js'
import {orientedLift} from '../access/lift-car.js'
import {escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {MappedStationWalk} from '../journey.js'
import type {Point,Station} from '../stations/frame.js'
import {hallContact,insideFloor} from '../west/contact.js'
import {kaitaaView} from './view.js'
import {apronHeight,besideDoor,entrance,halfWidth,normalU,normalV,pavement,
  bank,cars,depth,doorway,floors,hall,liftU,opening,platform,readers,underpass} from './plan.js'

export function kaitaaAccess(station:Station,quality:'light'|'high'){
  return buildAccess(station,quality,false)
}

export function kaitaaRoom(stations:readonly Station[],quality:'light'|'high'){
  const station=stations.find(s=>s.id==='2000108')
  if(!station)throw Error('Missing Kaitaa platform')
  const room=buildAccess(station,quality,true)
  const {group,walk,dispose}=room
  const [x,,z]=station.platform[1]
  return {station:station.id,group,walk,dispose,crossing:()=>undefined,streetSight:()=>false,
    update(eye:{x:number;z:number},seconds:number){
      group.visible=Math.hypot(eye.x-x,eye.z-z)<300
      if(group.visible)room.update(seconds)
    }}
}

function buildAccess(station:Station,quality:'light'|'high',closed:boolean){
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
  const view=kaitaaView(quality,closed)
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
  const {run,rise,centre,foot,head}=bank
  function belt(u:number,v:number,y:number){
    const direction=v<centre?-1:1
    if(u<foot||u>head||Math.abs(v-centre-direction*.9)>.49)return
    const height=platform+escalatorHeight(u-foot,run,rise)
    if(Math.abs(y-height)<.18)return {height,speed:direction*escalatorSpeed(run,rise)}
  }
  const contains=([x,,z]:Point)=>{
    const [u,v]=plan(x,z)
    return u>-.55&&u<42&&v> -15.4&&v<2.8||
      u>foot-.55&&u<=-.55&&Math.abs(v-centre)<2.15
  }
  const walk:MappedStationWalk={contains,contact:hallContact(lifts,contains,'Kaitaa · A · Kaitaantie',
    (from,x,z)=>{
      const [u,v]=plan(x,z),y=from[1]
      const lane=belt(u,v,y)
      if(lane)return lane.height
      if(u<=0&&u>=foot-2&&Math.abs(v)<span/2-.4&&Math.abs(y-platform)<.15){
        if(u>-.25&&(v<opening.left+.25||v>opening.right-.25))return
        if(u>=foot&&u<underpass+.25&&Math.abs(v-centre)<2.15)return
        return platform
      }
      if(closed&&Math.abs(y-hall)<.15&&doorway(u,v).d>-.24)return
      const outside=pavement(u,v,y)
      if(outside!==undefined)return outside
      if(Math.abs(y-hall)<.15){
        if(besideDoor(u,v))return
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
  if(closed){
    const interaction=walk.contact.interaction
    walk.contact.interaction=(p,apply)=>{
      const {d,lateral}=doorway(...plan(p[0],p[2]))
      if(Math.abs(p[1]-hall)<.15&&d> -2&&Math.abs(lateral)<halfWidth)
        return {hint:'Street closed · Return to the platform via lift or escalator'}
      return interaction?.(p,apply)
    }
  }
  function dispose(){group.removeFromParent();view.dispose();for(const lift of lifts)lift.dispose()}
  function streetPoint(d:number,lateral=0){
    const [u,v]=entrance(d,lateral)
    return world(u,apronHeight(d),v)
  }
  function portal(surfaceKey:string):StreetPortal{
    const outward=Math.atan2(dx*normalU-dz*normalV,-dz*normalU-dx*normalV)
    return {station:station.id,label:'A',entrance:'n10130123192',streetName:'Kaitaantie 14',
      roomName:'Kaitaa · A',surfaceKey,group,contact:walk.contact,contains,update:view.update,dispose,
      threshold:{point:streetPoint(0),outward,halfWidth},streetStart:streetPoint(5.305,-.103),
      streetStartBearing:outward+Math.PI,terrainCut:()=>'',
      streetSurface(x,z,y){
        const floor=pavement(...plan(x,z),y)
        if(floor!==undefined)return {x,y:floor,z,blocked:false,kind:'metro-access'}
      },
      streetMove(from,x,z){
        const [u,v]=plan(x,z)
        if(Math.abs(from[1]-hall)<.35&&besideDoor(u,v))return false
        return pavement(u,v,from[1])
      }}
  }
  return {group,walk,opening,world,streetPoint,portal,update:view.update,dispose}
}
