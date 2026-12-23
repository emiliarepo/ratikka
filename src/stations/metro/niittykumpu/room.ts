import {stationRoom,type Site} from '../../room.js'
import {registerHallDoors} from '../west/registration.js'
import {Group,Plane,ShapeUtils,Vector2,Vector3} from 'three'
import type {Ground} from '../../../town/ground/spatial.js'
import {orientedLift} from '../../parts/access/lift-car.js'
import {crossedStreetPortal,type StreetThreshold} from '../../parts/access/street-portal.js'
import {escalatorHeight,escalatorSpeed} from '../../parts/escalator/index.js'
import {flightCuts} from '../../parts/escalator/passage-cut.js'
import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import type {Point,Station} from '../../parts/platforms/frame.js'
import {hallContact,insideFloor} from '../west/contact.js'
import {angle,banks,hall,lifts,niittykumpuDoors,passageFixtures,platform,portals,roof,street,turn,world,type Plan} from './access.js'
import {underpassShells,createNiittykumpuAccess,createUnderpassCovers} from './access-view.js'
import {createMallStreet} from './street-view.js'
import {fitNiittykumpuTile,niittykumpuTerrainCut,niittykumpuWaterCut} from './openings.js'
export {fitNiittykumpuTile,niittykumpuTerrainCut,niittykumpuWaterCut,underpassShells as shells,niittykumpuWaterCut as sea}

const [x0,,z0]=world([0,0],0),c=Math.cos(angle),s=Math.sin(angle)
function local(x:number,z:number):Plan{return [c*(x-x0)+s*(z-z0),c*(z-z0)-s*(x-x0)]}
function along([u,v]:Plan,[x,z]:Plan,yaw:number):Plan{
  return [(u-x)*Math.cos(yaw)-(v-z)*Math.sin(yaw),(u-x)*Math.sin(yaw)+(v-z)*Math.cos(yaw)]
}

function belt(p:Plan,y:number){
  for(const {at,run,yaw,low,high} of banks){
    const [d,w]=along(p,at(0),yaw),lane=Math.round(w/1.8)
    if(d<0||d>run||Math.abs(lane)>1||Math.abs(w-lane*1.8)>.52)continue
    const height=low+escalatorHeight(d,run,high-low)
    if(Math.abs(y-height)>.18)continue
    const speed=(lane<0?-1:1)*escalatorSpeed(run,high-low)
    return {height,x:speed*Math.cos(angle-yaw),z:speed*Math.sin(angle-yaw)}
  }
}

// The turn crosses above the island. Remove the suspended ceiling inside
// the passage and shafts, keeping the deck below the turn and both tracks.
function opening(plan:Plan[],walled:readonly boolean[]=[]){
  const points=plan.map(p=>new Vector3(...world(p,turn)))
  const centre=points.reduce((a,b)=>a.add(b),new Vector3()).divideScalar(points.length)
  return [new Plane(new Vector3(0,-1,0),turn),...points.map((a,i)=>{
    const b=points[(i+1)%points.length]
    const plane=new Plane().setFromNormalAndCoplanarPoint(new Vector3(b.z-a.z,0,a.x-b.x).normalize(),a)
    if(plane.distanceToPoint(centre)>0)plane.negate()
    // Overlap neighbours so no sliver of ceiling survives on a shared edge.
    // Stop at a wall, or the ceiling outside it opens.
    if(!walled[i])plane.constant-=.03
    return plane
  })]
}

export async function open({stations,quality,ground}:Site){
  return stationRoom({...westHall(stations,quality,ground),street:{cut:niittykumpuTerrainCut,fitTile:fitNiittykumpuTile}})
}

