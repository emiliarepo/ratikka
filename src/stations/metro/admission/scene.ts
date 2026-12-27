import {complete} from '../../../core/works.js'
import {Group} from 'three'
import {joinStationContact} from '../../parts/access/street-portal.js'
import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import type {siiliLiftMotion} from '../siilitie/lift.js'
import type {DepartureRoom} from '../../parts/displays/index.js'
import {hertsiDepartureScreens} from '../hertsi/access.js'
import {createHerttoniemiStudy} from '../hertsi/model.js'
import {hertsiArtworkVisible,hertsiHallTerrainFragment} from '../hertsi/hall-ground-render.js'
import {buildItisHalls,itisDepartureScreens} from '../itakeskus/halls.js'
import {buildItisPlatforms,itisPlatformObstacles} from '../itakeskus/platform.js'
import {buildItisInterchange} from '../itakeskus/surface.js'
import {buildItisStreetProof,itisProofSurface} from '../itakeskus/street-proof.js'
import {ITAKESKUS,itisLocal,itisDeckAt,itisHallAt} from '../itakeskus/layout.js'
import {siilitieSteps,siiliDepartureScreens} from '../siilitie/model.js'
import {siiliPublicFloor} from '../siilitie/surface.js'
import {siiliStudyLevels,siiliLocal,siiliMainBank,SIILITIE} from '../siilitie/survey.js'
import {escalatorHeight} from '../../parts/escalator/index.js'
import type {Point} from '../../parts/platforms/frame.js'
import {eastMeshProbe} from './mesh-probe.js'
import type {eastDockStudy} from './dock-study.js'
import type {Deck,Ground} from '../../../town/ground/spatial.js'
import {HERTSI,type AccessRoute} from './geometry.js'
import {hertsiCheckpointSeam,hertsiFloor,hertsiRawFoot} from './hertsi-ground.js'

export type EastLift=ReturnType<typeof siiliLiftMotion>
export interface EastPoseProof extends StationContact {
  checkpointSeam?(at:Point):boolean
  lift?(state:ReturnType<EastLift['state']>):void
}

export function easternAccessScene(...args:Parameters<typeof easternAccessSteps>){
  return complete(easternAccessSteps(...args))
}

