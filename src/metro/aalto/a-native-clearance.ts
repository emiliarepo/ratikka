import {Mesh, type Group} from 'three'
import {aaltoAThreshold} from './a-approach.js'
import {roomCells,waterCut} from './clearance.js'
import type {Layout} from '../passage/walk.js'

// The original Aalto landmark's opaque facade cuts the inside gallery
// about 12m from the mapped A sill. Cut only its observed volume, never
// the exterior approach, the rest of the building or a collision ring.
export const aaltoAShellOwner='bhsy103532949J'
export const aaltoAOuterOwners=['bhsy101792024N','bhsy101792024N windows'] as const
const [x,y,z]=aaltoAThreshold.point,a=aaltoAThreshold.outward
const along=[-Math.sin(a),Math.cos(a)],across=[Math.cos(a),Math.sin(a)]
const inner=(p:string)=>`vec2 aDelta=${p}.xz-vec2(${x},${z});
  float aS=dot(aDelta,vec2(${along.join(',')}));
  float aU=dot(aDelta,vec2(${across.join(',')}));`
export function aaltoAShellContains(p:{x:number;y:number;z:number}){
  const dx=p.x-x,dz=p.z-z,s=dx*along[0]+dz*along[1],u=dx*across[0]+dz*across[1]
  return s>9.55&&s<14.5&&u>-4.34&&u<4.74&&p.y>y-.08&&p.y<10.79
}
function cutOwners(group:Group,owners:readonly string[],volume:string){
  const matches=group.children.filter((o):o is Mesh=>o instanceof Mesh&&owners.includes(o.name))
  if(matches.length!==owners.length||owners.some(n=>!matches.some(o=>o.name===n))||
     matches.some(o=>Array.isArray(o.material)))throw Error('Missing reviewed Aalto A facade owner')
  for(const match of matches){
    const material=match.material
    if(Array.isArray(material))continue
    const cut=`${inner('aPos')}
${volume}`
    material.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 aPos;\n'+shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\naPos=(modelMatrix*vec4(transformed,1.)).xyz;')
      shader.fragmentShader='varying vec3 aPos;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\n'+cut)
    }
    material.customProgramCacheKey=()=>cut
  }
}
export function fitAaltoAShell(group:Group){
  cutOwners(group,[aaltoAShellOwner],'if(aS>9.55&&aS<14.5&&aU>-4.34&&aU<4.74&&aPos.y>6.61&&aPos.y<10.79)discard;')
}
export function aaltoAOuterContains(p:{x:number;y:number;z:number}){
  const dx=p.x-x,dz=p.z-z,s=dx*along[0]+dz*along[1],u=dx*across[0]+dz*across[1]
  return s>-.19&&s<1.11&&Math.abs(u)<1.34&&p.y>6.66&&p.y<9.41
}
export function fitAaltoAPortal(group:Group){
  // Väre was modeled as continuous opaque glass behind the true sill.
  // Its angled faces cut through the open plane even though Ground
  // is clear. Remove only that witnessed obstruction between the jambs.
  cutOwners(group,aaltoAOuterOwners,'if(aS>-.19&&aS<1.11&&abs(aU)<1.34&&aPos.y>6.66&&aPos.y<9.41)discard;')
}

// The immutable ground plane remains the collision/height reference. Its
// render surface alone cannot bisect the covered indoor gallery and rail
// bank. Bound the opening by the authored side walls and the measured
// upper bank; never cut the square or the B side.
export function aaltoATerrainCut(cellX?:number,cellZ?:number,size=0){
  if(cellX!==undefined&&cellZ!==undefined&&(cellX> -6662||cellX+size< -6691||cellZ> -1646||cellZ+size< -1676))return ''
  return `{${inner('worldPos')}
    if(aS>.09&&aS<32.0&&worldPos.y>6.67&&worldPos.y<8.41){
      float aFlare=clamp(min((aS-.7)/3.3,(19.9-aS)/3.8),0.,1.);
      float bank=aS>19.38?2.12:1.88;
      if(aU>-max(bank,1.88+2.97*aFlare)&&aU<max(bank,1.88+2.55*aFlare))discard;
    }}`
}

export function aaltoAWaterOpenings(route:Layout){
  return route.aalto?.door==='A'?roomCells(route).filter(p=>p.y<.38&&p.y+p.roof>-.30):[]
}

export function aaltoAWaterCut(route:Layout){
  return waterCut(aaltoAWaterOpenings(route))
}
