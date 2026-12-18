import type {Object3D,Scene} from 'three'
import {record} from '../../core/rc.js'
import {originalWestKulosaariCut} from '../../metrosilta/index.js'
import type {MetroData} from '../data.js'
import {activateReleasedEast,decodeEastAsset} from '../east-access/contract.js'
import {gradePrototype} from '../kulosaari/native-underpass.js'
import {kulosaariFormationOwner} from '../kulosaari/rail-aperture.js'
import {exactLocalCorridorSeal,localBaseRevision,type VerifiedLocalCorridor} from './signed-local-corridor.js'
import type {ManualRailSpan} from './manual-span-inventory.js'

export const westCutBounds=Object.freeze([4699.41611,5844.54628] as const)
const portal=5792.46333
const key='city-kulosaari-cut:1:4699.416110:5844.546280'
const tiles=['19_-12','18_-12','17_-12','17_-11','16_-11','15_-11','15_-10','14_-10','13_-10'] as const
const canonical=(o:unknown)=>JSON.stringify(o)

/** Exact westbound attribution only. This does not register the class in the
 * native cab and must not be used as clearance evidence. Not called at boot. */
export async function westKulosaariOwnerStudy(proof:VerifiedLocalCorridor,q:{
  data:MetroData;approaches:unknown;scene:Scene;root:Object3D;metrosilta:object
}){
  const seal=exactLocalCorridorSeal(proof)
  if(!seal||proof.original.revision!==localBaseRevision||!kulosaariFormationOwner(q.data.directions))return
  const {data,approaches,scene,root,metrosilta}=q,directions=data.directions
  const get=(at:number)=>data.directions===directions?
    originalWestKulosaariCut(metrosilta,directions,approaches,scene,root,1,at):undefined
  const mounted=get((westCutBounds[0]+westCutBounds[1])/2)
  if(!mounted)return
  try{
    const [archived,rawPaths]=await Promise.all([
      activateReleasedEast(proof.original),proof.original.checked('paths.rc').then(decodeEastAsset),
      ...tiles.map(k=>proof.original.checked('tiles/'+k+'.rc')),
    ])
    // The shared static batch contains both directions. Verify the whole
    // fitted pair and archived approaches, but grant attribution only west.
    if(!record(rawPaths)||canonical(rawPaths.metrosilta)!==canonical(approaches)||
       canonical(gradePrototype(archived).directions)!==canonical(directions))return
  }catch{return}
  return Object.freeze({seal,publicationApproved:false as const,renderQualified:false as const,
    originals(span:ManualRailSpan,s:number){
      if(span.dir!==1||span.rail!=='city-kulosaari-cut'||span.key!==key||
         !Number.isFinite(s)||s<span.a||s>=span.b)return
      const bounded=span.environment==='shared-city-at-grade'&&span.a===westCutBounds[0]&&span.b===portal||
        span.environment==='mixed-portal'&&span.a===portal&&span.b===westCutBounds[1]
      if(!bounded)return
      const parts=get(s)
      if(parts===mounted)return parts
    }
  })
}
