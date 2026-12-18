import type {Group,Object3D,Scene} from 'three'
import {record} from '../../core/rc.js'
import {originalRediMetro} from '../../landmarks/redi/index.js'
import {originalKulosaariBridge} from '../../metrosilta/index.js'
import type {MetroData} from '../data.js'
import {activateReleasedEast,decodeEastAsset} from '../east-access/contract.js'
import type {MetroJourney} from '../journey.js'
import {gradePrototype} from '../kulosaari/native-underpass.js'
import {M300_LENGTH} from '../m300/geometry.js'
import {week,type MetroFrame} from '../service.js'
import {findManualPassengerOwner,manualSpanInventory,type RailSource} from './manual-span-inventory.js'
import {exactLocalCorridorSeal,localBaseRevision,type VerifiedLocalCorridor} from './signed-local-corridor.js'

const physical=[
  {a:14842.252155952412,b:15570.97027,slipA:.006,slipB:.011,from:'H0027',to:'H0029',next:12,
    before:'city-redi-deck',after:'city-kulosaari-cut'},
  {a:5844.54628,b:6572.020267755598,slipA:.011,slipB:.005,from:'H0028',to:'H0026',next:4,
    before:'city-kulosaari-cut',after:'city-redi-deck'},
] as const
const bridge='city-kulosaari-bridge'
const tiles=['10_-10','11_-10','12_-10','13_-10'] as const
const canonical=(v:unknown)=>JSON.stringify(v)
type Scope={data:MetroData;approaches:unknown;stage:Scene;detached:Scene;
  crossings:Object3D;landmarks:Group;metrosilta:object;redi:object}

/** Exact retained bridge attribution and limited adjoining rail-head seams.
 * This is neither a public launch grant nor approval of the neighboring
 * cab envelopes/rooms. It never reparents or switches a static drawable. */
export async function kulosaariBridgeCabStudy(proof:VerifiedLocalCorridor,q:Scope){
  const seal=exactLocalCorridorSeal(proof)
  if(!seal||proof.original.revision!==localBaseRevision||q.stage===q.detached)return
  const {data,approaches,stage,detached,crossings,landmarks,metrosilta,redi}=q
  const dirs=data.directions,stations=data.stations
  const getStructure=()=>originalKulosaariBridge(metrosilta,dirs,approaches,stage,crossings)
  const getRedi=()=>originalRediMetro(redi,stage,landmarks)
  const structure=getStructure(),deck=getRedi()
  if(!structure||!deck)return
  const refs=[...structure.bridge,...structure.cut,deck.root,deck.rail,deck.far,...deck.near]
  const names=new Set(refs.map(p=>p.name).filter(s=>s.length>0))
  const mounted=()=>{
    if(getStructure()!==structure||getRedi()!==deck)return false
    let duplicate=false
    stage.traverse(p=>{if(names.has(p.name)&&!refs.includes(p))duplicate=true})
    detached.traverse(p=>{if(names.has(p.name))duplicate=true})
    return !duplicate
  }
  if(!mounted())return
  try{
    const [base,path]=await Promise.all([activateReleasedEast(proof.original),
      proof.original.checked('paths.rc').then(decodeEastAsset),...tiles.map(k=>proof.original.checked('tiles/'+k+'.rc'))])
    const fitted=gradePrototype(base)
    if(!record(path)||canonical(path.metrosilta)!==canonical(approaches)||
      canonical(fitted.directions)!==canonical(dirs)||canonical(fitted.stations)!==canonical(stations))return
  }catch{return}

  const inventory=manualSpanInventory(data,approaches)
  for(const dir of [0,1] as const){
    const {a,b,from,to,next,before,after}=physical[dir]
    const spans=inventory.spans[dir].filter(r=>r.rail===bridge)
    if(spans[0]?.a!==a||spans.at(-1)?.b!==b||spans.some((r,i)=>i>0&&spans[i-1].b!==r.a)||
      findManualPassengerOwner(inventory,dir,a-.02)?.rail!==before||
      findManualPassengerOwner(inventory,dir,b+.02)?.rail!==after||
      dirs[dir].stops[next-1]?.code!==from||dirs[dir].stops[next]?.code!==to)return
  }
  const paths=dirs.map(d=>d.points)
  const original=(source:RailSource)=>{
    if(source===bridge)return structure.bridge[0]
    if(source==='city-redi-deck')return deck.rail
    if(source==='city-kulosaari-cut')return structure.cut[0]
    throw Error('Unmatched original running rail')
  }
  return Object.freeze({seal,publicationApproved:false as const,matchedOptics:false as const,
    at(j:MetroJourney,f:MetroFrame){
      const dir=j.direction
      if(data.stations!==stations||data.directions!==dirs||!dirs[dir]||dirs[dir].points!==paths[dir]||
         j.mode!=='drive'||j.walking||!j.service.eastCabPractice||j.train!==f||j.route.stops!==dirs[dir].stops||
         j.route.runs[f.run.order]!==f.run||!Number.isInteger(f.offset/week)||
         (f.run.trip.line!=='M1'&&f.run.trip.line!=='M2')||f.path||f.fitTail||f.stop!==undefined||
         !Number.isFinite(f.s)||!Number.isFinite(f.speed)||f.speed<0||f.doors!==0)return
      const {a,b,slipA,slipB,before,after,next}=physical[dir]
      if(f.next!==next||f.s<a-slipA||f.s>b+slipB||!mounted())return
      const span=findManualPassengerOwner(inventory,dir,f.s)
      if(!span||span.rail!==(f.s<a?before:f.s<b?bridge:after))return
      const main=structure.bridge[0],half=M300_LENGTH*.5
      // The geometry's railhead changes stagger by at most 10 mm; the
      // train is much longer, so both adjacent owners must also stay alive
      // while its front or rear is still crossing rather than just its origin.
      const physicalRail=f.s<=a+slipA?[original(before),main]:
        f.s>=b-slipB?[main,original(after)]:[main]
      const consistRails=[...(f.s-half<=a+slipA?[original(before)]:[]),main,
        ...(f.s+half>=b-slipB?[original(after)]:[])]
      return {span,physicalRail,consistRails,bridge:structure.bridge,cut:structure.cut,
        farRedi:deck.far,nearRedi:deck.near}
    },
  })
}
