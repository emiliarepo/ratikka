import {complete,Room,works,type Work} from '../../../core/works.js'
import {Group} from 'three'
import {joinStationContact} from '../../parts/access/street-portal.js'
import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import type {siiliLiftMotion} from '../siilitie/lift.js'
import type {DepartureRoom} from '../../parts/displays/index.js'
import {hertsiDepartureScreens} from '../hertsi/access.js'
import {herttoniemiSteps} from '../hertsi/model.js'
import {hertsiHallTerrainFragment,hertsiMiddle,hertsiShown} from '../hertsi/hall-ground-render.js'
import {buildItisHallsSteps,itisDepartureScreens} from '../itakeskus/halls.js'
import {buildItisPlatformsSteps,itisPlatformObstacles} from '../itakeskus/platform.js'
import {buildItisInterchangeSteps} from '../itakeskus/surface.js'
import {buildItisStreetProofSteps,itisProofSurface} from '../itakeskus/street-proof.js'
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
import {hertsiCrowdObstacles,siiliObstacles} from './obstacles.js'
import {hertsiCheckpointSeam,hertsiFloor,hertsiRawFoot} from './hertsi-ground.js'

const itisMiddle:Spot=[7300,-4488],siiliMiddle:Spot=[5425,-3917]

export type EastLift=ReturnType<typeof siiliLiftMotion>
export interface EastPoseProof extends StationContact {
  checkpointSeam?(at:Point):boolean
  lift?(state:ReturnType<EastLift['state']>):void
}

export function easternAccessScene(...args:Parameters<typeof easternAccessSteps>){
  return complete(easternAccessSteps(...args))
}

/** What a station needs to be drawn and walked in. */
interface Built {readonly contact:StationContact;readonly probe:ReturnType<typeof eastMeshProbe>;update(time:number):void;dispose():void}
type Spot=readonly [number,number]
/** Metres round the middle of a station that hold all of its floors and walls. */
const EXTENT=400

/** A station that stands from the start, or with `defer` only while the eye is near. `show` is how far it is drawn. */
function* place<B extends Built>(group:Group,[u,w]:Spot,show:number,defer:boolean,build:(group:Group)=>Work<B>){
  let time=0
  const away=({x,z}:{x:number;z:number})=>Math.hypot(x-u,z-w)
  if(!defer){
    const live=yield* build(group)
    return {group,ready:true,at:():B|undefined=>live,get live():B|undefined{return live},
      visit(eye:{x:number;z:number}){group.visible=away(eye)<show},
      dispose(){live.dispose()}}
  }
  const room=new Room(group,()=>build(group),works,live=>{
    live.update(time)
    group.updateMatrixWorld(true)
  })
  return {group,ready:false,get live(){return room.live},
    /** The station for somebody who stands here. It is finished at once when the approach was too short. */
    at([x,,z]:Point){
      if(away({x,z})>EXTENT)return
      room.finish()
      return room.live
    },
    visit(eye:{x:number;z:number},clock:number){
      time=clock
      const distance=away(eye)
      room.visit(distance,distance<show)
      if(room.live)group.visible=distance<show
    },
    dispose(){room.drop()}}
}
/** The contact of a station that may not stand yet. */
const contactAt=(find:(at:Point)=>StationContact|undefined):StationContact=>({
  floor:(from,x,z)=>find(from)?.floor(from,x,z),
  obstructed:(from,to)=>!!find(from)?.obstructed(from,to),
  carry:at=>find(at)?.carry?.(at),
  advanceSupport:(at,dt)=>find(at)?.advanceSupport?.(at,dt),
  interaction:(at,apply)=>find(at)?.interaction?.(at,apply),
  canSave:at=>find(at)?.canSave?.(at)??true,
  ownsFloor:at=>!!find(at)?.ownsFloor?.(at),
})

