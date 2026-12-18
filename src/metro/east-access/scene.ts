import {Group} from 'three'
import {createHerttoniemiStudy} from '../hertsi/model.js'
import {hertsiArtworkVisible,hertsiHallTerrainFragment} from '../hertsi/hall-ground-render.js'
import {buildItisHalls} from '../itakeskus/halls.js'
import {buildItisPlatforms} from '../itakeskus/platform.js'
import {buildItisInterchange} from '../itakeskus/surface.js'
import {buildItisStreetProof,itisProofSurface} from '../itakeskus/street-proof.js'
import {ITAKESKUS,itisLocal} from '../itakeskus/layout.js'
import {createSiilitieStudy} from '../siilitie/model.js'
import {siiliPublicFloor} from '../siilitie/surface.js'
import {siiliStudyLevels,siiliLocal,siiliMainBank,SIILITIE} from '../siilitie/survey.js'
import {escalatorHeight} from '../escalator/index.js'
import type {Point} from '../stations/frame.js'
import {eastMeshProbe} from './mesh-probe.js'
import type {eastDockStudy} from './dock-study.js'
import type {Deck,Ground} from '../../core/spatial.js'
import {HERTSI,type AccessRoute} from './geometry.js'
import {hertsiCheckpointSeam,hertsiRawFoot} from './hertsi-ground.js'
import type {EastPoseProof} from './walk.js'

export function easternAccessScene(quality:'high'|'light',trial?:ReturnType<typeof eastDockStudy>,withHertsi=false,hasCorridorRails=false){
  const group=new Group(),itis=new Group(),siili=createSiilitieStudy(quality,undefined,trial?.siili),halls=buildItisHalls(itis,quality)
  const disposeDeck=buildItisPlatforms(itis,quality,trial?.itis)
  const disposeStreet=buildItisStreetProof(itis)
  const disposeInterchange=buildItisInterchange(itis,quality==='high',false)
  group.add(itis,siili.group)
  const hertsi=withHertsi?createHerttoniemiStudy(quality,'all',trial?.hertsi,hasCorridorRails):undefined
  if(hertsi)group.add(hertsi.group)
  group.updateMatrixWorld(true)
  const i=eastMeshProbe(itis),s=eastMeshProbe(siili.group,siili.lift.group)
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
  const h=hertsi&&eastMeshProbe(hertsi.group)
  const westAndEastItisContact={floor:i.contact,obstructed:i.body,debug:i.debug}
  function walker(id:string,route?:AccessRoute,ground?:Pick<Ground,'surface'>,signedBelts=false):EastPoseProof&{debug():string|undefined}|undefined{
    // All Itis mouths have distinct planes; their floors and body checks
    // belong to one Stage artwork/contact object, not a second hall copy.
    if(id===ITAKESKUS)return westAndEastItisContact
    const engine=id===SIILITIE?s:id===HERTSI?h:undefined
    if(!engine)return
    const raw=id===HERTSI&&route&&ground?{route,ground}:undefined
    const foot=raw?hertsiRawFoot(raw.route,raw.ground):undefined
    return {floor:id===SIILITIE?(from,x,z)=>siiliFloor(from,x,z,signedBelts):(from,x,z)=>engine.contact(from,x,z,foot),obstructed:engine.body,debug:engine.debug,
      ...(raw?{checkpointSeam:hertsiCheckpointSeam(raw.route,raw.ground)}:{}),
      ...(id===SIILITIE?{lift(state){siili.lift.update(state);siili.lift.group.updateMatrixWorld(true)}}:{})}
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
    return {x,y:h,z,id:6,kind:'metro-access',object:street,source:'east-access',blocked:false}
  }}
  return {group,itisArtwork:itis,siiliArtwork:siili.group,hertsiArtwork:hertsi?.group,street,walker,platform,obstacles:siili.obstacles,
    hertsiTerrainFragment:hertsi?hertsiHallTerrainFragment:undefined,
    animate(time:number){halls.update(time);siili.update(time);group.updateMatrixWorld(true)},
    visible(eye:{x:number;y:number;z:number}){
      itis.visible=Math.hypot(eye.x-7300,eye.z+4488)<325
      siili.group.visible=Math.hypot(eye.x-5425,eye.z+3917)<240
      if(hertsi)hertsi.group.visible=hertsiArtworkVisible(eye.x,eye.z)
    },
    dispose(){group.removeFromParent();halls.dispose();disposeDeck();disposeStreet();disposeInterchange();siili.dispose();hertsi?.dispose();group.clear()},
  }
}
export type EasternScene=ReturnType<typeof easternAccessScene>
