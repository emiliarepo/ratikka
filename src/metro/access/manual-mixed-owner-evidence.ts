// Read-only composition; never a Manual launch grant, renderer or lease.
import type {Object3D} from 'three'
import type {MetroJourney} from '../journey.js'
import {week,type MetroFrame,type MetroService} from '../service.js'
import {findManualPassengerOwner,manualSpanInventory,type ManualRailSpan} from './manual-span-inventory.js'
import {exactLocalCorridorSeal,type VerifiedLocalCorridor} from './signed-local-corridor.js'
import {sornEastCabOwnerStudy,sornOriginalEastCab} from './sorn-east-cab-owner.js'
import {sornRediCabHandoffStudy} from './sorn-redi-cab-handoff.js'
import {kulosaariBridgeCabStudy} from './kulosaari-bridge-cab-owner.js'
import {westRediCabStudy} from './west-redi-cab-owner.js'
import {westKulosaariOwnerStudy} from './west-kulosaari-rail-owner.js'

type Scope=Parameters<typeof westRediCabStudy>[1]&
  Pick<Parameters<typeof sornEastCabOwnerStudy>[1],'bores'|'stations'>&{service:MetroService}
function inside(child:Object3D,root:Object3D,visible=false){
  for(let p:Object3D|null=child;p;p=p.parent){
    if(visible&&!p.visible)return false
    if(p===root)return true
  }
  return false
}
const sameSpan=(a:ManualRailSpan,b:ManualRailSpan)=>a.dir===b.dir&&a.a===b.a&&a.b===b.b&&a.key===b.key&&
  a.rail===b.rail&&a.platform===b.platform&&a.environment===b.environment

export async function mixedManualOwnerEvidence(proof:VerifiedLocalCorridor,q:Scope){
  const seal=exactLocalCorridorSeal(proof)
  const {data,approaches,stage,detached,crossings,landmarks,service}=q
  const liveStage=()=>!inside(stage,detached)&&!inside(detached,stage)&&
    inside(crossings,stage,true)&&inside(landmarks,stage,true)
  if(!seal||stage===detached||!service.eastCabPractice||service.tapiola||!liveStage()||
     ![0,1].every(dir=>service.routes[dir].stops===data.directions[dir]?.stops))return
  const directions=data.directions,stations=data.stations
  let inv:ReturnType<typeof manualSpanInventory>
  try{inv=manualSpanInventory(data,approaches)}catch{return}
  const [eastLead,eastTail,bridge,westRedi,westCut]=await Promise.all([
    sornEastCabOwnerStudy(proof,{...q,scene:stage,outer:detached}),
    sornRediCabHandoffStudy(proof,{...q,outer:detached}),
    kulosaariBridgeCabStudy(proof,q),
    westRediCabStudy(proof,q),
    westKulosaariOwnerStudy(proof,{...q,scene:stage,root:crossings}),
  ])
  if(data.directions!==directions||data.stations!==stations||!liveStage())return
  const retained=(owners:readonly Object3D[],visible=false)=>owners.length>0&&new Set(owners).size===owners.length&&
    owners.every(o=>inside(o,stage,visible)&&!inside(o,detached))
  const p=sornOriginalEastCab
  function at(j:MetroJourney,f:MetroFrame){
    const dir=j.direction
    if((dir!==0&&dir!==1)||data.directions!==directions||data.stations!==stations||!liveStage()||
       j.service!==service||j.mode!=='drive'||j.walking||j.train!==f||j.route!==service.routes[dir]||
       j.route.stops!==directions[dir].stops||j.route.runs[f.run.order]!==f.run||!Number.isInteger(f.offset/week)||
       (f.run.trip.line!=='M1'&&f.run.trip.line!=='M2')||f.path||f.fitTail||
       ![f.s,f.speed,f.doors].every(Number.isFinite)||f.speed<0||f.doors<0||f.doors>1||
       f.doors>0&&(f.speed!==0||f.stop===undefined))return
    const span=findManualPassengerOwner(inv,dir,f.s)
    if(!span||span.rail==='bore'||span.rail==='city-eastern-track')return
    const hold=(reason:'mount-or-frame'|'direction-and-line'|'terrain-occlusion'|'no-matched-optics'|'unmeasured-interval',
      retainedParts=0)=>({span,status:'held' as const,reason,retainedParts})
    if(span.rail==='city-kulosaari-cut'){
      if(dir!==1)return hold('direction-and-line')
      const parts=westCut&&westCut.seal===seal?westCut.originals(span,f.s):undefined
      return parts&&retained(parts.slice(0,1),true)&&retained(parts)?hold('terrain-occlusion',parts.length):hold('mount-or-frame')
    }
    if(span.rail==='city-kulosaari-bridge'){
      const hit=bridge&&bridge.seal===seal?bridge.at(j,f):undefined
      return hit&&sameSpan(hit.span,span)&&retained(hit.physicalRail,true)&&retained(hit.consistRails)?
        hold('no-matched-optics',hit.consistRails.length):hold('mount-or-frame')
    }
    if(dir===1){
      if(span.rail!=='city-redi-deck')return hold('unmeasured-interval')
      const hit=westRedi&&westRedi.seal===seal?westRedi.at(j,f):undefined
      return hit&&sameSpan(hit.span,span)&&retained(hit.physicalRail,true)&&retained(hit.consistRails)?
        hold('no-matched-optics',hit.consistRails.length):hold('mount-or-frame')
    }
    if(f.run.trip.line!=='M1')return hold('direction-and-line')
    if(f.s>p.kala)return hold('unmeasured-interval')
    if(f.s>p.witnessedEnd){
      const hit=eastTail&&eastTail.seal===seal?eastTail.at(j,f):undefined
      return hit&&sameSpan(hit.span,span)&&retained(hit.physicalRail,true)&&retained(hit.platform)?
        hold('no-matched-optics',hit.physicalRail.length):hold('mount-or-frame')
    }
    const hit=eastLead&&eastLead.seal===seal?eastLead.at(j,f):undefined
    if(!hit||!sameSpan(hit.span,span)||!retained(hit.retained.slice(0,1),true)||!retained(hit.retained)||
       hit.borrow.some(o=>!inside(o,detached,true)||inside(o,stage)))return hold('mount-or-frame')
    // Raw references only for the already observed exact M1 prefix. Keep
    // CPU-only and terrain-held parts out of any prospective draw list.
    return {span,status:'bounded-optics' as const,until:p.witnessedEnd,
      retain:Object.freeze([...hit.retained]),borrow:Object.freeze([...hit.borrow])}
  }
  return Object.freeze({seal,diagnosticOnly:true as const,publicationApproved:false as const,
    routeQualified:false as const,at})
}
