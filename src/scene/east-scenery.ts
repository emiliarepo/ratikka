import {altered} from '../core/tuck.js'
import {Group} from 'three'
import {branchClearance} from '../stations/metro/mellunmaki/clearance.js'
import {approachCuts,approachFloor} from '../stations/parts/access/approach.js'
import {footprint} from '../stations/parts/access/footprint.js'
import {stationInterior,type StreetPortal} from '../stations/parts/access/street-portal.js'
import type {Point} from '../stations/parts/platforms/frame.js'
import {trainSpace} from '../stations/tunnel/train-space.js'
import type {MetroData,MetroDirection} from '../travel/metro/data.js'
import {createMellunmakiStations,createMellunmakiStructures} from '../stations/metro/mellunmaki/index.js'
import {vuosaariWalks} from '../stations/metro/vuosaari/game.js'
import {groundMesh,type Surroundings} from '../stations/metro/vuosaari/ground.js'
import {room} from '../stations/metro/vuosaari/room.js'
import {branchTracks} from '../stations/metro/vuosaari/scene.js'

export function easternScenery(name:'vuosaari'|'mellunmaki',branch:MetroData&{surroundings?:Surroundings},
                              joined:MetroDirection[],base:MetroDirection[],defer=false,
                              tracks:readonly MetroDirection[]=joined,line=branch.stations){
  const group=new Group()
  const directions=joined.map(d=>{
    const count=base[d.id].corridorSections!.length
    return altered(d,{corridorSections:d.id?d.corridorSections!.slice(0,-count):d.corridorSections!.slice(count)})
  })
  const taken=trainSpace(tracks)
  const updateTracks=branchTracks(directions,group,name==='vuosaari',defer,taken)
  if(name==='mellunmaki'){
    const stations=createMellunmakiStations(branch.stations,'15-0',directions,defer,line)
    group.add(createMellunmakiStructures(directions,taken).group)
    return {group,updateTracks,doors:stations.doors,walks:stations.walks,obstacles:stations.obstacles,update:stations.update}
  }
  const {layouts,mapped,obstacles}=vuosaariWalks(branch.stations.slice(1))
  const rooms=layouts.map(layout=>{
    const r=stationInterior(layout.world([layout.length/2,0,0]),defer,group=>room(layout,group,line))
    r.group.name=layout.station.fi
    return r
  })
  const doors:StreetPortal[]=[]
  for(const [i,r] of rooms.entries()){
    if(branch.surroundings){group.add(r.group);continue}
    const {station,world,local,base,ends,length,approach}=layouts[i],walk=mapped.get(station.id)!
    const entries=ends.flatMap(e=>e.entries.map(d=>({...d,stairs:d.side?undefined:e.stairs,under:d.y<base?e.streetLift:undefined})))
    const corner=(u:number,v:number):[number,number]=>{
      const [x,,z]=world([u,0,v])
      return [x,z]
    }
    const cuts=approachCuts(approach,world).map(c=>c.terrain)
    cuts.push(footprint([[corner(0,-10),corner(length,-10),corner(length,10),corner(0,10)]],
      base-1.6,base+4.4).terrain)
    const terrainCut=(x?:number,z?:number,size?:number)=>cuts.map(c=>c(x,z,size)).join('')
    function streetMove(from:Point,x:number,z:number){
      const [u,h,v]=local([x,from[1],z])
      for(const d of entries){
        const along=(d.side?v-d.z:u-d.x)*d.out,across=d.side?u-d.x:v-d.z
        const [depth,left,right]=d.apron??[7,-1.45,1.45]
        if(Math.abs(from[1]-d.y)<.2&&along>=-.15&&along<=depth&&across>=left&&across<=right)return d.y
      }
      const level=approachFloor(approach,u,h,v)
      if(level!==undefined)return base+level
    }
    function streetSurface(x:number,z:number,y:number){
      const level=streetMove([x,y,z],x,z)
      if(level!==undefined)return {x,y:level,z,kind:'metro-access',blocked:false}
    }
    for(const d of entries){
      // Vuosaari B opens on the lower lift apron, under the upper hall.
      // It is open for the whole width between the lift and the end of the paving.
      const middle=d.under?d.under.x+4.52:d.x
      const point=world([middle,d.y-base,d.under?d.z-2.6:d.z])
      const streetStart=world([middle+(d.side?0:d.out*2.7),d.y-base,d.z+(d.side?d.out*(d.under?5.3:2.7):0)])
      // The long stair from Vuosaari B comes up beside A. One line runs through both openings.
      const top=d.stairs&&world([d.x,d.y-base,d.stairs.z])
      const outward=top?Math.atan2(point[2]-top[2],point[0]-top[0]):Math.atan2(streetStart[0]-point[0],point[2]-streetStart[2])
      const secondOffset=top&&-Math.hypot(top[0]-point[0],top[2]-point[2])
      doors.push({station:station.id,label:d.label,entrance:d.id,surfaceKey:'15-0',roomName:station.fi,group:r.group,residency:r.residency,
        threshold:{point,outward,halfWidth:d.under?3.7:1.45,secondOffset},streetReach:62,streetStart,streetStartBearing:outward+Math.PI,
        ...walk,streetMove,streetSurface,terrainCut,update:r.update,dispose:r.dispose})
    }
  }
  if(branch.surroundings)group.add(groundMesh(branch.surroundings))
  else{
    // All doors of a station belong to one owner, so they must open the same buildings.
    const clearance=branchClearance(directions,'vuosaari',joined)
    for(const d of doors)if(d.group===doors[0].group)Object.assign(d,clearance)
  }
  return {group,updateTracks,doors,walks:mapped,obstacles,update(){for(const r of rooms)r.update(0)}}
}
