// The downloaded packages are JSON. Check the subset the scene reads directly
// and leave component-specific optional payloads to their component decoders.
import {finite,list,numbers,record} from '../core/rc.js'
import {assertPaths,wholeRoutes,type Paths as RoutePaths,type Point} from '../core/route.js'
import {groundMeta,levelPaths} from '../town/ground/spatial.js'
import {checkTurns} from '../travel/duties.js'
import {checkSharing} from '../travel/sharing/index.js'
import type {fitBridges} from '../town/bridges/index.js'
import {tuckAway} from '../core/tuck.js'
import {packWalkBatch,pedestrianIndex,pedestrianIndexFromPacked,type PackedWalkers,type WalkerBundle} from '../life/walkers/index.js'
import type {CityParts} from './city.js'
import type {TrafficData as RoadNetwork} from '../life/traffic/index.js'
import type {TrackPaths} from '../town/track/index.js'

type Meta=CityParts['meta'] & {extras?:string[]}
type FittableBridge=CityParts['paths']['bridges'][number] & Parameters<typeof fitBridges>[0][number] & NonNullable<RoutePaths['bridges']>[number]
export type StagePaths=Omit<CityParts['paths'] & TrackPaths & RoutePaths,'bridges'> & {bridges:FittableBridge[]}
type PedestrianNetwork=WalkerBundle
type DeckRows=NonNullable<StagePaths['bridges'][number]['surface']>
type Crossing=StagePaths['crossings'][number]
type Platform=TrackPaths['platforms'][number]

const fixed=(value:unknown,n:number)=>numbers(value)&&value.length===n
const text=(value:unknown):value is string=>typeof value==='string'
const point=(value:unknown):value is Point=>fixed(value,3)
function sceneMeta(value:unknown):value is Meta {
  return record(value)&&groundMeta(value)&&fixed(value.bounds,4)&&
    (value.extras===undefined||list(value.extras)&&value.extras.every(text))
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
const mark=(x:unknown)=>x===undefined||typeof x==='boolean'||finite(x)
function loopPoint(value:unknown):boolean {
  return list(value)&&finite(value[0])&&finite(value[1])&&finite(value[2])&&
    (value[3]===undefined||finite(value[3]))&&mark(value[4])&&mark(value[5])
}
export function walkerNetwork(value:unknown):value is PedestrianNetwork {
  return record(value)&&value.version===1&&list(value.loops)&&value.loops.every(loop=>
    record(loop)&&(loop.hot===undefined||typeof loop.hot==='boolean')&&(loop.busy===undefined||finite(loop.busy))&&list(loop.points)&&loop.points.every(loopPoint))
}

export interface SceneData {meta:Meta;paths:StagePaths;traffic:RoadNetwork;walkers:PedestrianNetwork}

export function readSceneData(meta:unknown,paths:unknown,traffic:unknown,pedestrians:unknown):SceneData {
  return {...readWorld(meta,paths),...readStreetLife(traffic,pedestrians)}
}

/** Most decks and tracks are far from any one ride, so their lists rest in few blocks of memory. */
function restSurvey(paths:StagePaths&{rata?:unknown}){
  const fields=new Set(paths.crossings.flatMap(deck=>Object.keys(deck)))
  // Read for every deck near the player, many times a second.
  fields.delete('axis')
  tuckAway(paths.crossings,[...fields])
  const {rata}=paths
  if(record(rata)&&list(rata.lines))tuckAway(rata.lines.filter(record),['points'])
}
export function readWorld(meta:unknown,source:unknown){
  const paths=wholeRoutes(source)
  if(!sceneMeta(meta))throw Error('Invalid city.json scene metadata')
  assertPaths(paths)
  if(!localGeometry(paths))throw Error('Invalid compiled track or crossing geometry in paths.rc')
  checkTurns(paths.turns)
  if(paths.sharing!=null)checkSharing(paths.sharing)
  restSurvey(paths)
  return {meta,paths}
}

export function readStreetLife(traffic:unknown,pedestrians:unknown):Pick<SceneData,'traffic'|'walkers'>{
  if(!roads(traffic))throw Error('Invalid traffic.rc road network')
  if(!walkerNetwork(pedestrians))throw Error('Invalid walkers.rc pedestrian network')
  return {traffic,walkers:pedestrians}
}

/** The bytes in small parts. Safari inflates everything it is given at once
 * into a single part, so a whole file would come back whole. */
function slices(buffer:ArrayBuffer){
  const source=new Uint8Array(buffer)
  let cursor=0
  return new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller){
      if(cursor===source.length)return controller.close()
      const part=source.subarray(cursor,cursor+65536)
      cursor+=part.length
      controller.enqueue(part)
    },
  })
}