export function* easternAccessSteps(quality:'high'|'light',trial?:ReturnType<typeof eastDockStudy>,withHertsi=false,hasCorridorRails=false,itisStreets=false,defer=false){
  const group=new Group()
  const siili=yield* place(new Group(),siiliMiddle,240,defer,function*(host){
    const model=yield* siilitieSteps(quality,undefined,trial?.siili)
    host.add(model.group)
    return model
  })
  yield
  const itis=yield* place(new Group(),itisMiddle,325,defer,function*(host){
    const halls=yield* buildItisHallsSteps(host,quality)
    yield
    const disposeDeck=yield* buildItisPlatformsSteps(host,quality,trial?.itis)
    yield
    const disposeStreet=yield* buildItisStreetProofSteps(host,itisStreets)
    yield
    const disposeInterchange=yield* buildItisInterchangeSteps(host,quality==='high',false,itisStreets)
    yield
    const probe=eastMeshProbe(host,halls.dynamic)
    return {probe,update:halls.update,
      contact:joinStationContact(halls.contact,{floor:probe.contact,obstructed:probe.body}),
      dispose(){halls.dispose();disposeDeck();disposeStreet();disposeInterchange()}}
  })
  group.add(itis.group,siili.group)
  yield
  const hertsi=withHertsi?yield* place(new Group(),hertsiMiddle,hertsiShown,defer,function*(host){
    const model=yield* herttoniemiSteps(quality,'all',trial?.hertsi,hasCorridorRails)
    host.add(model.group)
    yield
    return {...model,probe:eastMeshProbe(model.group,model.dynamic)}
  }):undefined
  if(hertsi)group.add(hertsi.group)
  yield
  group.updateMatrixWorld(true)
  const places=[itis,siili,...hertsi?[hertsi]:[]]
  function siiliFloor(from:Point,x:number,z:number,signedBelts=false){
    const live=siili.at(from)
    if(!live)return
    const l=siiliStudyLevels,b=siiliMainBank,[u,,v]=siiliLocal([x,from[1],z])
    // Use the same continuous contact curve as the animated middle belt.
    // The .19m foot radius can straddle two treads separated by ~.21m.
    // The actual moving mesh must still corroborate the foot path.
    if(u>=b.upper&&u<=b.lower&&(signedBelts?b.lanes.some(l=>l!==b.centre&&Math.abs(v-l)<=.36):Math.abs(v-b.centre)<=.36)){
      const y=l.a+escalatorHeight(b.lower-u,b.lower-b.upper,l.rise)
      if(Math.abs(y-from[1])>.203||live.probe.renderedFloor([x,y,z],x,z)===undefined)return
      return y
    }
    return live.probe.contact(from,x,z)
  }
  yield
  const westAndEastItisContact={...contactAt(at=>itis.at(at)?.contact),debug:()=>itis.live?.probe.debug()}
  function hertsiContact(routes:readonly AccessRoute[],ground?:Pick<Ground,'surface'>){
    if(!hertsi)return
    const approaches=ground?routes.map(route=>hertsiRawFoot(route,ground)):[]
    const backing=(from:Point,x:number,z:number)=>{
      for(const apron of approaches){
        const y=apron(from,x,z)
        if(y!==undefined)return y
      }
    }
    const made=new WeakMap<object,StationContact>()
    return contactAt(at=>{
      const live=hertsi.at(at)
      if(!live)return
      let contact=made.get(live)
      if(!contact)made.set(live,contact=joinStationContact(live.contact,{
        floor:(from,x,z)=>hertsiFloor(live.probe,from,x,z,backing),obstructed:live.probe.body,
      }))
      return contact
    })
  }
  function room(id:string,routes:readonly AccessRoute[],ground:Pick<Ground,'surface'>):MappedStationWalk|undefined{
    if(!routes.length||!routes.every(r=>r.station===id))return
    if(id===SIILITIE)return {contact:contactAt(at=>siili.at(at)?.contact),contains:p=>!!siili.at(p)?.contains(p)}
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
    if(id===SIILITIE)return {floor:(from,x,z)=>siiliFloor(from,x,z,signedBelts),
      obstructed:(from,to)=>!!siili.at(from)?.probe.body(from,to),debug:()=>siili.live?.probe.debug(),
      lift(state){
        const {live}=siili
        if(!live)return
        live.lift.update(state)
        live.lift.group.updateMatrixWorld(true)
      }}
    if(id===HERTSI&&hertsi){
      const contact=hertsiContact(route?[route]:[],ground)
      if(contact)return {...contact,debug:()=>hertsi.live?.probe.debug(),...(route&&ground?{checkpointSeam:hertsiCheckpointSeam(route,ground)}:{})}
    }
  }
  function platform(id:string,direction:0|1,foot:Point,to?:Point){
    const [x,y,z]=to??foot
    // These are both narrow strips separated by an active track and
    // published station walls; no cut across the far platform.
    if(id===ITAKESKUS){
      const offset=itisLocal([x,y,z])[2]
      if(direction===0?offset<14:offset>8.5)return false
    }
    const station=id===ITAKESKUS?itis:id===SIILITIE?siili:id===HERTSI?hertsi:undefined
    const probe=station?.at([x,y,z])?.probe,contact=probe?.contact([x,y,z],x,z)
    return !!probe&&contact!==undefined&&Math.abs(contact-y)<.035&&(!to||!probe.body(foot,to))
  }
  const itisFloor=itisProofSurface()
  const street={surface(x:number,z:number,y:number):Deck|null{
    const at=itisFloor.surface(x,z,y)
    if(at)return {...at,source:'east-access',kind:'metro-access',object:street}
    const h=siiliPublicFloor([x,y,z],siiliStudyLevels)
    // Only the authored approach, not the upper hall, and only the
    // player's already-selected level. No automatic pickup from below.
    if(h===undefined||!Number.isFinite(y)||Math.abs(h-y)>.18)return null
    const live=siili.at([x,h,z])
    if(live?.probe.contact([x,h,z],x,z)===undefined)return null
    return {x,y:h,z,id:6,kind:'metro-access',object:street,source:'east-access',blocked:live.streetBlocked([x,h,z])}
  }}
  const displayRooms:DepartureRoom[]=[
    {station:SIILITIE,group:siili.group,departureScreens:siiliDepartureScreens},
    {station:ITAKESKUS,group:itis.group,departureScreens:itisDepartureScreens},
  ]
  if(hertsi)displayRooms.push({station:HERTSI,group:hertsi.group,departureScreens:hertsiDepartureScreens})
  return {group,displayRooms,itisArtwork:itis.group,siiliArtwork:siili.group,hertsiArtwork:hertsi?.group,street,room,walker,platform,
    /** Whether a station stands, so that its floors can be checked before the player comes. */
    stands:(id:string)=>(id===ITAKESKUS?itis:id===SIILITIE?siili:hertsi)?.ready===true,
    obstacles:siiliObstacles,
    crowdObstacles:[...itisPlatformObstacles(),...(hertsi?hertsiCrowdObstacles:[])],
    near:hertsi?hertsiHallTerrainFragment:undefined,
    animate(time:number){for(const {live} of places)live?.update(time);group.updateMatrixWorld(true)},
    updateStreet(eye:{x:number;y:number;z:number},time:number){
      for(const place of places)place.visit(eye,time)
      if(places.some(place=>place.group.visible))this.animate(time)
    },
    dispose(){group.removeFromParent();for(const place of places)place.dispose();group.clear()},
  }
}
export type EasternScene=ReturnType<typeof easternAccessScene>
