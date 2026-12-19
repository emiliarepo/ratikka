import {AALTO,AALTO_TIETOTIE} from './layout.js'
import {aaltoAFits,aaltoATestedCity} from './a-approach.js'
import {crossedStreetPortal,type StreetThreshold} from '../access/street-portal.js'
import type {Tile} from '../../core/spatial.js'
import type {Point,Station} from '../stations/frame.js'

type XZ=readonly [number,number]
export const aaltoTietotieBuilding='bhsy101769295F'
export const aaltoTietotieRing=[
  [-6945.95,-1726.31],[-6922.15,-1747.78],[-6911.48,-1732.36],[-6925.15,-1722.86],
  [-6928.83,-1728.09],[-6939.17,-1718.79],[-6941.34,-1721.2],[-6944.35,-1718.48],
  [-6948.84,-1723.46],[-6945.83,-1726.17],
] as const
// Tietotie photographed recessed leaf, OSM n4104851062. Exterior height is
// a fit to the existing setts ending at the real door, not the +9.456 m
// mapped sidewalk triangle that bridges above the recess.
const mouth:Point=[-6946.543571,8.87,-1721.101977]
const [left,right]=[aaltoTietotieRing[7],aaltoTietotieRing[8]]
const yaw=Math.atan2(right[1]-left[1],right[0]-left[0]),sy=Math.sin(yaw),cy=Math.cos(yaw)
const lateral=([x,z]:XZ)=>(x-mouth[0])*cy+(z-mouth[2])*sy
const across=(u:number,s:number):XZ=>[mouth[0]+u*cy+s*sy,mouth[2]+u*sy-s*cy]
export const aaltoBThreshold:StreetThreshold={point:mouth,outward:yaw,halfWidth:1.25}
export const aaltoBCrossed=(from:Point,to:Point)=>crossedStreetPortal(aaltoBThreshold,from,to,true)
// Short first portion of the real long setts footway w489547946. It joins
// line 15's surrounding normal paths without using w489547948 (four steps).
const [x,z]=[-6945.8132,-1718.643]
const elbow=[-6946.852141,-1719.854955] as const
export const aaltoBPavement={x,z,bearing:Math.atan2(elbow[0]-x,z-elbow[1])}
export const aaltoBApproachElbow=elbow
export function aaltoBFits(stations:readonly Station[],manifest:string|undefined){
  if(!aaltoAFits(stations)||manifest!==aaltoATestedCity)return
  const s=stations.find(s=>s.id===AALTO),b=s?.entrances.find(e=>e.id===AALTO_TIETOTIE)
  return b?.x===-6947&&b.y===8.89&&b.z===-1720&&b.landing[0]===-6826.526&&b.landing[2]===-1643.607?s:undefined
}
export const aaltoBKeys=new Set(['-37_-9','-36_-9','-37_-10','-36_-10'])
export function tietotiePaving(tile:Tile):Tile{
  if(!aaltoBKeys.has(tile.key))return tile
  const {factor,dim}=tile
  let ground:Tile['ground']|undefined
  const px=(v:number)=>Math.max(0,Math.min(dim,Math.round(v*factor)+1))
  const left=px(-6954-tile.x),right=px(-6940-tile.x),near=px(-1725-tile.z),far=px(-1713-tile.z)
  for(let i=near;i<far;i++)
    for(let j=left;j<right;j++){
      const k=i*dim+j
      if(tile.ground[k])continue
      const dx=tile.x+(j-.5)/factor-mouth[0],dz=tile.z+(i-.5)/factor-mouth[2]
      const u=dx*cy+dz*sy,v=dz*cy-dx*sy
      if(v< -5||v>.32||u< -6.68||u>3.91)continue
      ground??=tile.ground.slice()
      ground[k]=11
    }
  return ground?{...tile,ground}:tile
}

export function fitAaltoBWallTile<T extends Pick<Tile,'key'|'walls'>>(tile:T):T{
  const i=tile.walls?.findIndex(([id])=>id===aaltoTietotieBuilding)??-1
  if(!aaltoBKeys.has(tile.key)){
    if(i>=0)throw Error('Unreviewed streamed duplicate of Aalto B facade')
    return tile
  }
  if(i<0)throw Error('Missing reviewed Aalto B facade')
  const visible=tile.walls![i][1],ring=visible[0]
  if(visible.length!==1||ring.length!==aaltoTietotieRing.length||ring.some(([x,z],j)=>x!==aaltoTietotieRing[j][0]||z!==aaltoTietotieRing[j][1]))
    throw Error('The reviewed Aalto B facade changed')
  const a=lateral(left),b=lateral(right),w=aaltoBThreshold.halfWidth
  if(!(a< -w&&b>w))throw Error('The door does not fit the straight Tietotie face')
  function edge(u:number):XZ {
    const t=(u-a)/(b-a)
    return [left[0]+(right[0]-left[0])*t,left[1]+(right[1]-left[1])*t]
  }
  const aperture=[...ring.slice(0,8),edge(-w),across(-w,-1.47),across(w,-1.47),edge(w),...ring.slice(8)]
  return {...tile,walls:tile.walls!.map((row,j)=>j===i?[aaltoTietotieBuilding,[aperture]]:row)}
}
