import {Group,type Scene} from 'three'
import {accessPoints,createEntrances} from '../entrances/index.js'
import {passage} from '../passage/layout.js'
import {ownsNativeStreetRenderer,stagedNativeStreetRenderer} from '../access/native-renderer.js'
import {crossedStreetPortal,streetPortalSupport,type StreetPortal,type StreetPortalFactory,type StreetPortals} from '../access/street-portal.js'
import type {StationContact,WalkPose} from '../access/walk-surface.js'
import type {MetroData} from '../data.js'
import type {Point} from '../stations/frame.js'
import {keilaATestedCity} from './a-approach.js'
import {keilaGFits,keilaGPavement,keilaGThreshold} from './g-approach.js'
import {KEILA_G,KEILANIEMI} from './geometry.js'
import {drawKeilaPassage} from './interior.js'
import type {KeilaFit} from './plan.js'

const role='keilaniemi-g-depth'
interface NativeG {readonly portal:StreetPortal;readonly fit:KeilaFit}
const components=new WeakMap<StreetPortal,NativeG>()
/** This registered sill is not a station-wide mapped walking surface.
 * The existing signed G PassageWalk owns all the remaining movement. */
export const isKeilaGNativePassageMouth=(door:StreetPortal)=>components.has(door)
const coordinates=(x:number,y:number,z:number)=>{
  const [a,b,c]=keilaGThreshold.point,{outward}=keilaGThreshold
  const dx=x-a,dz=z-c,s=Math.sin(outward),n=Math.cos(outward)
  return {inside:-(dx*s-dz*n),lateral:dx*n+dz*s,height:y-b}
}

/** Only the straight fitted first 1.55 m of the G vestibule. Beyond
 * it the existing G PassageWalk owns the actual stair/bank/deck.
 * Outside it the unchanged city Ground/cycleway owns the pavement. */
export function keilaGSillContact(fit:KeilaFit):StationContact{
  const frame=fit.link.side(0)
  const floor=(from:Point,x:number,z:number)=>{
    const p=coordinates(x,from[1],z)
    if(![p.inside,p.lateral,p.height].every(Number.isFinite)||p.inside<0||p.inside>1.55||
       Math.abs(p.lateral)>keilaGThreshold.halfWidth-.22||Math.abs(p.height)>.17)return
    return frame.y
  }
  return {floor,obstructed:(from,to)=>{
    // Ground asks for obstacles slightly before the authored lip. Let
    // original city paving answer there; 'not our floor' is not a wall.
    const step=coordinates(...to)
    return step.inside>=0&&floor(from,to[0],to[2])===undefined
  }}
}

/** Reuse the exact privately proved pavilion, straight sill and original
 * side stair. This builder never opens the shared B landing to B, A or F. */
export const createKeilaGNativePortal:StreetPortalFactory=(quality,stations)=>{
  if(!keilaGFits(stations,keilaATestedCity))throw Error('Missing reviewed Keilaniemi G thresholds')
  const station=stations.find(s=>s.id===KEILANIEMI)!
  const door=accessPoints([station],false,false,true).find(p=>p.entrance===KEILA_G)!
  const fit=passage(station,door,0,false,true).keila
  if(!fit||fit.link.b!==KEILA_G)throw Error('Keilaniemi G side stair not owned by the original passage')
  const art=drawKeilaPassage(fit,station,quality),front=createEntrances([station],quality,(_,id)=>id!==KEILA_G,
    undefined,false,false,true)
  art.group.name='Keilaniemi G permanent public passage'
  front.group.name='Keilaniemi G original glass pavilion'
  const group=new Group()
  group.name='Keilaniemi G original Line 15 access'
  group.add(front.group,art.group)
  const contact=keilaGSillContact(fit)
  const portal:StreetPortal={
    entrance:KEILA_G,station:KEILANIEMI,label:'G',surfaceKey:'15-0',
    threshold:keilaGThreshold,streetStart:[keilaGPavement.x,5.40565,keilaGPavement.z],streetStartBearing:keilaGPavement.bearing,
    streetName:'Keilaranta / Kägelstranden',roomName:'Keilaniemi G passage',
    group,contact,contains:at=>contact.floor(at,at[0],at[2])!==undefined,
    // The pre-existing G fit in Stage still applies its exact wall, sea
    // and render-only terrain cut once, only for this bound or local fit.
    terrainCut:()=>'',update:art.update,
    dispose(){front.dispose();art.dispose();group.removeFromParent();group.clear()},
  }
  components.set(portal,{portal,fit})
  return [portal]
}

// Source geometry only. This does not register a renderer or give this
// component a claim in the current city.
export function exactKeilaGComponentFit(portal:StreetPortal,data:MetroData){
  if(!keilaGFits(data.stations,data.releaseWorld?.manifestSha256))return
  return components.get(portal)?.fit
}
function originalG(portals:StreetPortals|undefined,data:MetroData){
  if(!keilaGFits(data.stations,data.releaseWorld?.manifestSha256))return
  const door=portals?.atStation(KEILANIEMI).find(d=>d.entrance===KEILA_G)
  return door&&components.get(door)
}
export function sourceKeilaGStageFit(portals:StreetPortals|undefined,scene:Scene,data:MetroData){
  const owner=originalG(portals,data)
  return owner&&stagedNativeStreetRenderer(portals,scene,data,owner.portal,role)?owner:undefined
}
export function sourceKeilaGMounted(portals:StreetPortals|undefined,scene:Scene,data:MetroData){
  const owner=originalG(portals,data)
  return owner&&ownsNativeStreetRenderer(portals,scene,data,owner.portal,role)?owner:undefined
}

/** Physical stride, true current ground and a live component must agree.
 * This cannot be claimed through a menu, by a similarly named door, or
 * by an adjacent platform with the same packed lower landing. */
export function sourceKeilaGInward(portal:StreetPortal,from:Point,to:WalkPose,
  ground:{readonly y:number;readonly missing?:boolean;readonly blocked?:boolean;readonly kind?:string}){
  return components.has(portal)&&!ground.missing&&!ground.blocked&&ground.kind!=='water'&&
    Math.abs(ground.y-to.y)<.06&&crossedStreetPortal(portal.threshold,from,[to.x,to.y,to.z],true)&&
    streetPortalSupport(portal.contact,to)
}
