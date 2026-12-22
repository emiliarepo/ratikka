import {Group,type Scene} from 'three'
import type {Ground} from '../../../town/ground/spatial.js'
import type {MetroData} from '../../../travel/metro/data.js'
import type {NativeStreetDoor} from '../admission/native-activation.js'
import type {NativeStreetFactoryGroup} from '../admission/native-release-factory.js'
import {crossedStreetPortal,streetPortalSupport,type StreetPortal,type StreetPortals} from '../../parts/access/street-portal.js'
import type {WalkPose} from '../../parts/access/walk-surface.js'
import type {Point,Station} from '../../parts/platforms/frame.js'
import {createTapiola,exactNativeTapiolaRoom} from './index.js'
import {fitsHApproach,hApproachCell,hApproachPavement,hApproachRoute,hApproachThreshold} from './h-approach.js'
import {helmakujaDeck} from './h-deck.js'
import {isTapiolaH,tapiolaH} from './h-route.js'
import {tapiolaId} from './layout.js'

export const tapiolaHDepthRole='tapiola-h-depth' as const
export const tapiolaHReviewDoor:Omit<NativeStreetDoor,'renderer'>&{renderer:typeof tapiolaHDepthRole}={
  entrance:tapiolaH,station:tapiolaId,label:'H',surfaceKey:'15-0',threshold:hApproachThreshold,
  owner:{kind:'packed',packedId:tapiolaH},renderer:tapiolaHDepthRole,
}
type CityH={
  readonly ground:Ground
  readonly layers:{readonly bridges:Group;readonly landmarks:Group}
  readonly tapiola?:ReturnType<typeof helmakujaDeck>
  readonly tapiolaRoom?:ReturnType<typeof createTapiola>
}
type HOwner={readonly station:Station;fit?:{scene:Scene;city:CityH}}
const sources=new WeakMap<StreetPortal,HOwner>()
function inside(at:Point){
  const {point,outward,halfWidth}=hApproachThreshold,dx=at[0]-point[0],dz=at[2]-point[2]
  return Math.abs(dx*Math.sin(outward)-dz*Math.cos(outward))<=.84&&
    Math.abs(dx*Math.cos(outward)+dz*Math.sin(outward))<=halfWidth-.22&&Math.abs(at[1]-point[1])<=.17
}
function mounted({scene,city}:NonNullable<HOwner['fit']>,station:Station,owner:StreetPortal){
  const {tapiola:deck,tapiolaRoom:room,layers,ground}=city
  return owner.group.parent===scene&&layers.bridges.parent===scene&&layers.landmarks.parent===scene&&
    !!deck?.approach&&deck.group.parent===layers.bridges&&deck.approach.group.parent===deck.group&&
    ground.tapiola===deck&&!!room&&exactNativeTapiolaRoom(room,station)===room.group&&room.group.parent===layers.landmarks
}

/** Roster token and narrow contact only. CityView builds its normal H
 * deck and room exactly once; the portal factory never duplicates them. */
export const tapiolaHFactory:NativeStreetFactoryGroup={
  name:'tapiola-original-helmakuja',
  entrances:[tapiolaH],
  build(_quality,stations){
    const station=stations.find(isTapiolaH)
    if(!station)throw Error('Missing original Helmakuja H island and doorway')
    const group=new Group(),source:HOwner={station}
    group.name='Helmakuja H exact threshold on original Stage'
    const first=hApproachRoute[0]
    const portal:StreetPortal={
      ...tapiolaHReviewDoor,group,
      streetStart:hApproachPavement,streetStartBearing:Math.atan2(first[0]-hApproachPavement[0],hApproachPavement[2]-first[2]),
      streetName:'Rossinmäenpolku · Helmakuja',roomName:'Helmakuja H',
      contains:inside,terrainCut:()=>'',
      streetSurface(x,z,y){
        const fit=source.fit
        if(Number.isFinite(y)||!fit||!mounted(fit,station,portal)||!fit.city.ground.tiles.has(hApproachCell))return
        const height=hApproachThreshold.point[1]
        if(Math.hypot(x-hApproachThreshold.point[0],z-hApproachThreshold.point[2])<2.2)
          return fit.city.tapiola?.surface(x,z,height)??undefined
      },
      contact:{floor(from,x,z){
        const fit=source.fit
        if(!fit||!inside([x,from[1],z])||!mounted(fit,station,portal)||!fit.city.ground.tiles.has(hApproachCell))return
        const floor=fit.city.ground.surface(x,z,from[1])
        if(floor.kind==='helmakuja'&&!floor.blocked&&!floor.missing&&Math.abs(floor.y-from[1])<=.12)return floor.y
      },obstructed:(from,to)=>inside(to)&&portal.contact.floor(from,to[0],to[2])===undefined},
      join:(scene:Scene,data:MetroData,city:CityH)=>attachTapiolaHStageOwner(portal,scene,data,city),
      update(){},dispose(){source.fit=undefined;group.removeFromParent()},
    }
    sources.set(portal,source)
    return [portal]
  },
}

/** Return the one pre-approved factory leaf before CityView assembly.
 * Caller has to supply the actual staged source-role verifier. */
export function sourceTapiolaHStageFit(registry:StreetPortals|undefined,scene:Scene,data:MetroData,
  rendererStaged:(door:StreetPortal)=>boolean){
  if(!data.helmakuja||!fitsHApproach({helmakuja:data.helmakuja,stations:data.stations}))return
  const door=registry?.atStation(tapiolaId).find(d=>d.entrance===tapiolaH),subject=door&&sources.get(door)
  if(door&&subject&&data.stations.includes(subject.station)&&(door.group.parent===null||door.group.parent===scene)&&
     registry?.canEnter(tapiolaH)&&rendererStaged(door))return door
}

/** Bind only the original already-mounted CityView provider and exact
 * room. Physical passage activation remains a separate normal crossing. */
export function attachTapiolaHStageOwner(portal:StreetPortal,scene:Scene,data:MetroData,city:CityH){
  const source=sources.get(portal),fit={scene,city}
  if(!source||!data.stations.includes(source.station)||!mounted(fit,source.station,portal))return false
  if(source.fit&&(source.fit.city!==city||source.fit.scene!==scene))return false
  if(city.tapiolaRoom)city.tapiolaRoom.streetGroup=portal.group
  source.fit=fit
  return true
}
export function sourceTapiolaHOrigin(registry:StreetPortals|undefined,scene:Scene,data:MetroData,id:string|undefined,
  viaStreet:boolean,rendererOwns:(door:StreetPortal)=>boolean){
  if(id!==tapiolaH||!viaStreet)return
  const portal=sourceTapiolaHStageFit(registry,scene,data,rendererOwns),source=portal&&sources.get(portal)
  if(portal&&source?.fit?.scene===scene&&mounted(source.fit,source.station,portal)&&source.fit.city.ground.tiles.has(hApproachCell))return portal
}
export function sourceTapiolaHInward(portal:StreetPortal,from:Point,walker:WalkPose){
  return sources.has(portal)&&crossedStreetPortal(portal.threshold,from,[walker.x,walker.y,walker.z],true)&&
    streetPortalSupport(portal.contact,walker)
}
