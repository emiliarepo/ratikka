import {Quaternion,Vector3} from 'three'
import {angle,approach,clamp} from '../../core/route.js'
import {openAtRest,sideOf,type Rider} from '../../vehicles/saloon/index.js'
import {M300_FLOOR,m300Side} from '../../vehicles/m300/geometry.js'
import {saloonFor} from '../../vehicles/m300/saloon.js'
import {saloonPlace} from '../../vehicles/saloon/camera.js'
import {stockGeometry} from '../../vehicles/metro-stock.js'
import type {Pedestrian,Session} from '../../travel/session.js'
import type {Ground} from '../../town/ground/spatial.js'
import type {Fleet} from '../fleet.js'
import type {Underground} from '../metro-world.js'
import type {Aboard,Cabin,Spot} from './patrol.js'
import {findLanding,slide} from './landing.js'
import type {Exit} from './show.js'

/** The few things that differ between a tram or commuter train and the Metro. */
export interface Vehicle {
  readonly id:string
  readonly cabin:Cabin
  readonly now:Aboard
  readonly rider:Rider|null|undefined
  readonly stopsLeft:number
  readonly speed:number
  rate:number
  /** Out of a seat and into the aisle, looking from the player's own eyes. */
  rise():void
  /** A point and heading in the vehicle, as drawn this frame. */
  place(p:Spot,yaw:number):{x:number;y:number;z:number;yaw:number}
  /** Leave through the open door beside the rider. Null when there is no platform there. */
  throwOut(season:string):Exit|null
}

/** Metres from the platform edge that stay clear, wide enough for the warning strip. */
const STRIP=1.3
type OnPlatform=(along:number,inset:number)=>Pedestrian|null
/** Slide in from the door to a target that fits between the warning strip and the far side. */
export function platformSlide(foot:Pedestrian,rail:{x:number;z:number},at:OnPlatform):Exit{
  let edge=0
  while(edge<1.6&&at(0,-edge-.1))edge+=.1
  let best=slide(d=>d===0?foot:null),house=0
  // A longer way in passes a bench or a stair beside the door.
  for(const ramp of [3.2,9])for(const radius of house?[]:[1.1,.9,.7,.5]){
    const inset=Math.max(0,STRIP-edge+radius)
    const run=slide(d=>{const f=clamp(Math.abs(d)/ramp,0,1);return at(d,inset*f*f*(3-2*f))})
    const end=run.direction*run.length
    let fits=true
    for(let i=0;i<24&&fits;i++)fits=!!at(end+radius*Math.cos(i*Math.PI/12),inset+radius*Math.sin(i*Math.PI/12))
    if(fits&&run.length>=2.4&&run.length>best.length+(house?4:0)){best=run;house=radius}
  }
  // Beside a stair there may be room to slide but none for the target.
  if(!house)for(const inset of [STRIP-edge,.6,.3,0]){
    const run=slide(d=>at(d,Math.max(0,inset)*clamp(Math.abs(d)/3.2,0,1)))
    if(run.length>best.length+4)best=run
  }
  const dx=foot.x-rail.x,dz=foot.z-rail.z,d=Math.hypot(dx,dz)||1
  return {kind:'slide',length:best.length,house,inward:{x:dx/d,z:dz/d},at:along=>best.at(along)??foot}
}

export function surfaceVehicle(stage:{game:Session;fleet:Fleet;city:{ground:Ground}}):Vehicle|null{
  const {game:g,fleet}=stage,point=new Vector3()
  if(g.mode!=='ride'||!g.ride||g.stock==='sparakoff')return null
  const room=g.interior,number=g.number
  const seat=()=>room.seats[g.seat]
  const cabin:Cabin={
    reach:[room.minZ,room.maxZ],doors:room.doors,half:room.halfWidth,
    people:room.seats.filter((_,i)=>i!==g.seat&&room.occupied(number,i)),
    lane:(z,x)=>room.aisle(z,0,0,x).x,
  }
  const open=()=>openAtRest({speed:g.train.speed,doors:g.train.doors,stop:g.stop})?sideOf(g.train):0
  function place(p:Spot,yaw:number){
    const i=room.sectionAt(p.z).i,body=fleet.player.sections[i].group
    const inside=Math.abs(p.x)<=room.halfWidth
    point.set(p.x,room.floorAt({x:clamp(p.x,-room.halfWidth+.3,room.halfWidth-.3),z:p.z})-(inside?0:.06),p.z-room.centres[i])
    body.localToWorld(point)
    return {x:point.x,y:point.y,z:point.z,yaw:body.rotation.y+yaw}
  }
  return {
    id:'tram:'+g.controlled,cabin,place,
    get now(){
      const p=g.standing&&g.rider?g.rider:seat()
      return {player:{x:p.x,z:p.z,speed:g.standing?g.pace:0},open:open(),stop:g.stop}
    },
    get rider(){return g.standing?g.rider:null},
    get stopsLeft(){return g.route.serviceCount-1-g.next},
    get speed(){return g.train.speed},
    get rate(){return g.rate},
    set rate(v){g.rate=v},
    rise(){if(!g.standing)g.stand()},
    throwOut(season){
      const p=g.rider,{route,car:train}=g,{ground}=stage.city
      if(!p)return null
      const {s:at,speed,doors,doorSide,flip}=train
      const foot=room.landing(route,{s:at,speed,doors,doorSide,flip,stop:g.stop},ground,p.z)
      if(!foot)return null
      const side=sideOf(train),sill=place({x:side*room.halfWidth,z:p.z},0)
      const door={x:sill.x,y:sill.y+1.1,z:sill.z}
      const landing=findLanding(ground,door,foot,season)
      if(landing){
        g.leaveCar({...landing.foot})
        const dx=foot.x-door.x,dz=foot.z-door.z,d=Math.hypot(dx,dz)
        return {kind:'flight',door,out:{x:dx/d,z:dz/d},landing}
      }
      const near=route.nearest(foot.x,foot.z,train.s-45,train.s+45),out=Math.sign(near.lateral)
      const exit=platformSlide(foot,route.pose(near.s),(d,inset)=>{
        const q=route.pose(near.s+d,near.lateral+out*inset),s=ground.surface(q.x,q.z,foot.y)
        return s.kind==='platform'&&!s.blocked&&Math.abs(s.y-foot.y)<.25?{x:q.x,y:s.y,z:q.z,bearing:foot.bearing,pitch:-.05}:null
      })
      if(exit.kind==='slide')g.leaveCar({...exit.at(exit.length)})
      return exit
    },
  }
}

