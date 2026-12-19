import {boreDrawPlan,compiledBoreRail,isCompiledBoreRail} from '../bore/index.js'
import {eastRailDrawPlan,eastTrackOwnership} from '../east/track-bounds.js'
import {compiledEastRail,isCompiledEastRail} from '../east/tracks.js'
import type {Group,Object3D,Scene} from 'three'
import {nativeStreetPair} from '../east-access/contract.js'
import type {MetroData,MetroDirection} from '../data.js'
import {readMetro,type Section} from '../../metrosilta/data.js'

type Direction=0|1
export type RailSource='bore'|'city-sornainen-approach'|'city-redi-deck'|'city-kulosaari-bridge'|'city-kulosaari-cut'|'city-eastern-track'
type Environment='covered'|'shared-city-at-grade'|'mixed-portal'
type Interval={a:number;b:number}
export interface ManualRailSpan extends Interval {
  readonly dir:Direction
  /** This key refers to actual compiled owner range, not a route-wide grant. */
  readonly key:string
  readonly rail:RailSource
  readonly platform?:string
  readonly environment:Environment
  readonly qualification:'passenger-proof-only'|'intentionally-detached'
}
type Claim=Interval&{key:string;rail:RailSource;platform?:string;kind?:Environment}
export interface ManualSpanInventory {
  readonly spans:readonly [readonly ManualRailSpan[],readonly ManualRailSpan[]]
  readonly stations:readonly {readonly id:string;readonly builder:string;readonly existingStageArt:boolean}[]
  readonly publicationApproved:false
}

const exactInventories=new WeakMap<ManualSpanInventory,Pick<MetroData,'directions'|'stations'>>()
const link=(a:number,b:number):Interval=>({a:Math.min(a,b),b:Math.max(a,b)})
const key=(owner:RailSource,dir:Direction,interval:Interval)=>owner+':'+dir+':'+interval.a.toFixed(6)+':'+interval.b.toFixed(6)
const contains=(a:Interval,s:number)=>a.a<=s&&s<a.b
const central='1000103',kala='1000107'

// Exact compiled approach line projects each track's actual mesh endpoint.
// Nonmatching raw bridge rows must not mint a valid rail owner assignment.
function nearest(d:MetroDirection,x:number,y:number,z:number){
  let best:undefined|{s:number;view:number;rise:number}
  for(let i=1;i<d.points.length;i++){
    const [s,a,h,b]=d.points[i-1],[t,u,k,v]=d.points[i]
    const dx=u-a,dz=v-b,ds=dx*dx+dz*dz
    if(!ds)continue
    const q=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/ds))
    const view=Math.hypot(x-a-q*dx,z-b-q*dz)
    if(!best||view<best.view)best={view,s:s+q*(t-s),rise:Math.abs(y-h-q*(k-h))}
  }
  return best
}
function project(d:MetroDirection,section:Section){
  const sign=1-2*d.id
  const x=section.x-section.tz*section.half*sign,z=section.z+section.tx*section.half*sign,y=sign>0?section.south:section.y
  const best=nearest(d,x,y,z)
  if(!best||best.view>.06||best.rise>.012)throw Error('Metro bridge renderer endpoint disagrees with approved track')
  return best.s
}
const photoRide=(d:MetroDirection)=>{
  const a=d.stops.find(s=>s.station===central),b=d.stops.find(s=>s.station===kala)
  if(!a||!b)throw Error('Missing exact native passenger witness endpoints')
  return link(a.s,b.s)
}

/** Inventory only. Inputs are the matched archive's already approved
 * Metro object and its verified paths.metrosilta. Rail owner boundaries
 * use the same chunk planners or real modeled approach joins. */