// The pinned regional compiler writes loops last, as comma-separated objects.
// Parse complete batches directly into the spatial index so the full JSON text
// and hundreds of thousands of point arrays never coexist.
export async function decodeWalkers(bytes:ArrayBuffer):Promise<ReturnType<typeof pedestrianIndex>>{
  const stream=slices(bytes)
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
      if(done)break
      for(let at=0;at<value.length;at+=131072){
        text+=decoder.decode(value.subarray(at,at+131072),{stream:true})
        if(text.length<131072)continue
        const end=text.lastIndexOf('},{')
        if(end<0)continue
        append(text.slice(0,end+1)+']}')
        text='{"version":1,"loops":['+text.slice(end+2)
      }
    }
    text+=decoder.decode()
    append(text)
    return index
  }finally{await reader.cancel()}
}

export async function decodeTraffic(bytes:ArrayBuffer):Promise<RoadNetwork>{
  const source=new Uint8Array(bytes)
  const value:unknown=source[0]===31
    ?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
    :JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
  if(!roads(value))throw Error('Invalid traffic.rc road network')
  return value
}

function runStreetWorker<R>(name:string,fn:string,bytes:ArrayBuffer):Promise<R>|null{
  if(typeof Worker==='undefined')return null
  const script=URL.createObjectURL(new Blob([`(${fn})()`],{type:'text/javascript'}))
  let worker:Worker
  try{worker=new Worker(script,{name})}
  catch{URL.revokeObjectURL(script);return null}
  return new Promise<R>((resolve,reject)=>{
    const done=()=>{worker.terminate();URL.revokeObjectURL(script)}
    worker.onmessage=({data}:{data:{ok:true;value:R}|{ok:false;error:string}})=>{
      done()
      if(data.ok)resolve(data.value)
      else reject(Error(data.error))
    }
    worker.onerror=event=>{
      event.preventDefault()
      done()
      reject(Error(event.message||'Street decode worker failed'))
    }
    worker.postMessage(bytes,[bytes])
  })
}

// Self-contained worker entry points (no module imports, so import-map bare
// specifiers like 'three' are never pulled into a Web Worker).
export function walkersWorkerSource(){
  return `()=>(${walkersWorkerMain})(${packWalkBatch})`
}
function walkersWorkerMain(pack:typeof packWalkBatch){
  const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)
  const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
  const mark=(v:unknown)=>v===undefined||typeof v==='boolean'||finite(v)
  const loopPoint=(v:unknown)=>Array.isArray(v)&&finite(v[0])&&finite(v[1])&&finite(v[2])&&
    (v[3]===undefined||finite(v[3]))&&mark(v[4])&&mark(v[5])
  const valid=(v:unknown):v is {version:1;loops:{points:readonly (readonly [number,number,number,(number|undefined)?,(number|boolean|undefined)?,(number|boolean|undefined)?])[];hot?:boolean;busy?:number}[]}=>
    rec(v)&&v.version===1&&Array.isArray(v.loops)&&v.loops.every(l=>
      rec(l)&&(l.hot===undefined||typeof l.hot==='boolean')&&(l.busy===undefined||finite(l.busy))&&
      Array.isArray(l.points)&&l.points.every(loopPoint))
  const bin=(x:number,z:number)=>Math.floor(x/128)+4096*Math.floor(z/128)
  function parts(buffer:ArrayBuffer){
    const source=new Uint8Array(buffer)
    let cursor=0
    return new ReadableStream<Uint8Array<ArrayBuffer>>({
      pull(controller){
        if(cursor===source.length)return controller.close()
        const part=source.subarray(cursor,cursor+65536)
        cursor+=part.length
        controller.enqueue(part)
      },
    })
  }
  async function decode(bytes:ArrayBuffer){
    const stream=parts(bytes)
    const decoded=new Uint8Array(bytes)[0]===31?stream.pipeThrough(new DecompressionStream('gzip')):stream
    const reader=decoded.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
    const batches:ReturnType<typeof pack>[]=[]
    const spans:{batch:number;start:number;end:number;seed:number;hot?:boolean;busy?:number}[]=[]
    const cells=new Map<number,number[]>()
    let text=''
    function append(batchText:string){
      const value:unknown=JSON.parse(batchText)
      if(!valid(value))throw Error('Invalid walkers.rc pedestrian network')
      const loops=value.loops,size=loops.reduce((n,l)=>n+l.points.length,0)
      const coords=new Float64Array(size*2),bits=new Uint8Array(size),batch=batches.length
      const first=spans.length
      let end=0
      for(const {points,hot,busy} of loops){
        const start=end,keys=new Set<number>()
        let seed=2166136261
        for(let i=0;i<points.length;i++){
          const a=points[i],b=points[(i+1)%points.length]
          coords[2*end]=a[0];coords[2*end+1]=a[1]
          bits[end++]=(a[4]?1:0)|(a[5]?2:0)
          seed=Math.imul(seed^a[2],16777619)
          for(let j=0;j<=4;j++)keys.add(bin(a[0]+(b[0]-a[0])*j/4,a[1]+(b[1]-a[1])*j/4))
        }
        const id=spans.length
        spans.push({batch,start,end,seed,hot,busy})
        for(const key of keys){
          const group=cells.get(key)
          if(group)group.push(id)
          else cells.set(key,[id])
        }
      }
      batches.push(pack({coords,bits,first},spans))
    }
    try{
      for(;;){
        const {value,done}=await reader.read()
        if(done)break
        for(let at=0;at<value.length;at+=131072){
          text+=decoder.decode(value.subarray(at,at+131072),{stream:true})
          if(text.length<131072)continue
          const end=text.lastIndexOf('},{')
          if(end<0)continue
          append(text.slice(0,end+1)+']}')
          text='{"version":1,"loops":['+text.slice(end+2)
        }
      }
      text+=decoder.decode()
      append(text)
    }finally{await reader.cancel()}
    const count=spans.length
    const spanBatch=new Int32Array(count),spanStart=new Int32Array(count),spanEnd=new Int32Array(count)
    const spanSeed=new Int32Array(count),spanHot=new Uint8Array(count),spanBusy=new Float32Array(count)
    for(let i=0;i<count;i++){
      const s=spans[i]
      spanBatch[i]=s.batch;spanStart[i]=s.start;spanEnd[i]=s.end;spanSeed[i]=s.seed
      spanHot[i]=s.hot===undefined?0:s.hot?2:1
      spanBusy[i]=s.busy===undefined?NaN:s.busy
    }
    let total=0
    for(const group of cells.values())total+=group.length
    const cellKeys=new Int32Array(cells.size),cellOffsets=new Int32Array(cells.size+1),cellSpans=new Int32Array(total)
    let c=0,at=0
    for(const [key,group] of [...cells].sort((a,b)=>a[0]-b[0])){
      cellKeys[c]=key;cellOffsets[c++]=at
      for(let i=0;i<group.length;i++)cellSpans[at++]=group[i]
    }
    cellOffsets[c]=at
    const packed:PackedWalkers={batches,spanBatch,spanStart,spanEnd,spanSeed,spanHot,spanBusy,cellKeys,cellOffsets,cellSpans}
    const transfer:ArrayBuffer[]=[spanBatch.buffer,spanStart.buffer,spanEnd.buffer,spanSeed.buffer,spanHot.buffer,
      spanBusy.buffer,cellKeys.buffer,cellOffsets.buffer,cellSpans.buffer]
    for(const b of batches)transfer.push(b.coords.buffer,b.bits.buffer)
    return {packed,transfer}
  }
  self.onmessage=async({data:bytes}:MessageEvent<ArrayBuffer>)=>{
    try{
      const {packed,transfer}=await decode(bytes)
      postMessage({ok:true,value:packed},{transfer})
    }catch(error){
      postMessage({ok:false,error:error instanceof Error?error.message:String(error)})
    }
  }
}