export function metroVehicle(world:Underground):Vehicle|null{
  const j=world.journey,first=j.train
  if(j.mode!=='ride'||!first||!j.rider)return null
  const at=new Vector3(),turn=new Quaternion()
  const stock=j.stockFor(first),room=saloonFor(stock),geometry=stockGeometry(stock)
  const cabin:Cabin={
    get reach(){return room.roomAt(j.rider?.z??0)},
    doors:geometry.doors.flatMap(d=>[{z:-d,side:1},{z:-d,side:-1}]),half:1.6,
    get people(){return world.car?.riders?.people??[]},
    lane:(z,x)=>clamp(x,...room.bounds(z,x)),
  }
  const side=()=>{
    const f=j.train
    return f?.stop!==undefined&&f.speed===0&&f.doors>=.94&&!j.crossing?m300Side(j.route.stops[f.stop].side):0
  }
  return {
    id:'metro:'+first.run.id+'/'+first.offset,cabin,
    get now(){
      const {x,z}=j.rider??{x:0,z:0},v=j.walkVelocity
      return {player:{x,z,speed:Math.hypot(v.x,v.z)},open:side(),stop:j.train?.stop??-1}
    },
    get rider(){return j.crossing?null:j.rider},
    get stopsLeft(){return j.train?j.train.run.last-j.train.next:0},
    get speed(){return j.train?.speed??0},
    get rate(){return j.rate},
    set rate(v){j.rate=v},
    rise(){if(world.view!=='saloon')world.choose('saloon')},
    place(p,yaw){
      saloonPlace(world.car!.model,room,{...room.sectionAt(p.z),x:p.x,y:M300_FLOOR,z:p.z},at,turn)
      const {x,y,z}=at
      return {x,y,z,yaw:2*Math.atan2(turn.y,turn.w)+yaw}
    },
    throwOut(){
      const f=j.train,foot=j.doorFoot,p=j.rider
      if(!f||f.stop===undefined||!foot||!p)return null
      const {direction}=j,stop=f.stop,rail=f.path??j.route
      const a=rail.pose(f.s-p.z),lateral=(foot.z-a.z)*a.tx-(foot.x-a.x)*a.tz,out=Math.sign(lateral)
      const exit=platformSlide(foot,a,(d,inset)=>{
        const q=rail.pose(f.s-p.z+d),r=lateral+out*inset,x=q.x-q.tz*r,z=q.z+q.tx*r
        return j.nativePlatformFoot(direction,stop,[x,foot.y,z])?{x,y:foot.y,z,bearing:foot.bearing,pitch:-.05}:null
      })
      return exit.kind==='slide'&&j.leaveTrain(exit.at(exit.length))?exit:null
    },
  }
}

/** Walk the caught passenger to the nearest door. Returns true once there. */
export function escort(v:Vehicle,dt:number){
  const p=v.rider
  if(!p)return false
  const {open}=v.now,{cabin}=v,[lo,hi]=cabin.reach
  const doors=cabin.doors.filter(d=>d.z>=lo-.8&&d.z<=hi+.8&&(!open||d.side===open))
  if(!doors.length)return false
  const door=doors.reduce((a,b)=>Math.abs(b.z-p.z)<Math.abs(a.z-p.z)?b:a),z=clamp(door.z,lo,hi)
  p.z=approach(p.z,z,(open?2.4:1.5)*dt)
  p.x=approach(p.x,cabin.lane(p.z,0),dt)
  if(!open||Math.abs(p.z-z)>.05)return false
  // Face the way out.
  p.bearing+=clamp(angle(p.bearing,door.side*Math.PI/2),-6*dt,6*dt)
  return Math.abs(angle(p.bearing,door.side*Math.PI/2))<.25
}
