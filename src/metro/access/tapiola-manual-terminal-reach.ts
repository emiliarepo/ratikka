// Source-only receiver study: intentionally not imported by the coordinator.
// It reports physical reachability; it never places the walker or lens.
import {Raycaster,Vector3,type PerspectiveCamera,type Scene} from 'three'
import type {Session} from '../../core/session.js'
import {maxStep,radius} from '../../core/walls.js'
import type {MetroData} from '../data.js'
import {berthTolerance,type MetroJourney,type MetroStart} from '../journey.js'
import {m300DoorFrame,type M300Side} from '../m300/geometry.js'
import type {MetroFrame} from '../service.js'
import type {Point} from '../stations/frame.js'
import {fitsHApproach} from '../tapiola/h-approach.js'
import {isTapiolaH} from '../tapiola/h-route.js'
import {exactNativeTapiolaRoom} from '../tapiola/index.js'
import {exactOrdinaryManualLaunch} from './ordinary-manual-stage.js'
import {isExactLocalCorridorSeal,type LocalCorridorSeal} from './signed-local-corridor.js'

type Stage={
  readonly scene:Scene
  readonly camera:PerspectiveCamera
  readonly game:Pick<Session,'clock'|'metroSurfaceActive'|'walker'|'walking'>
}
type Scope={
  readonly seal:LocalCorridorSeal
  readonly metro:MetroData
  readonly room:object
  readonly stage:Stage
  readonly outer:Scene
}
type Witness={
  readonly frame:MetroFrame;readonly clock:number;readonly eye:PerspectiveCamera
  readonly slot:number;readonly side:M300Side
}
const contactDepth=.83 // Existing terminalFoot's inside-island contact depth; not a pose.
const sillStep=.18     // Existing terminalFoot's vertical limit; the rail berth interval is not enlarged.
const down=new Vector3(0,-1,0)

/** Arm on the same genuine ordinary launch as the existing coordinator.
 * The caller still needs continuous cab traversal and a real Stage lease
 * promotion; returning a witness here authorizes neither. */
export function prepareTapiolaTerminalReach(scope:Scope,j:MetroJourney,start:MetroStart){
  const {seal,metro,room,stage,outer}=scope
  if(!isExactLocalCorridorSeal(seal)||stage.scene===outer||start.direction!==1||
     !metro.helmakuja||!fitsHApproach({helmakuja:metro.helmakuja,stations:metro.stations}))return
  const launch=exactOrdinaryManualLaunch(metro,j,start),route=j.route
  const index=route.stops.length-1,target=route.stops[index],station=route.stations[index]
  if(!launch||target?.code!=='E0006'||target.station!=='2000103'||target.side!=='left'||
     !station||station.platforms||!metro.stations.includes(station)||!isTapiolaH(station))return
  const owner=exactNativeTapiolaRoom(room,station)
  if(!owner)return
  const mounted=()=>{
    if(!owner.visible||exactNativeTapiolaRoom(room,station)!==owner)return false
    let source=false
    for(let g=owner.parent;g;g=g.parent){
      if(!g.visible||g===outer)return false
      if(g===stage.scene)source=true
    }
    return source
  }
  if(!mounted())return
  const {run,offset}=launch
  const tolerance=berthTolerance(station,1,true),floorY=station.platform[0][1]
  const ray=new Raycaster()
  ray.near=1e-5
  function probe({frame:f,clock,eye,slot,side}:Witness){
    if(j.route!==route||j.direction!==1||j.mode!=='drive'||j.station!==station||
       f!==j.train||f.run!==run||f.offset!==offset||f.path||f.fitTail||
       f.stop!==index||f.next!==index||f.speed!==0||!Number.isFinite(f.s)||f.s>target.s||target.s-f.s>tolerance||
       eye!==stage.camera||![clock,...eye.position,...eye.quaternion].every(Number.isFinite)||
       clock!==j.clock||clock!==stage.game.clock||!stage.game.metroSurfaceActive||
       stage.game.walking||stage.game.walker||side!==target.side||!mounted())return
    if(!(f.doors>=.94&&f.doors<=1))return
    const door=m300DoorFrame(route,f.s,slot,side,f.doors) // The actual car's two bogies, not target.s.
    if(!door||Math.abs(door.sill.y-floorY)>sillStep||door.clearHalf<radius)return
    const {sill,out,forward,clearHalf}=door
    const eyeFromSill=eye.position.clone().sub(sill)
    const along=eyeFromSill.dot(forward),across=eyeFromSill.dot(out)
    if(Math.abs(along)>clearHalf-radius||across<-.90||across>.14||eyeFromSill.y<1.30||eyeFromSill.y>1.96)return
    const downOrigin=new Vector3()
    function floorAt(point:Vector3){
      ray.set(downOrigin.set(point.x,floorY+.16,point.z),down)
      ray.far=.28
      const hit=ray.intersectObject(owner!,true)[0]
      return hit!==undefined&&Math.abs(hit.point.y-floorY)<=.025
    }
    let largestGap=0
    for(const width of [-radius,0,radius]){
      const centre=sill.clone().addScaledVector(forward,along+width)
      const contact=centre.clone().addScaledVector(out,contactDepth),at:Point=[contact.x,floorY,contact.z]
      if(!j.nativePlatformFoot(1,index,at)||!floorAt(contact))return
      // Same bounded unsupported step as ordinary Ground: require real
      // floor within this distance; floor at the sill means overlap, not clearance.
      if(floorAt(centre)||!floorAt(centre.clone().addScaledVector(out,maxStep)))return
      let a=0,b=maxStep
      for(let i=0;i<12;i++){
        const mid=(a+b)/2
        if(floorAt(centre.clone().addScaledVector(out,mid)))b=mid
        else a=mid
      }
      largestGap=Math.max(largestGap,b)
      const bar=centre.clone().addScaledVector(out,.001)
      for(const height of [.10,.30,.60,1.20,1.70]){
        bar.y=floorY+height
        ray.set(bar,out)
        ray.far=contactDepth+.22
        if(ray.intersectObject(owner!,true).length)return
      }
    }
    return Object.freeze({station:target.station,code:target.code,direction:1 as const,side,slot,clock,
      actualS:f.s,short:target.s-f.s,verticalGap:Math.abs(door.sill.y-floorY),maxLateralGap:largestGap,
      openingHalf:clearHalf})
  }
  return probe
}