export function trafficWorkerMain(){
  const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)
  const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
  const point=(v:unknown)=>Array.isArray(v)&&v.length===3&&finite(v[0])&&finite(v[1])&&finite(v[2])
  const edge=(v:unknown)=>rec(v)&&Array.isArray(v.p)&&v.p.every(point)&&finite(v.v)&&finite(v.w)&&Array.isArray(v.next)&&
    v.next.every(link=>Array.isArray(link)&&link.length===2&&Number.isInteger(link[0])&&Array.isArray(link[1])&&link[1].every(point))
  const valid=(v:unknown)=>{
    if(!rec(v)||v.version!==1||!rec(v.modes))return false
    const modes=v.modes
    return ['car','bus','cycle'].every(k=>{
      const e=modes[k]
      return e===undefined||Array.isArray(e)&&e.every(edge)
    })
  }
  self.onmessage=async({data:bytes}:MessageEvent<ArrayBuffer>)=>{
    try{
      const source=new Uint8Array(bytes)
      const value:unknown=source[0]===31
        ?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
        :JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
      if(!valid(value))throw Error('Invalid traffic.rc road network')
      postMessage({ok:true,value})
    }catch(error){
      postMessage({ok:false,error:error instanceof Error?error.message:String(error)})
    }
  }
}

export async function decodeWalkersOffThread(bytes:ArrayBuffer):Promise<ReturnType<typeof pedestrianIndex>>{
  const job=runStreetWorker<PackedWalkers>('RC walkers',walkersWorkerSource(),bytes)
  return job?pedestrianIndexFromPacked(await job):decodeWalkers(bytes)
}

export function decodeTrafficOffThread(bytes:ArrayBuffer):Promise<RoadNetwork>{
  const job=runStreetWorker<RoadNetwork>('RC traffic',trafficWorkerMain.toString(),bytes)
  return job??decodeTraffic(bytes)
}