export function westHall(stations:readonly Station[],quality:'light'|'high',ground:Ground){
  const station=registerHallDoors(stations,'2000105',niittykumpuDoors.map(d=>d.entrance))
  const view=createNiittykumpuAccess(quality,true),group=new Group()
  const {plan,open}=view.floors.find(f=>f.y===turn)!
  const openings=ShapeUtils.triangulateShape(plan.map(p=>new Vector2(...p)),[]).map(t=>
    opening(t.map(i=>plan[i]),t.map((a,k)=>{
      const b=t[(k+1)%3],edge=(a+1)%plan.length===b?a:(b+1)%plan.length===a?b:-1
      return edge>=0&&!open.includes(edge)
    })))
  for(const {at,run,low,high} of banks.slice(0,2)){
    const foot=world(at(0),low),head=world(at(run),low)
    openings.push(...flightCuts({foot,uphill:[(head[0]-foot[0])/run,(head[2]-foot[2])/run],run,rise:high-low,
      half:2.79,below:.22,above:roof}))
  }
  const cars=lifts.flatMap((pair,i)=>pair.map(([u,v])=>{
    const [x,,z]=world([u,v],0),yaw=i?0:.96
    if(!i)openings.push(opening([[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>
      [u+1.15*(a*Math.cos(yaw)+b*Math.sin(yaw)),v+1.15*(b*Math.cos(yaw)-a*Math.sin(yaw))])))
    const car=orientedLift({cx:0,cz:0,width:1.04,depth:1.15,door:.77,upperSide:i?1:-1,sameSide:!i,
      levels:i?[street,hall]:[hall,platform],travel:i?6:14,atBottom:true,
      name:'Niittykumpu · Hissi',cab:'Hissikori',
      destinations:i?['Niitty A, C · 1','Ticket hall −1']:['Ticket hall −1','Metro −3']},[x,z],[Math.cos(angle-yaw),Math.sin(angle-yaw)])
    // The lower shafts end beneath the mall's step-free approach.
    if(!i){
      const {obstructed}=car.contact
      car.contact.obstructed=(a,b)=>a[1]<hall+roof&&obstructed(a,b)
    }
    return car
  }))
  const releaseCovers=createUnderpassCovers(group,quality),releaseStreet=createMallStreet(group)
  group.add(view.group,...cars.map(car=>car.group))
  const first=banks[0]
  const contains=([x,y,z]:Point)=>{
    if(Math.abs(y-platform)>.01)return true
    const p=local(x,z),[d,w]=along(p,first.at(0),first.yaw)
    return d>=-1.7&&d<first.run+.25&&Math.abs(w)<3.15||lifts[0].some(base=>{
      const [a,b]=along(p,base,.96)
      return Math.abs(a)<1.45&&Math.abs(b)<1.32
    })
  }
  const walk:MappedStationWalk={contains,contact:hallContact(cars,contains,
    (from,x,z)=>{
      const p=local(x,z),[u,v]=p,y=from[1],lane=belt(p,y)
      if(lane)return lane.height
      if(Math.abs(y-platform)<.15){
        const [d,w]=along(p,first.at(0),first.yaw)
        if(d<0&&d>=-1.71&&Math.abs(w)<2.47)return platform
        for(const base of lifts[0]){
          const [a,b]=along(p,base,.96)
          if(a> -1.46&&a< -1.15&&Math.abs(b)<1.32)return platform
        }
        return
      }
      if(y>3.5&&(v<=portals[0].z||v>=portals[1].z)){
        const index=v<0?0:1,{end,y:h,z:start,side}=portals[index]
        if((v-end)*side<=0){
          if(Math.abs(u-21)<(Math.abs(v-end)<.4?1.9:3.1))return street+(h-street)*(v-start)/(end-start)
          return
        }
        const {point:q}=niittykumpuDoors[index]
        const lateral=(x-q.x)*Math.cos(q.bearing)+(z-q.z)*Math.sin(q.bearing)
        if(Math.abs(lateral)>1.6)return
        const pose={x:from[0],y,z:from[2]}
        if(ground.move(pose,x-pose.x,z-pose.z))return pose.y
        return
      }
      if(Math.abs(y-hall)<.15&&u< -59&&passageFixtures.some(f=>
        Math.abs(u-f.x)<f.width/2+.24&&Math.abs(v-f.z)<f.depth/2+.24))return
      if(Math.abs(y-hall)<.15&&[-7.3,-.6].some(a=>Math.abs(u-a)<.46&&v>5.55&&v<7.42))return
      if(Math.abs(y-street)<.15&&[18.5,23.5].some(a=>Math.abs(u-a)<.44&&[-5,1,7].some(b=>
        !(a===18.5&&b===1)&&Math.abs(v-b)<.44)))return
      return view.floors.find(f=>Math.abs(y-f.y)<.15&&insideFloor(f,u,v))?.y
    },([x,y,z])=>belt(local(x,z),y))}
  const thresholds=niittykumpuDoors.map(({point:p}):StreetThreshold=>({point:[p.x,p.y,p.z],outward:p.bearing,halfWidth:1.85}))
  return {station:station.id,group,walk,openings,points:niittykumpuDoors.map(d=>d.point),thresholds,
    crossing(from:Point,to:{x:number;y:number;z:number},inward:boolean){
      return niittykumpuDoors.find((_,i)=>crossedStreetPortal(thresholds[i],from,[to.x,to.y,to.z],inward))?.entrance
    },
    streetSight:([,y]:Point)=>y>3,
    update(eye:{x:number;z:number},seconds:number){
      group.visible=Math.hypot(eye.x-x0,eye.z-z0)<300
      if(group.visible)view.update(seconds)
    },
    dispose(){group.removeFromParent();releaseCovers();releaseStreet();view.dispose();for(const car of cars)car.dispose()},
  }
}
