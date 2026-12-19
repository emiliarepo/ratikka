import type {Group,Object3D,Scene} from 'three'
import {record} from '../../core/rc.js'
import {originalEastSornApproach} from '../../metrosilta/index.js'
import {compiledBoreRail,type createBores} from '../bore/index.js'
import type {MetroData} from '../data.js'
import {activateReleasedEast,decodeEastAsset} from '../east-access/contract.js'
import type {MetroJourney} from '../journey.js'
import type {MetroFrame} from '../service.js'
import {exactCompiledIsland,type createStations} from '../stations/index.js'
import {exactLocalCorridorSeal,localBaseRevision,type VerifiedLocalCorridor} from './signed-local-corridor.js'
import {findManualPassengerOwner,manualSpanInventory,resolveManualCommonRail} from './manual-span-inventory.js'

export const sornOriginalEastCab=Object.freeze({start:13475.325489,lip:14006.6462,
  // Exact end of the previously recorded physical sightline, not the end
  // of this owner (14557.252437038) and not Kalasatama H0027 (14622.252489).
  witnessedEnd:14187.815107774377,approachEnd:14557.252437038,kala:14622.252489})
const tiles=['3_-10','4_-10','4_-11','4_-12','5_-12','6_-12','6_-11','7_-11'] as const
const eastKey='city-sornainen-approach:0:14006.646200:14557.252437'
const sorn='1000106'
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
type Q={
  data:MetroData;approaches:unknown;scene:Scene;outer:Scene;landmarks:Group
  crossings:Object3D;metrosilta:object;bores:ReturnType<typeof createBores>;stations:ReturnType<typeof createStations>
}
const within=(object:Object3D,parent:Object3D)=>{
  for(let p:Object3D|null=object;p;p=p.parent)if(p===parent)return true
  return false
}

/** The previous physical eastbound M1 lip, matched to the currently signed
 * archival formation. Not a pedestrian capability or a full approach grant. */
export async function sornEastCabOwnerStudy(proof:VerifiedLocalCorridor,q:Q){
  const seal=exactLocalCorridorSeal(proof)
  if(!seal||proof.original.revision!==localBaseRevision||q.scene===q.outer)return
  const {data,approaches,scene,outer,landmarks,crossings,metrosilta,bores,stations}=q
  const dir=data.directions[0],line=dir?.stops,p=sornOriginalEastCab
  if(dir.id!==0||line[10]?.station!==sorn||line[10].code!=='H0025'||line[10].side!=='left'||line[10].s!==p.start||
     line[11]?.station!=='1000107'||line[11].code!=='H0027'||line[11].side!=='right'||line[11].s!==p.kala||
     !within(landmarks,scene)||stations.group.parent!==outer||bores.group.parent!==outer)return
  const original=()=>originalEastSornApproach(metrosilta,data.directions,approaches,scene,crossings,0)
  const approach=original()
  const originalRoom=data.stations.find(x=>x.id===sorn)
  const room=originalRoom&&exactCompiledIsland(stations,originalRoom)
  if(!approach||!room||room.parent!==stations.group)return
  try{
    const [archived,packedPaths]=await Promise.all([
      activateReleasedEast(proof.original),proof.original.checked('paths.rc').then(decodeEastAsset),
      ...tiles.map(k=>proof.original.checked('tiles/'+k+'.rc')),
    ])
    // Prohibit a different room or rail fit in the actual visible envelope.
    // Kulosaari's later approved height changes are far outside this scope.
    const old=archived.directions[0],withinView=([s]:readonly number[])=>s>p.start-80&&s<p.witnessedEnd+100
    if(!record(packedPaths)||!same(packedPaths.metrosilta,approaches)||
       !same(old.points.filter(withinView),dir.points.filter(withinView))||
       !same(old.stops.slice(10,12),line.slice(10,12))||
       !same(archived.stations.find(x=>x.id===sorn),originalRoom))return
  }catch{return}
  const inventory=manualSpanInventory(data,approaches)
  return Object.freeze({seal,publicationApproved:false as const,fullApproachQualified:false as const,
    at(j:MetroJourney,train:MetroFrame){
      if(j.mode!=='drive'||j.walking||j.direction!==0||!j.service.eastCabPractice||
         j.train!==train||train.run.trip.line!=='M1'||train.path||train.fitTail||
         ![train.s,train.speed,train.doors].every(Number.isFinite)||train.speed<0||
         train.doors<0||train.doors>1||train.doors>0&&(train.speed!==0||train.stop!==10||train.s!==p.start)||
         train.s<p.start||train.s>p.witnessedEnd||j.route.stops!==line||data.directions[0]!==dir||
         room.parent!==stations.group||stations.group.parent!==outer||bores.group.parent!==outer||
         original()!==approach)return
      const span=findManualPassengerOwner(inventory,0,train.s)
      if(!span||span.rail!=='bore'&&span.key!==eastKey)return
      if(span.platform===sorn&&!room.visible)return
      const visible=bores.chunks.filter(c=>c.group.visible)
      if(span.rail==='bore'){
        const compiled=resolveManualCommonRail({inventory,dir:0,s:train.s,stage:scene,outerWorld:outer,
          cityLandmarks:landmarks,compiled:bores})
        if(compiled?.kind!=='borrow-western-bore'||!visible.some(c=>c.group===compiled.parts[0]))return
      }
      if(visible.some(c=>c.group.parent!==bores.group||
        compiledBoreRail(bores,data.directions,data.stations,c.owner.direction,(c.owner.a+c.owner.b)/2)?.group!==c.group))return
      return {span,retained:approach,borrow:[...visible.map(c=>c.group),...(room.visible?[room]:[])]}
    }
  })
}
