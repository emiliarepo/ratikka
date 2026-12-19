import type {Group,Object3D,Scene} from 'three'
import {record} from '../../core/rc.js'
import {originalRediMetro} from '../../landmarks/redi/index.js'
import {originalEastSornApproach} from '../../metrosilta/index.js'
import type {MetroData} from '../data.js'
import {activateReleasedEast,decodeEastAsset} from '../east-access/contract.js'
import type {MetroJourney} from '../journey.js'
import {originalKalasatamaCabPlatform} from '../kalasatama/index.js'
import type {MetroFrame} from '../service.js'
import {findManualPassengerOwner,manualSpanInventory} from './manual-span-inventory.js'
import {sornOriginalEastCab} from './sorn-east-cab-owner.js'
import {exactLocalCorridorSeal,localBaseRevision,type VerifiedLocalCorridor} from './signed-local-corridor.js'

const p=sornOriginalEastCab
const tiles=['6_-11','7_-11','8_-11','9_-11'] as const
const sornKey='city-sornainen-approach:0:14006.646200:14557.252437'
const rediKey='city-redi-deck:0:14557.252437:14842.252156'
// The packed bridge boundary is one chainage. The actually authored
// winding hands over the two heads ±8 mm apart; retain both Stage roots
// through that asymmetric seam instead of choosing a detached fallback.
export const rediRailJoinHalf=.009
type Scope={data:MetroData;approaches:unknown;stage:Scene;outer:Scene;landmarks:Group;
  crossings:Object3D;metrosilta:object;redi:object;kala:object}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)

/** Directional Stage source candidate. Near and far refer to the existing
 * culling roles of REDI parts, not switchable renderers. No permission,
 * alight, scene transfer, hidden-position setup, or public route comes
 * from this local source match. */
export async function sornRediCabHandoffStudy(proof:VerifiedLocalCorridor,q:Scope){
  const seal=exactLocalCorridorSeal(proof)
  if(!seal||proof.original.revision!==localBaseRevision||q.stage===q.outer)return
  const {data,approaches,stage,landmarks,crossings,metrosilta,redi,kala}=q
  const dirs=data.directions,d=dirs[0],arrival=d.stops[11],from=d.stops[10]
  if(d.id!==0||arrival?.station!=='1000107'||arrival.code!=='H0027'||arrival.s!==p.kala||arrival.side!=='right'||
     from?.code!=='H0025'||from.s!==p.start||from.side!=='left')return
  const approach=()=>originalEastSornApproach(metrosilta,dirs,approaches,stage,crossings,0)
  const deck=()=>originalRediMetro(redi,stage,landmarks)
  const platform=()=>originalKalasatamaCabPlatform(kala,stage,landmarks)
  const retainedCrossing=approach(),retainedRedi=deck(),retainedKala=platform()
  if(!retainedCrossing||!retainedRedi||!retainedKala)return
  try{
    const [archived,path]=await Promise.all([
      activateReleasedEast(proof.original),proof.original.checked('paths.rc').then(decodeEastAsset),
      ...tiles.map(k=>proof.original.checked('tiles/'+k+'.rc')),
    ])
    const inFrame=([s]:readonly number[])=>s>p.witnessedEnd-75&&s<p.kala+110
    if(!record(path)||!same(path.metrosilta,approaches)||!same(d.points.filter(inFrame),archived.directions[0].points.filter(inFrame))||
       !same(d.stops.slice(10,12),archived.directions[0].stops.slice(10,12))||
       !same(data.stations.find(s=>s.id==='1000107'),archived.stations.find(s=>s.id==='1000107')))return
  }catch{return}
  const inventory=manualSpanInventory(data,approaches)
  return Object.freeze({seal,publicationApproved:false as const,matchedOptics:false as const,
    at(j:MetroJourney,f:MetroFrame){
      if(data.directions!==dirs||j.direction!==0||j.mode!=='drive'||j.walking||!j.service.eastCabPractice||
         j.train!==f||f.run.trip.line!=='M1'||f.path||f.fitTail||j.route.stops!==d.stops||
         ![f.s,f.speed,f.doors].every(Number.isFinite)||f.s<=p.witnessedEnd||f.s>p.kala||
         f.speed<0||f.doors<0||f.doors>1||f.doors>0&&(f.speed!==0||f.stop!==11||p.kala-f.s>=2)||
         approach()!==retainedCrossing||deck()!==retainedRedi||platform()!==retainedKala)return
      const span=findManualPassengerOwner(inventory,0,f.s)
      if(!span||(f.s<p.approachEnd?span.key!==sornKey:span.key!==rediKey))return
      const useRedi=span.rail==='city-redi-deck'
      const splitJoin=Math.abs(f.s-p.approachEnd)<=rediRailJoinHalf
      return {span,physicalRail:splitJoin?[retainedCrossing[0],retainedRedi.rail]:
        useRedi?[retainedRedi.rail]:retainedCrossing,farRedi:retainedRedi.far,
        nearRedi:retainedRedi.near,platform:retainedKala.parts}
    },
  })
}
