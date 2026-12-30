import type {Tile} from '../../../town/ground/spatial.js'
import type {StreetPortal} from '../../parts/access/street-portal.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import type {Point} from '../../parts/platforms/frame.js'
import {centralStreetStation} from './street-runtime.js'
import {createForumCrossingAccess,forumGAperture,forumGTerrainCut,forumGBuilding,
  forumGEntrances,mannerheimHTerrainCut,mannerheimHEntrance,forumCrossingApron} from './forum-crossing-access.js'

const profiles=[
  {d:forumGEntrances.west,label:'G',name:'Simonkatu · Forum Lasikulma west',shim:.72},
  {d:forumGEntrances.east,label:'G',name:'Mannerheimintie · Forum Lasikulma east',shim:.65},
  {d:mannerheimHEntrance,label:'H',name:'Mannerheimintie · Uusi ylioppilastalo',shim:0},
] as const
function project(d:typeof profiles[number]['d'],x:number,z:number){
  const [px,,pz]=d.point,[u,v]=d.outward,a=x-px,b=z-pz
  return {side:a*u+b*v,lateral:-a*v+b*u}
}
export function cutForumGroundFrontage(tile:Tile){
  return cutStreetShell(tile,{owner:forumGBuilding,tile:'-3_0',sourceFaces:555,
    sourceSha256:'597b89f275135fc075d4bb8fbb388daaef57e68db572d37ac5e01f0c3f2183d6',
    upright:{faces:869,sha256:'be78cf18d0895899bf447f0263be1260075b31b8e57876fd7c3c76184f38a543'},prisms:[forumGAperture]})
}
/** G West, G East and H share one real junction and must mount one mesh,
 * one terrain composer and one owner clip, not a component per planner pin. */
export function createForumCrossingStreetPortals(quality:'high'|'light'):readonly StreetPortal[]{
  const access=createForumCrossingAccess(quality)
  const terrainCut:StreetPortal['terrainCut']=(x,z,w)=>forumGTerrainCut(x,z,w)+mannerheimHTerrainCut(x,z,w)
  const streetSight=([x,y,z]:Point)=>profiles.some(({d})=>{
    const {side,lateral}=project(d,x,z)
    return Math.abs(lateral)<d.halfWidth+4.3&&side> -4.8&&side<4.0&&Math.abs(y-d.point[1])<2
  })
  const streetSurface:NonNullable<StreetPortal['streetSurface']>=(x,z,near)=>{
    for(const {d,shim} of profiles){
      if(!shim)continue
      const {side,lateral}=project(d,x,z)
      if(side<-.019||side>shim||Math.abs(lateral)>d.halfWidth-.23)continue
      const y=d.point[1]+side*d.grade
      if(!Number.isFinite(near)||Math.abs(near-y)<.23)
        return {x,y,z,blocked:false,kind:'paving',source:d.id,object:access}
    }
  }
  const streetMove:NonNullable<StreetPortal['streetMove']>=(from,x,z)=>{
    const h=mannerheimHEntrance,{side,lateral}=project(h,x,z)
    // The top of the stairs is reached via its plane and apron only.
    if(side<-.31&&side> -4.05&&Math.abs(lateral)<h.halfWidth+.15&&Math.abs(from[1]-h.point[1])<.30)return false
  }
  return profiles.map(({d,label,name,shim})=>({
    ...access,entrance:d.id,station:centralStreetStation,label,surfaceKey:'12-0',streetName:name,
    roomName:'Forum / Mannerheimintie',streetStart:forumCrossingApron(d,1.07),
    threshold:{point:d.point,outward:Math.atan2(d.outward[0],-d.outward[1]),halfWidth:d.halfWidth},
    facadeHalfWidth:d.halfWidth+.25,pavementApron:shim,
    terrainCut,streetSight,streetMove,streetSurface,fitTile:cutForumGroundFrontage,
  }))
}
