import type {Group} from 'three'
import {footprint} from '../access/footprint.js'
import type {StreetPortal} from '../access/street-portal.js'
import type {MappedStationWalk} from '../journey.js'
import type {Point} from '../stations/frame.js'
import {apron,crossingHeight,myllypuro,kontula,mellunmaki,type Plan} from './plan.js'

const stationShells=new Map([
  [myllypuro,['bw22731698','bw144174848']],
  [kontula,['bw8041412','bw1254942148','bw1254942149']],
  [mellunmaki,['bw31731342','bw560036089']],
])

export function stationDoors(plan:Plan,group:Group,walk:MappedStationWalk,surfaceKey:string,
  update:(clock:number)=>void,dispose:()=>void,residency?:StreetPortal['residency']):StreetPortal[]{
  const {world,local,station,banks,oy}=plan
  const doors=banks.flatMap(b=>b.doors)
  function streetMove(from:Point,x:number,z:number){
    const [u,h,v]=local([x,from[1],z])
    const door=doors.find(d=>Math.abs(h-d.h)<.28&&apron(d,u,v))
    if(door)return oy+door.h
    for(const d of doors){
      const c=d.crossing
      if(!c||Math.abs(c.x-u)>1.95||v<c.from||v>c.to)continue
      const floor=crossingHeight(d,v)
      if(Math.abs(h-floor)<.28)return oy+floor
    }
  }
  function streetSurface(x:number,z:number,y:number){
    const level=streetMove([x,y,z],x,z)
    if(level!==undefined)return {x,y:level,z,kind:'metro-access',blocked:false}
  }
  function corner(u:number,v:number):[number,number]{
    const [x,,z]=world([u,0,v])
    return [x,z]
  }
  const cuts=banks.map(b=>footprint([[
    corner(b.l,b.back),corner(b.r,b.back),corner(b.r,b.front),corner(b.l,b.front),
  ]],oy+Math.min(0,b.h)-.1,oy+Math.max(0,b.h)+2.5).terrain)
  const width=plan.half+3.76
  const start=Math.min(plan.start,...banks.map(b=>b.l)),finish=Math.max(plan.finish,...banks.map(b=>b.r))
  cuts.push(footprint([[
    corner(start,-width),corner(finish,-width),corner(finish,width),corner(start,width),
  ]],oy-1.42,oy+4.4).terrain)
  const terrainCut=(x?:number,z?:number,size?:number)=>cuts.map(c=>c(x,z,size)).join('')
  return doors.map(d=>{
    const start=d.crossing?18:d.reach>15?d.reach-2:2.7
    const point=world([d.u,d.h,d.v])
    const streetStart=d.crossing?world([d.crossing.x,crossingHeight(d,d.v-start),d.v-start]):
      world([d.u+d.du*start,d.h,d.v+d.dv*start])
    const outside=world([d.u+d.du,d.h,d.v+d.dv])
    const outward=Math.atan2(outside[0]-point[0],point[2]-outside[2])
    return {station:station.id,label:d.label,entrance:d.id,surfaceKey,roomName:station.fi,group,
      replaces:stationShells.get(station.id),
      threshold:{point,outward,halfWidth:1.55},streetStart,streetStartBearing:Math.atan2(point[0]-streetStart[0],streetStart[2]-point[2]),
      contact:walk.contact,contains:walk.contains,blocksNativePlatformAt:walk.blocksNativePlatformAt,
      streetMove,streetSurface,terrainCut,update,dispose,residency}
  })
}