export function manualSpanInventory(data:MetroData,metroApproaches:unknown):ManualSpanInventory{
  if(!nativeStreetPair(data)||!data.releaseWorld||data.stations.length!==16)throw Error('Exact private city source not present')
  const [west,east]=readMetro(metroApproaches)
  const bores=boreDrawPlan(data.directions,data.stations),eastRails=eastRailDrawPlan(data.directions)
  function direction(d:MetroDirection):readonly ManualRailSpan[]{
    if(!d.bore||!d.surface||!d.underpass||!d.bridge)throw Error('Missing authored Metro segment owners')
    const oldEast=eastTrackOwnership(d)
    if(!oldEast)throw Error('Missing reviewed eastern joint')
    const [westFrom,westTo,eastFrom,eastTo]=[west.rows[0],west.rows.at(-1)!,east.rows[0],east.rows.at(-1)!].map(p=>project(d,p))
    const [mouth,walled]=d.id?[d.surface[1],d.underpass[1]]:[d.surface[0],d.underpass[0]]
    const deck=data.stations.find(s=>s.id===kala)?.platforms?.[d.id]
    if(!deck)throw Error('No actual Kalasatama directional platform extent')
    const edge=deck.map(([x,y,z])=>nearest(d,x,y,z)?.s)
    if(edge.some(s=>s===undefined))throw Error('Cannot join Kalasatama deck to real track')
    const deckInterval={a:Math.min(...edge as number[]),b:Math.max(...edge as number[])}

    if(Math.abs(mouth-westFrom)>.003||Math.abs(walled-eastTo)>.003)throw Error('Wrong authored Metro mouth or underpass split')
    const claims:Claim[]=[]
    const add=(owner:RailSource,r:Interval,platform?:string,kind?:Environment)=>{
      if(r.a>=r.b)throw Error('Invalid compiled rail range')
      claims.push({...r,rail:owner,key:key(owner,d.id,r),platform,kind})
    }
    for(const c of bores)if(c.direction===d.id)add('bore',c,c.hall,'covered')
    add('city-sornainen-approach',link(mouth,westTo))
    add('city-redi-deck',link(westTo,eastFrom))
    add('city-kulosaari-bridge',link(eastFrom,walled))
    add('city-kulosaari-cut',link(walled,oldEast.joining))
    for(const c of eastRails)if(c.direction===d.id)
      add('city-eastern-track',c,undefined,c.s.kind==='covered'?'covered':'shared-city-at-grade')
    const first=d.stops[0].s,last=d.stops.at(-1)!.s,passenger=photoRide(d),underpass=link(...d.underpass)
    const boundaries=new Set([first,last,passenger.a,passenger.b,...d.bore,...d.underpass,deckInterval.a,deckInterval.b])
    // Bound the legacy portal to its real compiler-produced adjoining rail
    // ranges. It is not an extension of the adjacent station proof.
    const boreMouth=claims.find(c=>c.rail==='bore'&&(d.id?c.a===mouth:c.b===mouth))
    if(!boreMouth)throw Error('No compiled bore chunk at original mouth')
    const band=link(d.id?boreMouth.b:boreMouth.a,mouth)
    for(const c of claims){boundaries.add(c.a);boundaries.add(c.b)}
    const edges=[...boundaries].filter(s=>first<=s&&s<=last).sort((a,b)=>a-b)
    return Object.freeze(edges.slice(1).flatMap((b,i)=>{
      const a=edges[i],sample=(a+b)/2
      // Round-off at the same generated chunk joint has no physical area.
      if(b-a<1e-7)return []
      const owners=claims.filter(c=>contains(c,sample))
      if(owners.length!==1)throw Error('Missing or duplicated actual rail owner '+d.id+': '+a+'..'+b)
      const owner=owners[0]
      const environment=contains(band,sample)||contains(underpass,sample)?'mixed-portal':owner.kind??'shared-city-at-grade'
      const span:ManualRailSpan={a,b,dir:d.id,key:owner.key,rail:owner.rail,environment,
        platform:owner.platform??(owner.rail==='city-redi-deck'&&contains(deckInterval,sample)?kala:undefined),qualification:contains(passenger,sample)?'passenger-proof-only':'intentionally-detached'}
      return [Object.freeze(span)]
    }))
  }
  const stations=Object.freeze(data.stations.map(station=>{
    const id=station.id
    const builder=id==='2000103'?'createTapiola / local H Stage room':
      id==='1000107'?'original CityView Kalasatama and REDI':
      id==='1000108'?'original CityView Kulosaari':
      ['1000109','1000110','1000111'].includes(id)?'easternAccessScene / single Stage atlas':
      id==='2000101'?'createKeilaniemiPlatform / legacy platform':'createStations / legacy island'
    // This records which builder has a Stage-owned variant, not whether
    // all doors were reviewed or a local H room is public.
    const existingStageArt=['2000103','1000107','1000108','1000109','1000110','1000111'].includes(id)
    return Object.freeze({id,builder,existingStageArt})
  }))
  const result:ManualSpanInventory=Object.freeze({spans:Object.freeze([direction(data.directions[0]),direction(data.directions[1])] as const),stations,publicationApproved:false})
  exactInventories.set(result,{directions:data.directions,stations:data.stations})
  return result
}

