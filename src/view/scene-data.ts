// The downloaded packages are JSON. Check the subset the scene reads directly
// and leave component-specific optional payloads to their component decoders.
import {finite,list,numbers,record} from '../core/rc.js'
import {assertPaths,type Paths as RoutePaths,type Point} from '../core/route.js'
import {groundMeta,levelPaths} from '../core/spatial.js'
import {checkTurns} from '../core/duties.js'
import {checkSharing} from '../sharing/index.js'
import type {fitBridges} from '../bridges/index.js'
import {pedestrianIndex,type WalkerBundle} from '../walkers/index.js'
import type {CityView} from './city.js'
import type {Neighbours} from './street.js'
import type {TrackPaths} from './track.js'

type CityArgs=ConstructorParameters<typeof CityView>
type Meta=CityArgs[1] & {extras?:string[]}
type FittableBridge=CityArgs[2]['bridges'][number] & Parameters<typeof fitBridges>[0][number] & NonNullable<RoutePaths['bridges']>[number]
export type StagePaths=Omit<CityArgs[2] & TrackPaths & RoutePaths,'bridges'> & {bridges:FittableBridge[]}
type Horizon=CityArgs[3]
type RoadNetwork=NonNullable<ConstructorParameters<typeof Neighbours>[3]>
type PedestrianNetwork=WalkerBundle
type DeckRows=NonNullable<StagePaths['bridges'][number]['surface']>
type Crossing=StagePaths['crossings'][number]
type Platform=TrackPaths['platforms'][number]
type Colour=NonNullable<Horizon['skyline'][string][number][9]>

const fixed=(value:unknown,n:number)=>numbers(value)&&value.length===n
const text=(value:unknown):value is string=>typeof value==='string'
const point=(value:unknown):value is Point=>fixed(value,3)
function sceneMeta(value:unknown):value is Meta {
  return record(value)&&groundMeta(value)&&fixed(value.bounds,4)&&
    (value.extras===undefined||list(value.extras)&&value.extras.every(text))
}
function colour(value:unknown):value is Colour {
  const tint=(v:unknown)=>v===null||finite(v)||text(v)
  return list(value)&&value.length===4&&tint(value[0])&&finite(value[1])&&tint(value[2])&&finite(value[3])
}
function skylineRow(row:unknown):row is Horizon['skyline'][string][number] {
  return list(row)&&finite(row[0])&&finite(row[1])&&text(row[2])&&numbers(row[3])&&text(row[4])&&
    (row[5]===undefined||finite(row[5]))&&(row[6]==null||text(row[6]))&&(row[7]==null||finite(row[7]))&&
    (row[8]==null||text(row[8]))&&(row[9]==null||colour(row[9]))&&(row[10]===undefined||typeof row[10]==='boolean')&&
    (row[11]===undefined||!!row[8]&&list(row[11])&&row[11].every(numbers))
}
export function horizonData(value:unknown):value is Horizon {
  return record(value)&&finite(value.step)&&value.step>0&&text(value.h)&&text(value.ground)&&
    record(value.skyline)&&Object.values(value.skyline).every(rows=>list(rows)&&rows.every(skylineRow))&&
    (value.crowns===undefined||record(value.crowns)&&Object.values(value.crowns).every(text))
}
function deckRows(value:unknown):value is DeckRows {
  const lanes=new Set(['walk','road','cycle','track','divider'])
  return record(value)&&list(value.rows)&&value.rows.every(numbers)&&list(value.bands)&&value.bands.every(b=>
    list(b)&&b.length===3&&text(b[0])&&lanes.has(b[0])&&finite(b[1])&&(b[2]==='grain'||b[2]==='pave'))
}
function bridge(value:unknown):value is StagePaths['bridges'][number] {
  return record(value)&&text(value.name)&&numbers(value.piers)&&finite(value.s0)&&finite(value.s1)&&
    finite(value.r0)&&finite(value.r1)&&(value.surface===undefined||deckRows(value.surface))&&
    (value.heights===undefined||list(value.heights)&&value.heights.every(row=>fixed(row,2)))
}
function platform(value:unknown):value is Platform {
  return record(value)&&text(value.name)&&text(value.code)&&finite(value.s)
}
function coping(value:unknown):value is Crossing {
  const tower=(t:unknown)=>record(t)&&point(t.foot)&&point(t.top)&&list(t.ties)&&t.ties.every(
    tie=>list(tie)&&tie.length===2&&tie.every(point))
  return record(value)&&(value.coping===undefined||list(value.coping)&&value.coping.every(edge=>list(edge)&&edge.every(row=>fixed(row,5))))&&
    (value.towers===undefined||list(value.towers)&&value.towers.every(tower))
}
function stationYard(value:unknown):value is NonNullable<StagePaths['yard']> {
  const way=(row:unknown)=>list(row)&&row.length>0&&row.every(p=>fixed(p,2))
  const track=(row:unknown)=>record(row)&&finite(row.track)&&finite(row.side)&&way(row.points)&&fixed(row.stop,2)&&finite(row.end)
  const pad=(row:unknown)=>record(row)&&text(row.ref)&&
    [row.track,row.side,row.x,row.y,row.z,row.yaw,row.bufferZ,row.platformX].every(finite)
  return record(value)&&list(value.tracks)&&value.tracks.every(track)&&list(value.pads)&&value.pads.length>=18&&value.pads.every(pad)&&
    list(value.branches)&&value.branches.every(row=>record(row)&&row.track===undefined&&way(row.points))&&
    list(value.spans)&&value.spans.every(row=>list(row)&&row.length===8&&(row[0]==='deck'||row[0]==='bed')&&row.slice(1).every(finite))&&
    list(value.supports)&&value.supports.every(row=>fixed(row,3))
}
function localGeometry(value:unknown):value is StagePaths {
  return record(value)&&levelPaths(value)&&value.bridges.every(bridge)&&value.platforms.every(platform)&&
    list(value.crossings)&&value.crossings.every(coping)&&(value.yard==null||stationYard(value.yard))&&
    (value.kaisa===undefined||list(value.kaisa)&&value.kaisa.every(part=>fixed(part,8)))&&
    (value.pasila===undefined||record(value.pasila)&&(value.pasila.rows===undefined||list(value.pasila.rows)&&value.pasila.rows.every(numbers)))
}
function edge(value:unknown):value is NonNullable<RoadNetwork['modes']['car']>[number] {
  return record(value)&&list(value.p)&&value.p.every(point)&&finite(value.v)&&finite(value.w)&&list(value.next)&&
    value.next.every(link=>list(link)&&link.length===2&&Number.isInteger(link[0])&&list(link[1])&&link[1].every(point))
}
export function roads(value:unknown):value is RoadNetwork {
  if(!record(value)||value.version!==1||!record(value.modes))return false
  const edges=value.modes
  return ['car','bus','cycle'].every(kind=>{
    const entries=edges[kind]
    return entries===undefined||list(entries)&&entries.every(edge)
  })
}
function loopPoint(value:unknown):boolean {
  return list(value)&&finite(value[0])&&finite(value[1])&&finite(value[2])&&
    (value[3]===undefined||finite(value[3]))&&[value[4],value[5]].every(x=>x===undefined||typeof x==='boolean'||finite(x))
}
export function walkerNetwork(value:unknown):value is PedestrianNetwork {
  return record(value)&&value.version===1&&list(value.loops)&&value.loops.every(loop=>
    record(loop)&&(loop.hot===undefined||typeof loop.hot==='boolean')&&list(loop.points)&&loop.points.every(loopPoint))
}

