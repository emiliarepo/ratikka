import {type Steps} from '../../../core/works.js'
import type {Ground,StreetSurface} from '../../../town/ground/spatial.js'
import {stationInterior,StreetPortals,type StreetPortal} from '../../parts/access/street-portal.js'
import type {WalkPose} from '../../parts/access/walk-surface.js'
import type {Entrance,Point,Station} from '../../parts/platforms/frame.js'

function sameDoor(a:Entrance,b:Entrance){
  return a.id===b.id&&a.label===b.label&&a.x===b.x&&a.y===b.y&&a.z===b.z&&
    Object.keys(a).length===Object.keys(b).length&&Array.isArray(a.landing)&&
    a.landing.length===3&&b.landing.every((v,i)=>a.landing[i]===v)
}

export function registerHallDoors(stations:readonly Station[],id:string,doors:Entrance[]){
  const matches=stations.filter(s=>s.id===id)
  const station=matches[0]
  if(matches.length!==1||!Array.isArray(station.entrances))throw Error('Missing or ambiguous western station '+id)
  const installed=station.entrances
  if(!installed.length)station.entrances=structuredClone(doors)
  else if(installed.length!==doors.length||!doors.every(d=>installed.some(e=>e&&sameDoor(e,d))))
    throw Error('Unexpected western entrances at '+id)
  return station
}

export function connectHall(station:Station,ground:Ground,doors:StreetPortal[],dispose:()=>void,
  landing:(label:string)=>Point){
  const streets=new StreetPortals(doors,new Set([station.id]),new Set(['15-0']))
  const entrances=streets.doors.map(({entrance:id,label,threshold:{point:[x,y,z]}})=>
    ({id,label,x,y,z,landing:landing(label)}))
  const original=station.entrances
  registerHallDoors([station],station.id,entrances)
  const registered=station.entrances
  const previous=ground.passageSurface,pavement=ground.passageContact
  let active=true
  const surface:StreetSurface={
    surface:(x,z,y)=>previous?.surface(x,z,y)??(active?streets.surface(x,z,y):undefined),
    canSave:p=>(!active||!streets.surface(p.x,p.z,p.y))&&(previous?.canSave?.(p)??true),
    advanceStreetLifts:(p,dt)=>previous?.advanceStreetLifts?.(p,dt),
  }
  const move:NonNullable<Ground['passageContact']>=(from,x,z)=>
    pavement?.(from,x,z)??(active?streets.pavement(from,x,z):undefined)
  ground.passageSurface=surface
  ground.passageContact=move
  return {points:streets.mapPoints([]),thresholds:doors.map(d=>d.threshold),
    crossing(from:Point,to:WalkPose,inward:boolean){
      const door=streets.crossing(from,to,inward,station.id)
      return door&&entrances.find(e=>e.id===door.entrance)
    },
    dispose(){
      active=false
      if(station.entrances===registered)station.entrances=original
      if(ground.passageSurface===surface)ground.passageSurface=previous
      if(ground.passageContact===move)ground.passageContact=pavement
      dispose()
    }}
}

// Keep lift state and walk surfaces independent of the decorative station model.
// Its host also owns the transform, so evicting artwork never moves a lift.
export function hallView(station:Station,defer:boolean,build:()=>Steps<{group:import('three').Group;update(t:number):void;dispose():void}>){
  return stationInterior(station.platform[0],defer,function*(host){
    const model=yield* build()
    host.add(model.group)
    return model
  })
}