export function* easternAccessSteps(quality:'high'|'light',trial?:ReturnType<typeof eastDockStudy>,withHertsi=false,hasCorridorRails=false,itisStreets=false){
  const group=new Group(),itis=new Group(),siili=yield* siilitieSteps(quality,undefined,trial?.siili)
  yield
  const halls=buildItisHalls(itis,quality)
  yield
  const disposeDeck=buildItisPlatforms(itis,quality,trial?.itis)
  yield
  const disposeStreet=buildItisStreetProof(itis,itisStreets)
  yield
  const disposeInterchange=buildItisInterchange(itis,quality==='high',false,itisStreets)
  group.add(itis,siili.group)
  yield
  const hertsi=withHertsi?createHerttoniemiStudy(quality,'all',trial?.hertsi,hasCorridorRails):undefined
  if(hertsi)group.add(hertsi.group)
  yield
  group.updateMatrixWorld(true)
  const i=eastMeshProbe(itis,halls.dynamic),s=siili.probe
  function siiliFloor(from:Point,x:number,z:number,signedBelts=false){
    const l=siiliStudyLevels,b=siiliMainBank,[u,,v]=siiliLocal([x,from[1],z])
    // Use the same continuous contact curve as the animated middle belt.
    // The .19m foot radius can straddle two treads separated by ~.21m.
    // The actual moving mesh must still corroborate the foot path.
    if(u>=b.upper&&u<=b.lower&&(signedBelts?b.lanes.some(l=>l!==b.centre&&Math.abs(v-l)<=.36):Math.abs(v-b.centre)<=.36)){
      const y=l.a+escalatorHeight(b.lower-u,b.lower-b.upper,l.rise)
      if(Math.abs(y-from[1])>.203||s.renderedFloor([x,y,z],x,z)===undefined)return
      return y
    }
    return s.contact(from,x,z)
  }
  yield
  const h=hertsi&&eastMeshProbe(hertsi.group,hertsi.dynamic)
  const westAndEastItisContact={...joinStationContact(halls.contact,{floor:i.contact,obstructed:i.body}),debug:i.debug}
  function hertsiContact(routes:readonly AccessRoute[],ground?:Pick<Ground,'surface'>){
    if(!hertsi||!h)return
    const approaches=ground?routes.map(route=>hertsiRawFoot(route,ground)):[]
    const backing=(from:Point,x:number,z:number)=>{
      for(const apron of approaches){
        const y=apron(from,x,z)
        if(y!==undefined)return y
      }
    }
    const engine=h
    return joinStationContact(hertsi.contact,{
      floor:(from,x,z)=>hertsiFloor(engine,from,x,z,backing),obstructed:engine.body,
    })
  }
  function room(id:string,routes:readonly AccessRoute[],ground:Pick<Ground,'surface'>):MappedStationWalk|undefined{
    if(!routes.length||!routes.every(r=>r.station===id))return
    if(id===SIILITIE)return {contact:siili.contact,contains:siili.contains}
    if(id===ITAKESKUS){
      const hall=westAndEastItisContact
      const contact={...hall,ownsFloor:(p:Point)=>hall.ownsFloor?.(p)||itisDeckAt(p)===undefined}
      return {contact,platformDeckAt:itisDeckAt,
        contains:p=>itisHallAt(p)!==undefined||contact.floor(p,p[0],p[2])!==undefined}
    }
    if(id===HERTSI){
      const contact=hertsiContact(routes,ground)
      if(contact)return {contact,contains:p=>contact.floor(p,p[0],p[2])!==undefined}
    }
  }
  function walker(id:string,route?:AccessRoute,ground?:Pick<Ground,'surface'>,signedBelts=false):EastPoseProof&{debug():string|undefined}|undefined{
    // All Itis mouths have distinct planes; their floors and body checks
    // belong to one Stage artwork/contact object, not a second hall copy.
    if(id===ITAKESKUS)return westAndEastItisContact
    if(id===SIILITIE)return {floor:(from,x,z)=>siiliFloor(from,x,z,signedBelts),obstructed:s.body,debug:s.debug,
      lift(state){siili.lift.update(state);siili.lift.group.updateMatrixWorld(true)}}
    if(id===HERTSI&&h){
      const contact=hertsiContact(route?[route]:[],ground)
      if(contact)return {...contact,debug:h.debug,...(route&&ground?{checkpointSeam:hertsiCheckpointSeam(route,ground)}:{})}
    }
  }
  function platform(id:string,direction:0|1,foot:Point,to?:Point){
    const engine=id===ITAKESKUS?i:id===SIILITIE?s:id===HERTSI?h:undefined
    const [x,y,z]=to??foot
    // These are both narrow strips separated by an active track and
    // published station walls; no cut across the far platform.
    if(id===ITAKESKUS){
      const offset=itisLocal([x,y,z])[2]
      if(direction===0?offset<14:offset>8.5)return false
    }
    const contact=engine?.contact([x,y,z],x,z)
    return contact!==undefined&&Math.abs(contact-y)<.035&&(!to||!engine!.body(foot,to))
  }
  const itisFloor=itisProofSurface()
  const street={surface(x:number,z:number,y:number):Deck|null{
    const at=itisFloor.surface(x,z,y)
    if(at)return {...at,source:'east-access',kind:'metro-access',object:street}
    const h=siiliPublicFloor([x,y,z],siiliStudyLevels)
    // Only the authored approach, not the upper hall, and only the
    // player's already-selected level. No automatic pickup from below.
    if(h===undefined||!Number.isFinite(y)||Math.abs(h-y)>.18)return null
    if(s.contact([x,h,z],x,z)===undefined)return null
    return {x,y:h,z,id:6,kind:'metro-access',object:street,source:'east-access',blocked:siili.streetBlocked([x,h,z])}
  }}
  const displayRooms:DepartureRoom[]=[
    {station:SIILITIE,group:siili.group,departureScreens:siiliDepartureScreens},
    {station:ITAKESKUS,group:itis,departureScreens:itisDepartureScreens},
  ]
  if(hertsi)displayRooms.push({station:HERTSI,group:hertsi.group,departureScreens:hertsiDepartureScreens})
  return {group,displayRooms,itisArtwork:itis,siiliArtwork:siili.group,hertsiArtwork:hertsi?.group,street,room,walker,platform,obstacles:siili.obstacles,
    crowdObstacles:[...itisPlatformObstacles(),...(hertsi?.crowdObstacles??[])],
    near:hertsi?hertsiHallTerrainFragment:undefined,
    animate(time:number){halls.update(time);siili.update(time);hertsi?.update(time);group.updateMatrixWorld(true)},
    updateStreet(eye:{x:number;y:number;z:number},time:number){
      this.visible(eye)
      if(itis.visible||siili.group.visible||hertsi?.group.visible)this.animate(time)
    },
    visible(eye:{x:number;y:number;z:number}){
      itis.visible=Math.hypot(eye.x-7300,eye.z+4488)<325
      siili.group.visible=Math.hypot(eye.x-5425,eye.z+3917)<240
      if(hertsi)hertsi.group.visible=hertsiArtworkVisible(eye.x,eye.z)
    },
    dispose(){group.removeFromParent();halls.dispose();disposeDeck();disposeStreet();disposeInterchange();siili.dispose();hertsi?.dispose();group.clear()},
  }
}
export type EasternScene=ReturnType<typeof easternAccessScene>