export interface SceneData {meta:Meta;paths:StagePaths;horizon:Horizon;traffic:RoadNetwork;walkers:PedestrianNetwork}

export function readSceneData(meta:unknown,paths:unknown,horizon:unknown,traffic:unknown,pedestrians:unknown):SceneData {
  return {...readWorld(meta,paths,horizon),...readStreetLife(traffic,pedestrians)}
}

export function readWorld(meta:unknown,paths:unknown,horizon:unknown){
  if(!sceneMeta(meta))throw Error('Invalid city.json scene metadata')
  assertPaths(paths)
  if(!localGeometry(paths))throw Error('Invalid compiled track or crossing geometry in paths.rc')
  checkTurns(paths.turns)
  if(paths.sharing!=null)checkSharing(paths.sharing)
  if(!horizonData(horizon))throw Error('Invalid horizon.rc scene data')
  return {meta,paths,horizon}
}

export function readStreetLife(traffic:unknown,pedestrians:unknown):Pick<SceneData,'traffic'|'walkers'>{
  if(!roads(traffic))throw Error('Invalid traffic.rc road network')
  if(!walkerNetwork(pedestrians))throw Error('Invalid walkers.rc pedestrian network')
  return {traffic,walkers:pedestrians}
}

// The pinned regional compiler writes loops last, as comma-separated objects.
// Parse complete batches directly into the spatial index so the full JSON text
// and hundreds of thousands of point arrays never coexist.
export async function decodeWalkers(bytes:ArrayBuffer):Promise<ReturnType<typeof pedestrianIndex>>{
  const stream=new Blob([bytes]).stream()
  const decoded=new Uint8Array(bytes)[0]===31?stream.pipeThrough(new DecompressionStream('gzip')):stream
  const reader=decoded.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
  const index=pedestrianIndex()
  let text=''
  function append(batch:string){
    const value:unknown=JSON.parse(batch)
    if(!walkerNetwork(value))throw Error('Invalid walkers.rc pedestrian network')
    index.append(value.loops)
  }
  try{
    for(;;){
      const {value,done}=await reader.read()
      text+=decoder.decode(value,{stream:!done})
      if(done)break
      if(text.length<131072)continue
      const end=text.lastIndexOf('},{')
      if(end<0)continue
      append(text.slice(0,end+1)+']}')
      text='{"version":1,"loops":['+text.slice(end+2)
    }
    append(text)
    return index
  }finally{await reader.cancel()}
}
