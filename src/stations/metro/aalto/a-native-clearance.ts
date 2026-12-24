import {Mesh, type Group} from 'three'
import {cutOpening,openings} from '../../../render/gpu/openings.js'
import {aaltoAThreshold} from './a-approach.js'
import {fitAaltoSouthFacade} from './south-render.js'
import type {Landmark} from '../../../town/landmarks/station-parts.js'
import {roomCells,waterCut} from './clearance.js'
import type {PassageLayout as Layout} from '../../parts/passage/layout.js'

export const aaltoAShellOwner='bhsy103532949J'
export const aaltoAOuterOwners=['bhsy101792024N','bhsy101792024N windows'] as const
const [x,y,z]=aaltoAThreshold.point,a=aaltoAThreshold.outward
const along=[-Math.sin(a),Math.cos(a)],across=[Math.cos(a),Math.sin(a)]
const inner=(p:string)=>`vec2 aDelta=${p}.xz-vec2(${x},${z});
  float aS=dot(aDelta,vec2(${along.join(',')}));
  float aU=dot(aDelta,vec2(${across.join(',')}));`
export function aaltoAShellContains(p:{x:number;y:number;z:number}){
  const dx=p.x-x,dz=p.z-z,s=dx*along[0]+dz*along[1],u=dx*across[0]+dz*across[1]
  return s>9.55&&s<14.5&&u>-4.34&&u<4.74&&p.y>y-.08&&p.y<10.79||
    s>21.3&&s<35&&u> -3.76&&u<10.63&&p.y>5.38&&p.y<7.48
}
function cutOwners(group:Group,owners:readonly string[],volume:string){
  const matches=group.children.filter((o):o is Mesh=>o instanceof Mesh&&owners.includes(o.name))
  if(matches.length!==owners.length||owners.some(n=>!matches.some(o=>o.name===n))||
     matches.some(o=>Array.isArray(o.material)))throw Error('Missing reviewed Aalto A facade owner')
  const keep=openings()(inner('worldPos')+volume)
  for(const {material} of matches)if(keep&&!Array.isArray(material))cutOpening(material,keep)
}
export function fitAaltoAShell(group:Group){
  cutOwners(group,[aaltoAShellOwner],`if(aS>9.55&&aS<14.5&&aU>-4.34&&aU<4.74&&worldPos.y>6.61&&worldPos.y<10.79)discard;
    if(aS>21.3&&aS<35.0&&aU> -3.76&&aU<10.63&&worldPos.y>5.38&&worldPos.y<7.48)discard;`)
}
export function aaltoAOuterContains(p:{x:number;y:number;z:number}){
  const dx=p.x-x,dz=p.z-z,s=dx*along[0]+dz*along[1],u=dx*across[0]+dz*across[1]
  return s>-.19&&s<1.11&&Math.abs(u)<1.34&&p.y>6.66&&p.y<9.41
}
export function fitAaltoAPortal(group:Group){
  // Väre was modeled as continuous opaque glass behind the true sill.
  // Its angled faces cut through the open plane even though Ground
  // is clear. Remove only that witnessed obstruction between the jambs.
  cutOwners(group,aaltoAOuterOwners,'if(aS>-.19&&aS<1.11&&abs(aU)<1.34&&worldPos.y>6.66&&worldPos.y<9.41)discard;')
}

export function fitAaltoLandmark(landmark:Landmark,group:Group){
  if(landmark==='vare')return fitAaltoAPortal(group)
  fitAaltoAShell(group)
  fitAaltoSouthFacade(group)
}

// The immutable ground plane remains the collision/height reference. Its
// render surface alone cannot bisect the covered indoor gallery and rail
// bank. Bound the opening by the authored side walls and the measured
// upper bank; never cut the square or the B side.
export function aaltoATerrainCut(cellX?:number,cellZ?:number,size=0){
  if(cellX!==undefined&&cellZ!==undefined&&(cellX> -6662||cellX+size< -6691||cellZ> -1646||cellZ+size< -1676))return ''
  return `{${inner('worldPos')}
    if(aS>.09&&aS<32.0&&worldPos.y>6.67&&worldPos.y<8.41){
      float aFlare=clamp((aS-.7)/3.3,0.,1.), bank=clamp((aS-15.)/2.1,0.,1.);
      if(aU>-(1.88+2.97*aFlare-1.11*bank)&&aU<1.88+2.55*aFlare+2.29*bank+.26*max(0.,aS-23.5))discard;
    }}`
}

export function aaltoAWaterOpenings(route:Layout){
  return route.aalto?.door==='A'?roomCells(route).filter(p=>p.y<.38&&p.y+p.roof>-.30):[]
}

export function aaltoAWaterCut(route:Layout){
  return waterCut(aaltoAWaterOpenings(route))
}
