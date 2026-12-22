import {Group,type Scene} from 'three'
import type {Ground} from '../../../town/ground/spatial.js'
import type {MetroData} from '../../../travel/metro/data.js'
import type {NativeStreetDoor} from '../admission/native-activation.js'
import type {NativeStreetFactoryGroup} from '../admission/native-release-factory.js'
import {ownsNativeStreetRenderer} from '../admission/native-renderer.js'
import {crossedStreetPortal,streetPortalSupport,type StreetPortal,type StreetPortals} from '../../parts/access/street-portal.js'
import type {Point,Station} from '../../parts/platforms/frame.js'
import {exactNativeTapiolaRoom} from './index.js'
import {fitsHApproach,hApproachCell,hApproachPavement,hApproachRoute,hApproachThreshold} from './h-approach.js'
import {isTapiolaH,tapiolaH} from './h-route.js'
import {tapiolaId} from './layout.js'
import {tapiolaPlaces} from './scenery.js'

export const tapiolaHDepthRole='tapiola-h-depth' as const
export const tapiolaHReviewDoor:Omit<NativeStreetDoor,'renderer'>&{renderer:typeof tapiolaHDepthRole}={
  entrance:tapiolaH,station:tapiolaId,label:'H',surfaceKey:'15-0',threshold:hApproachThreshold,
  owner:{kind:'packed',packedId:tapiolaH},renderer:tapiolaHDepthRole,
}
type CityH={
  readonly ground:Ground
  readonly layers:{readonly bridges:Group;readonly landmarks:Group}
}
type HOwner={readonly station:Station;fit?:{portals:StreetPortals;data:MetroData;scene:Scene;city:CityH}}
const sources=new WeakMap<StreetPortal,HOwner>()
function inside(at:Point){
  const {point,outward,halfWidth}=hApproachThreshold,dx=at[0]-point[0],dz=at[2]-point[2]
  return Math.abs(dx*Math.sin(outward)-dz*Math.cos(outward))<=.84&&
    Math.abs(dx*Math.cos(outward)+dz*Math.sin(outward))<=halfWidth-.22&&Math.abs(at[1]-point[1])<=.17
}
function mounted({scene,city}:Pick<NonNullable<HOwner['fit']>,'scene'|'city'>,station:Station,owner:StreetPortal){
  const {layers,ground}=city,{deck,room}=tapiolaPlaces.get(ground)??{}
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
          return tapiolaPlaces.get(fit.city.ground)?.deck.surface(x,z,height)??undefined
      },
      contact:{floor(from,x,z){
        const fit=source.fit
        if(!fit||!inside([x,from[1],z])||!mounted(fit,station,portal)||!fit.city.ground.tiles.has(hApproachCell))return
        const floor=fit.city.ground.surface(x,z,from[1])
        if(floor.kind==='helmakuja'&&!floor.blocked&&!floor.missing&&Math.abs(floor.y-from[1])<=.12)return floor.y
      },obstructed:(from,to)=>inside(to)&&portal.contact.floor(from,to[0],to[2])===undefined},
      start:{x:hApproachPavement[0],y:hApproachPavement[1],z:hApproachPavement[2],bearing:1.32},
      join:(portals,scene,data,city)=>attachTapiolaHStageOwner(portal,portals,scene,data,city),
      enters:(from,walker)=>openTapiolaH(source)===portal&&
        crossedStreetPortal(portal.threshold,from,[walker.x,walker.y,walker.z],true)&&streetPortalSupport(portal.contact,walker),
      update(){},dispose(){source.fit=undefined;group.removeFromParent()},
    }
    sources.set(portal,source)
    return [portal]
  },
}

/** Bind only the original already-mounted CityView provider and exact
 * room. Physical passage activation remains a separate normal crossing. */
export function attachTapiolaHStageOwner(portal:StreetPortal,portals:StreetPortals,scene:Scene,data:MetroData,city:CityH){
  const source=sources.get(portal),fit={portals,scene,data,city}
  if(!source||!data.stations.includes(source.station)||!mounted(fit,source.station,portal))return false
  if(source.fit&&(source.fit.city!==city||source.fit.scene!==scene))return false
  const room=tapiolaPlaces.get(city.ground)?.room
  if(room)room.streetGroup=portal.group
  source.fit=fit
  return true
}

/** The door, while its room, its deck and the ground before it are all there. */
function openTapiolaH({station,fit}:HOwner){
  if(!fit)return
  const {portals,data,scene,city}=fit
  if(!data.helmakuja||!fitsHApproach({helmakuja:data.helmakuja,stations:data.stations}))return
  const door=portals.atStation(tapiolaId).find(d=>d.entrance===tapiolaH)
  if(door&&portals.canEnter(tapiolaH)&&ownsNativeStreetRenderer(portals,scene,data,door,tapiolaHDepthRole)&&
     mounted(fit,station,door)&&city.ground.tiles.has(hApproachCell))return door
}