// Explicit inclusive final berth for an actual terminal stop; no tail or
// extension beyond it. The historic passenger proof stays half-open.
export function findManualPassengerOwner(inv:ManualSpanInventory,dir:Direction,s:number){
  if(!exactInventories.has(inv)||!Number.isFinite(s))return
  const rows=inv.spans[dir],end=rows?.at(-1)
  if(end?.b===s)return end
  return rows?.find(p=>contains(p,s))
}

export function manualPassengerProofSpan(inv:ManualSpanInventory,dir:Direction,s:number){
  if(!exactInventories.has(inv)||!Number.isFinite(s))return
  const span=inv.spans[dir]?.find(p=>contains(p,s))
  if(span?.qualification==='passenger-proof-only')return span
}

type CommonRailContext={
  readonly inventory:ManualSpanInventory;readonly dir:Direction;readonly s:number
  readonly stage:Scene;readonly outerWorld:Scene;readonly cityLandmarks:Group
  readonly compiled:object
}
/** The two wide mechanical ownership contracts, not a grant to begin any ride.
 * An unknown owner or an already copied chunk aborts instead of implicitly
 * borrowing from an interchangeable-looking mesh. Other portals have their
 * own checked joins; this routine deliberately declines all of those. */
export function resolveManualCommonRail({inventory,dir,s,stage,outerWorld,cityLandmarks,compiled}:CommonRailContext){
  const source=exactInventories.get(inventory)
  if(!source||!Number.isFinite(s)||stage===outerWorld)return
  const span=inventory.spans[dir]?.find(p=>contains(p,s))
  if(!span)return
  const {directions,stations}=source
  const mounted=(obj:Object3D,root:Object3D)=>{
    for(let p:Object3D|null=obj;p;p=p.parent)if(p===root)return true
    return false
  }
  if(!mounted(cityLandmarks,stage)||mounted(cityLandmarks,outerWorld))return
  if(span.rail==='bore'){
    const rail=compiledBoreRail(compiled,directions,stations,dir,s)
    if(!rail||key('bore',dir,rail)!==span.key||!mounted(rail.root,outerWorld)||mounted(rail.root,stage))return
    let duplicate=false
    stage.traverse(part=>{if(isCompiledBoreRail(part))duplicate=true})
    if(duplicate)return
    return {kind:'borrow-western-bore' as const,span,parts:[rail.group] as const,gate:'manual-provenance-only' as const}
  }
  if(span.rail==='city-eastern-track'){
    const rail=compiledEastRail(compiled,directions,stations,dir,s)
    if(!rail||key('city-eastern-track',dir,rail)!==span.key||rail.covered!==(span.environment==='covered')||
       rail.root.parent!==cityLandmarks)return
    let duplicate=false
    stage.traverse(part=>{if(isCompiledEastRail(part)&&!mounted(part,rail.root))duplicate=true})
    outerWorld.traverse(part=>{if(isCompiledEastRail(part))duplicate=true})
    if(duplicate)return
    // Root stays where CityView mounted it; only dynamic actors would be
    // moved into a temporary host by a future fully qualified draw.
    return {kind:'retain-eastern-stage-rail' as const,span,parts:rail.parts,gate:'manual-provenance-only' as const}
  }
}
