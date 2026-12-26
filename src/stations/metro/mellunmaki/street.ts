import type {Group} from 'three'
import {footprint} from '../../parts/access/footprint.js'
import type {StreetPortal} from '../../parts/access/street-portal.js'
import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import type {Point} from '../../parts/platforms/frame.js'
import {approachCuts,approachFloor} from '../../parts/access/approach.js'
import {apron,glazed,myllypuro,kontula,mellunmaki,stationRoom,type Plan} from './plan.js'

/** Houses of the open data that a station model stands for. */
export const stationShells=new Map([
  [myllypuro,['bw22731698','bw144174848']],
  [kontula,['bw8041412','bw8041406','bw1254942148','bw1254942149']],
  [mellunmaki,['bw31731342','bw560036089']],
])

/** Upper halls project over the street. Only stairs and lifts need a cut down to the platform. */
export function hallOpenings({world,half,banks,oy}:Plan){
  function corner(u:number,v:number):[number,number]{
    const [x,,z]=world([u,0,v])
    return [x,z]
  }
  return banks.flatMap(({l,r,back,front,h})=>{
    const cut=(a:number,b:number,low:number,high:number)=>footprint([[
      corner(l,a),corner(r,a),corner(r,b),corner(l,b),
    ]],oy+low-.1,oy+high+2.5)
    if(h<=0)return [cut(back,front,h,0)]
    return [cut(back,front,h,h),cut(Math.max(back,-half),Math.min(front,half),0,h)]
  })
}

export function stationDoors(plan:Plan,group:Group,walk:MappedStationWalk,surfaceKey:string,
  update:(clock:number)=>void,dispose:()=>void,residency?:StreetPortal['residency']):StreetPortal[]{
  const {world,local,station,banks,oy,approach}=plan
  const doors=banks.flatMap(b=>b.doors)
  function streetMove(from:Point,x:number,z:number){
    const [u,h,v]=local([x,from[1],z])
    const door=doors.find(d=>Math.abs(h-d.h)<.28&&apron(d,u,v))
    if(door)return glazed(door,u,v)?false:oy+door.h
    const level=approachFloor(approach,u,h,v)
    if(level!==undefined)return oy+level
  }
  function streetSurface(x:number,z:number,y:number){
    const level=streetMove([x,y,z],x,z)
    if(typeof level==='number')return {x,y:level,z,kind:'metro-access',blocked:false}
  }
  const cuts=hallOpenings(plan).map(c=>c.terrain)
  cuts.push(stationRoom(plan).terrain)
  cuts.push(...approachCuts(approach,world).map(c=>c.terrain))
  const terrainCut=(x?:number,z?:number,size?:number)=>cuts.map(c=>c(x,z,size)).join('')
  return doors.map(d=>{
    const at=(out:number)=>world([d.u+d.du*out,d.h,d.v+d.dv*out])
    const point=at(d.out),streetStart=at(d.out+1.2),outside=at(d.out+1)
    const outward=Math.atan2(outside[0]-point[0],point[2]-outside[2])
    return {station:station.id,label:d.label,entrance:d.id,surfaceKey,roomName:station.fi,group,
      replaces:stationShells.get(station.id),
      threshold:{point,outward,halfWidth:d.halfWidth},streetReach:58,streetStart,streetStartBearing:Math.atan2(point[0]-streetStart[0],streetStart[2]-point[2]),
      contact:walk.contact,contains:walk.contains,blocksNativePlatformAt:walk.blocksNativePlatformAt,
      streetMove,streetSurface,terrainCut,update,dispose,residency}
  })
}
