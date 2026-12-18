import type {Group,Object3D,Scene} from 'three'
import {record} from '../../core/rc.js'
import {originalRediMetro} from '../../landmarks/redi/index.js'
import {originalKulosaariBridge,originalWestSornApproach} from '../../metrosilta/index.js'
import type {MetroData} from '../data.js'
import {activateReleasedEast,decodeEastAsset} from '../east-access/contract.js'
import type {MetroJourney} from '../journey.js'
import {originalKalasatamaCabPlatform} from '../kalasatama/index.js'
import {gradePrototype} from '../kulosaari/native-underpass.js'
import {M300_LENGTH} from '../m300/geometry.js'
import {week,type MetroFrame} from '../service.js'
import {findManualPassengerOwner,manualSpanInventory} from './manual-span-inventory.js'
import {exactLocalCorridorSeal,localBaseRevision,type VerifiedLocalCorridor} from './signed-local-corridor.js'

const a=6572.020267755598,b=6857.020108561481
const westbound=Object.freeze({a,b,entry:.005,exit:.007,berth:6792.02011,
  platformA:6729.020171908208,platformB:6854.033424558537})
const key='city-redi-deck:1:6572.020268:6857.020109'
const tiles=['10_-10','9_-10','9_-11','8_-11'] as const
type Scope={data:MetroData;approaches:unknown;stage:Scene;detached:Scene;
  crossings:Object3D;landmarks:Group;metrosilta:object;redi:object;kala:object}
const equal=(x:unknown,y:unknown)=>JSON.stringify(x)===JSON.stringify(y)

/** Retain westbound REDI's already-owned platform and rails. Finite
 * neighboring bridge/approach seams give no ownership beyond the actual
 * original mesh. No route, alight, camera change or release is granted. */
export async function westRediCabStudy(proof:VerifiedLocalCorridor,q:Scope){
  const seal=exactLocalCorridorSeal(proof)
  if(!seal||proof.original.revision!==localBaseRevision||q.stage===q.detached)return
  const {data,approaches,stage,detached,crossings,landmarks,metrosilta,redi,kala}=q
  const dirs=data.directions,stations=data.stations,dir=dirs[1],points=dir?.points,stops=dir?.stops
  const {entry,exit,berth,platformA,platformB}=westbound
  if(dir?.id!==1||stops[3]?.code!=='H0028'||stops[4]?.code!=='H0026'||stops[4].side!=='right'||
     stops[4].station!=='1000107'||stops[4].s!==berth||stops[5]?.code!=='H0024')return
  const getRedi=()=>originalRediMetro(redi,stage,landmarks)
  const getKala=()=>originalKalasatamaCabPlatform(kala,stage,landmarks)
  const getBridge=()=>originalKulosaariBridge(metrosilta,dirs,approaches,stage,crossings)
  const getSorn=()=>originalWestSornApproach(metrosilta,dirs,approaches,stage,crossings,1)
  const deck=getRedi(),platform=getKala(),bridge=getBridge(),sorn=getSorn()
  if(!deck||!platform||!bridge||!sorn)return
  const refs=[bridge.bridge[0],bridge.bridge[1],...sorn,deck.root,deck.rail,deck.far,...deck.near,platform.root,...platform.parts]
  const names=new Set(refs.map(p=>p.name).filter(n=>n.length>0))
  const mounted=()=>{
    if(getRedi()!==deck||getKala()!==platform||getBridge()!==bridge||getSorn()!==sorn)return false
    let duplicate=false
    stage.traverse(p=>{if(names.has(p.name)&&!refs.includes(p))duplicate=true})
    detached.traverse(p=>{if(names.has(p.name))duplicate=true})
    return !duplicate
  }
  if(!mounted())return
  try{
    const [archived,path]=await Promise.all([activateReleasedEast(proof.original),
      proof.original.checked('paths.rc').then(decodeEastAsset),...tiles.map(k=>proof.original.checked('tiles/'+k+'.rc'))])
    const fitted=gradePrototype(archived)
    if(!record(path)||!equal(path.metrosilta,approaches)||!equal(fitted.directions,dirs)||!equal(fitted.stations,stations))return
  }catch{return}
  const inv=manualSpanInventory(data,approaches)
  const spans=inv.spans[1].filter(s=>s.key===key)
  if(!equal(spans.map(s=>s.a),[a,platformA,berth,platformB])||spans.at(-1)?.b!==b||
     findManualPassengerOwner(inv,1,a-.02)?.rail!=='city-kulosaari-bridge'||
     findManualPassengerOwner(inv,1,b+.02)?.rail!=='city-sornainen-approach')return
  return Object.freeze({seal,publicationApproved:false as const,matchedOptics:false as const,bounds:westbound,
    at(j:MetroJourney,f:MetroFrame){
      if(data.directions!==dirs||data.stations!==stations||dirs[1]!==dir||dir.points!==points||dir.stops!==stops||
         j.direction!==1||j.mode!=='drive'||j.walking||!j.service.eastCabPractice||j.train!==f||
         j.route.stops!==stops||j.route.runs[f.run.order]!==f.run||!Number.isInteger(f.offset/week)||
         (f.run.trip.line!=='M1'&&f.run.trip.line!=='M2')||f.path||f.fitTail||
         ![f.s,f.speed,f.doors].every(Number.isFinite)||f.s<a-entry||f.s>b+exit||f.speed<0||f.doors<0||f.doors>1)return
      const parked=f.stop===4&&j.station.id==='1000107'&&f.speed===0&&Math.abs(f.s-berth)<=.60
      if((f.stop!==undefined&&!parked)||(f.doors!==0&&!parked)||
         (f.next!==4&&!(f.next===5&&(f.s>berth+12||j.station.id==='1000107'&&f.s>=berth-.60)))||
         !mounted())return
      const span=findManualPassengerOwner(inv,1,f.s)
      if(!span||(f.s<a?span.rail!=='city-kulosaari-bridge':
        f.s>=b?span.rail!=='city-sornainen-approach':span.key!==key))return
      const before=bridge.bridge[0],after=sorn[0],main=deck.rail,half=M300_LENGTH*.5
      return {span,physicalRail:f.s<=a+entry?[before,main]:f.s>=b-exit?[main,after]:[main],
        consistRails:[...(f.s-half<=a+entry?[before]:[]),main,...(f.s+half>=b-exit?[after]:[])],
        far:deck.far,near:deck.near,platform:platform.parts,
        // Attribute actual REDI door geometry, not a right to spawn or alight.
        berthSide:parked?'right' as const:undefined}
    },
  })
}
