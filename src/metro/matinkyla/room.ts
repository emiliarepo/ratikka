import {Group} from 'three'
import {orientedLift} from '../access/lift-car.js'
import {crossedStreetPortal} from '../access/street-portal.js'
import {escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {MappedStationWalk} from '../journey.js'
import type {Point,Station} from '../stations/frame.js'
import {westBanks,westDoors,westEdge,westLevels,westLifts,westMouths,westPlan,westWorld} from './west.js'
import {createMatinkylaWest} from './west-view.js'
export {fitMatinkylaWestTile,matinkylaWestTerrainCut} from './west-openings.js'

export const seaCut='if(vSurface.x < -11560. && vSurface.x > -11660. && vSurface.z > 1115. && vSurface.z < 1175.)discard;'
const [platform,,hall,street]=westLevels
const [x0,,z0]=westWorld([0,0,0]),[x1,,z1]=westWorld([1,0,0])
const axis:[number,number]=[x1-x0,z1-z0]

function belt(u:number,v:number,y:number){
  for(const bank of westBanks){
    const {from,to,low,high}=bank
    if(u<from||u>to)continue
    const lane=Math.round((v-bank.v)/1.8)
    if(Math.abs(lane)>1||Math.abs(v-bank.v-1.8*lane)>.5)continue
    const height=low+escalatorHeight(u-from,to-from,high-low)
    if(Math.abs(y-height)<.18)return {height,speed:(lane<0?-1:1)*escalatorSpeed(to-from,high-low)}
  }
}

export function westHall(stations:readonly Station[],quality:'light'|'high'){
  const station=stations.find(s=>s.id==='2000106')
  if(!station||station.entrances.length)throw Error('Expected the Matinkylä platform supplement')
  station.entrances=westDoors.map(d=>d.entrance)
  const view=createMatinkylaWest(quality,true)
  const {group,floors}=view
  const lifts=westLifts.flatMap((pair,i)=>pair.map(({u,v})=>{
    const [x,,z]=westWorld([u,0,v])
    return orientedLift({cx:0,cz:0,width:1.04,depth:1.15,door:.77,upperSide:1,
      levels:i?[street,hall]:[hall,platform],travel:i?6:14,atBottom:true,
      name:'Matinkylä · Hissi',cab:'Hissikori',hint:'Matinkylä · D/E',
      destinations:i?['D / E','Ticket hall']:['Ticket hall','Metro']},[x,z],axis)
  }))
  // The cars use world coordinates. Keep them outside the rotated hall.
  const root=new Group()
  root.add(group,...lifts.map(l=>l.group))
  const contains=([x,,z]:Point)=>{
    const [u,v]=westPlan(x,z)
    return u>westEdge(v)-.7
  }
  const walk:MappedStationWalk={contains,contact:{
    ownsFloor:contains,canSave:()=>false,
    floor(from,x,z){
      const y=from[1],[u,v]=westPlan(x,z)
      for(const lift of lifts){
        const h=lift.contact.floor(from,x,z)
        if(h!==undefined)return h
      }
      const lane=belt(u,v,y)
      if(lane)return lane.height
      if(Math.abs(y-platform)<.15&&u<=westEdge(v)+.01&&v> -5.58&&v<4.86)return platform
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
        let inside=false
        const {plan,open}=floor
        for(let i=0;i<plan.length;i++){
          const [a,b]=plan[i],[c,d]=plan[(i+1)%plan.length]
          if((b>v)!==(d>v)&&u<a+(v-b)*(c-a)/(d-b))inside=!inside
          if(open.includes(i))continue
          const t=Math.max(0,Math.min(1,((u-a)*(c-a)+(v-b)*(d-b))/((c-a)**2+(d-b)**2)))
          if(Math.hypot(u-a-t*(c-a),v-b-t*(d-b))<.24)return
        }
        if(inside)return floor.y
      }
    },
    obstructed:(p,q)=>lifts.some(l=>l.contact.obstructed(p,q)),
    advanceSupport(p,dt){
      let height
      for(const lift of lifts)height=lift.contact.advanceSupport!(p,dt)??height
      return height
    },
    interaction(p,apply){
      for(const lift of lifts){
        const cue=lift.contact.interaction!(p,apply)
        if(cue)return cue
      }
      if(contains(p))return {hint:'Matinkylä · D / E · Metro'}
    },
    carry([x,y,z]){
      const lane=belt(...westPlan(x,z),y)
      if(lane)return {x:axis[0]*lane.speed,z:axis[1]*lane.speed}
    },
  }}
  return {station:station.id,group:root,walk,points:westDoors.map(d=>d.point),
    crossing(from:Point,to:{x:number;y:number;z:number},inward:boolean){
      return westDoors.find(({point:p})=>crossedStreetPortal({
        point:[p.x,p.y,p.z],outward:p.bearing,halfWidth:p.label==='D'?2.9:2.5,
      },from,[to.x,to.y,to.z],inward))?.entrance
    },
    streetSight:([,y]:Point)=>y>3,
    update(eye:{x:number;z:number},seconds:number){
      root.visible=Math.hypot(eye.x-x0,eye.z-z0)<300
      if(root.visible)view.update(seconds)
    },
    dispose(){root.removeFromParent();view.dispose();for(const lift of lifts)lift.dispose()},
  }
}
