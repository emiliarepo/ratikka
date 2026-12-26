import {initialLevel} from '../../../render/levels.js'
import {stationRoom,type Site} from '../../room.js'
import {registerHallDoors} from '../west/registration.js'
import {hallContact,insideFloor} from '../west/contact.js'
import {Group} from 'three'
import {eastDoors,eastHall} from './east.js'
import {crossedStreetPortal,joinStationContact,type StreetThreshold} from '../../parts/access/street-portal.js'
import {movingStairs} from '../../parts/hall/flights.js'
import {hallLift} from '../../parts/hall/room.js'
import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import type {Point,Station} from '../../parts/platforms/frame.js'
import {westAxis,westBanks,westDoors,westEdge,westLevels,westLifts,westMouths,westPlan} from './west.js'
import {createMatinkylaWest} from './west-view.js'
import {createMatinkylaStreet} from './street-view.js'
import {fitMatinkylaTile,matinkylaTerrainCut} from './west-openings.js'
export {fitMatinkylaWestTile,matinkylaWestTerrainCut,fitMatinkylaTile,matinkylaTerrainCut} from './west-openings.js'

export const sea=()=>'if(vSurface.x < -11560. && vSurface.x > -11660. && vSurface.z > 1115. && vSurface.z < 1175.)discard;'+
  'if(vSurface.x > -11438. && vSurface.x < -11405. && vSurface.z > 1045. && vSurface.z < 1090.)discard;'
const [platform,,hall,street]=westLevels
const [x0,,z0]=westAxis.world(0,0,0)
const belt=movingStairs(westBanks.map(bank=>({...bank,axis:westAxis})))

export function westHall(stations:readonly Station[],quality:'light'|'high'){
  return build(stations,quality,false)
}

export function matinkylaRoom(stations:readonly Station[],quality:'light'|'high'){
  return build(stations,quality,true)
}

export async function open({stations,quality}:Site){
  return stationRoom({...matinkylaRoom(stations,quality),street:{cut:matinkylaTerrainCut,fitTile:fitMatinkylaTile}})
}

function build(stations:readonly Station[],quality:'light'|'high',isoOmena:boolean){
  const doors=isoOmena?[...westDoors,...eastDoors]:westDoors
  const station=registerHallDoors(stations,'2000106',doors.map(d=>d.entrance))
  const view=createMatinkylaWest(quality)
  const {group,floors}=view
  const lifts=westLifts.flatMap((pair,i)=>pair.map(({u,v})=>{
    return hallLift(westAxis,u,v,{width:1.04,depth:1.15,door:.77,
      levels:i?[street,hall]:[hall,platform],travel:i?6:14,
      name:'Matinkylä · Hissi',cab:'Hissikori',
      destinations:i?['D / E','Ticket hall']:['Ticket hall','Metro']})
  }))
  // The cars use world coordinates. Keep them outside the rotated hall.
  const root=new Group()
  const east=isoOmena?eastHall(quality,quality==='light'&&initialLevel.compact):undefined
  if(east)root.add(east.group)
  const releaseStreet=isoOmena?createMatinkylaStreet(root):undefined
  root.add(group,...lifts.map(l=>l.group))
  const contains=([x,,z]:Point)=>{
    const [u,v]=westPlan(x,z)
    return u>westEdge(v)-.7
  }
  const walk:MappedStationWalk={contains,contact:hallContact(lifts,contains,
    (from,x,z)=>{
      const y=from[1],[u,v]=westPlan(x,z)
      const lane=belt([x,y,z])
      if(lane)return lane.height
      if(Math.abs(y-platform)<.15&&u>westEdge(v)-.85&&u<=westEdge(v)+.01&&v> -5.58&&v<4.86)return platform
      if(Math.abs(y-street)<.25){
        const {D,E}=westMouths
        if(u>=111.85&&u<121.5&&v>D.left+.3&&v<D.right-.3)
          return street+(D.grade-street)*Math.min(1,(u-111.85)/(D.lip-111.85))
        if(v<=15.47&&v>7&&u>E.left+.3&&u<E.right-.3)
          return street+(E.grade-street)*Math.min(1,(15.47-v)/(15.47-E.lip))
      }
      // Share the rendered floor outlines, leaving the open edges traversable.
      for(const floor of floors){
        if(Math.abs(y-floor.y)>.15)continue
        if(floor.y===hall&&[65.6,72,78,84].some(a=>Math.abs(u-a)<.47&&Math.abs(v-25.9)<.47))continue
        if(insideFloor(floor,u,v))return floor.y
      }
    },belt)}
  const combined:MappedStationWalk=east?{
    contains:p=>contains(p)||east.walk.contains(p),
    contact:joinStationContact(east.walk.contact,walk.contact),
  }:walk
  const thresholds=doors.map(({point:p}):StreetThreshold=>({point:[p.x,p.y,p.z],outward:p.bearing,
    halfWidth:p.label==='D'?2.9:p.label==='E'?2.5:p.label==='A'?2.38:1.65}))
  return {station:station.id,group:root,residency:east?.residency,openings:[],walk:combined,points:doors.map(d=>d.point),thresholds,
    crossing(from:Point,to:{x:number;y:number;z:number},inward:boolean){
      return doors.find((_,i)=>crossedStreetPortal(thresholds[i],from,[to.x,to.y,to.z],inward))?.entrance
    },
    streetSight:([,y]:Point)=>y>3,
    update(eye:{x:number;z:number},seconds:number){
      root.visible=Math.hypot(eye.x-x0,eye.z-z0)<300
      if(root.visible){view.update(seconds);east?.update(seconds)}
    },
    dispose(){root.removeFromParent();releaseStreet?.();view.dispose();east?.dispose();for(const lift of lifts)lift.dispose()},
  }
}
