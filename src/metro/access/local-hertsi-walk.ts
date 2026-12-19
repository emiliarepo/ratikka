import type {Group,Scene} from 'three'
import {cellKey,hydrate,type Ground} from '../../core/spatial.js'
import type {MetroData} from '../data.js'
import {decodeEastAsset,eastAccess,eastPortal,nativeStreetPair} from '../east-access/contract.js'
import {doorwayOffsets,HERTSI,type AccessRoute} from '../east-access/geometry.js'
import {releaseHash,type MetroReleaseFiles} from '../east-access/release.js'
import type {EasternScene} from '../east-access/scene.js'
import {HERTSI_PORTALS} from '../hertsi/survey.js'
import type {Point} from '../stations/frame.js'
import {crossedStreetPortal,type StreetThreshold} from './street-portal.js'

const cell='24_-15',tileRole='tiles/24_-15.rc'
const leaves=Object.values(HERTSI_PORTALS)
const bounds=Object.freeze({lateral:.31,exterior:.67})
const at=(r:AccessRoute,s:number):Point=>[r.street[0]+s*Math.sin(r.outward),r.street[1],
  r.street[2]-s*Math.cos(r.outward)]
const threshold=(r:AccessRoute,s:number):StreetThreshold=>({point:at(r,s),outward:r.outward,halfWidth:bounds.lateral+.220001})
const supported=(ground:Ground,[x,y,z]:Point,maxDelta:number)=>{
  const h=ground.surface(x,z,y)
  return !h.blocked&&!h.missing&&h.kind!=='water'&&h.source!=='east-access'&&Math.abs(h.y-y)<=maxDelta
}
function crosses(route:AccessRoute,gate:StreetThreshold,from:Point,to:Point,inbound:boolean){
  if(![...from,...to].every(Number.isFinite)||Math.hypot(to[0]-from[0],to[2]-from[2])>.40||
     [from,to].some(p=>Math.abs(doorwayOffsets(route,p).d)>bounds.lateral+1e-6))return false
  return crossedStreetPortal(gate,from,to,inbound)
}

/** Runtime-only (no checkpoint or boarding grant); each entry/exit belongs
 * to one physical leaf of the already-mounted original hall and island. */
export interface LocalHertsiWalkLeaf {
  readonly route:AccessRoute
  readonly shape:NonNullable<ReturnType<EasternScene['walker']>>
  readonly exitGate:StreetThreshold
  active():boolean
  platform(foot:Point,to?:Point):boolean
  returns(from:Point,to:Point):boolean
}
type MountedHertsiWalk={
  readonly leaves:readonly LocalHertsiWalkLeaf[]
  crossed(from:Point,to:Point):LocalHertsiWalkLeaf|undefined
}

export function prepareLocalHertsiWalk(files:MetroReleaseFiles,data:MetroData,scene:Scene){
  return prepareHertsiWalk(files,data,scene,false)
}
export function prepareSourceHertsiWalk(files:MetroReleaseFiles,data:MetroData,scene:Scene){
  return prepareHertsiWalk(files,data,scene,true)
}
async function prepareHertsiWalk(files:MetroReleaseFiles,data:MetroData,scene:Scene,scoped:boolean){
  const {hertsiFormationDraftContract:pin}=await import('../hertsi/formation-draft.js')
  const content=eastAccess(data),signed=nativeStreetPair(data)
  if(!content||(!scoped&&files.revision!==pin.sourceArchive)||signed?.revision!==files.revision||
     signed.appSource!==files.appSource||signed.companion!==files.hashMap['metro-world.rc']||
     files.hashMap['city.json']!==pin.manifest||files.hashMap['metro.rc']!==pin.metro||content.pack!==pin.metro||
     files.hashMap[tileRole]!==pin.tiles['tiles/24_-15.rc'])throw Error('Herttoniemi original walking archive changed')
  const bytes=await files.checked(tileRole)
  if(await releaseHash(bytes)!==pin.tiles['tiles/24_-15.rc'])throw Error('Herttoniemi original walking tile changed')
  const original=hydrate(await decodeEastAsset(bytes))
  if(original.key!==cell||original.buildings.filter(x=>x.id==='b743328').length!==1||
     original.walls?.filter(([id])=>id==='b743328').length!==1)throw Error('Herttoniemi original west hall shell missing')
  const routes=leaves.map(p=>{
    const route=eastPortal(data,p.id,0),opposed=eastPortal(data,p.id,1)
    if(!route||!opposed||route.station!==HERTSI||opposed.station!==HERTSI||route.lift||opposed.lift||route.door!==p.label||
       route.street.some((v,i)=>v!==p.position[i])||route.street.some((v,i)=>v!==opposed.street[i])||
       route.landing.some((v,i)=>v!==opposed.landing[i])||cellKey(route.street[0],route.street[2])!==cell)
      throw Error('Missing original Herttoniemi leaf: '+p.id)
    return route
  })
  let cached:MountedHertsiWalk|undefined
  let live:{atlas:EasternScene;ground:Ground;landmarks:Group}|undefined
  return Object.freeze({
    mounted(d:MetroData,atlas:EasternScene,ground:Ground,stage:Scene,landmarks:Group){
      const artwork=atlas.hertsiArtwork
      const inStage=()=>!!artwork&&d===data&&stage===scene&&(scoped||ground.eastAccess===atlas.street)&&
        landmarks.parent===scene&&atlas.group.parent===landmarks&&artwork.parent===atlas.group
      if(!inStage())return
      if(live)return live.atlas===atlas&&live.ground===ground&&live.landmarks===landmarks?cached:undefined
      const pairs=routes.map(route=>{
        const shape=atlas.walker(HERTSI,route,ground)
        if(!shape||!atlas.platform(HERTSI,route.deck,route.landing))throw Error('Original Herttoniemi contact absent')
        const entry=threshold(route,0),exitGate=threshold(route,bounds.exterior)
        const owner:LocalHertsiWalkLeaf=Object.freeze({route,shape,exitGate,
          active:inStage,
          platform(foot:Point,to?:Point){return inStage()&&atlas.platform(HERTSI,route.deck,foot,to)},
          returns(from:Point,to:Point){return inStage()&&crosses(route,exitGate,from,to,false)&&supported(ground,to,.025)},
        })
        return {entry,owner}
      })
      live={atlas,ground,landmarks}
      return cached=Object.freeze({leaves:Object.freeze(pairs.map(p=>p.owner)),
        crossed(from:Point,to:Point){
          if(!inStage()||!ground.tiles.has(cell))return
          for(const {entry,owner} of pairs){
            if(!crosses(owner.route,entry,from,to,true)||!supported(ground,from,.025)||!supported(ground,to,.15))continue
            const y=owner.shape.floor(from,to[0],to[2])
            if(y!==undefined&&Math.abs(y-to[1])<=.15&&!owner.shape.obstructed(from,[to[0],y,to[2]]))return owner
          }
        }})
    }})
}
