import {flatWays,packedWays} from './map.js'
import {build,type Bounds,type Net} from './net.js'
import type {TrafficData as RoadNetwork} from '../index.js'
import {finite,list,numbers,record} from '../../../core/rc.js'

const point=(value:unknown)=>numbers(value)&&value.length===3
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
export async function decodeTraffic(bytes:ArrayBuffer):Promise<RoadNetwork>{
  const source=new Uint8Array(bytes)
  const value:unknown=source[0]===31
    ?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
    :JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
  if(!roads(value))throw Error('Invalid traffic.rc road network')
  return value
}

export type RoadRequest={bounds:Bounds}&({ways:Int32Array<ArrayBuffer>}|{bytes:ArrayBuffer})
type Ready={net:Net;traffic?:RoadNetwork}
export type RoadReply=Ready|{error:string}

function flatten(traffic:RoadNetwork){
  const ways=flatWays(traffic,true)
  if(!ways)throw Error('Missing roads in traffic.rc')
  return ways
}

export async function readRoads(request:RoadRequest):Promise<Ready>{
  if('ways' in request)return {net:build(packedWays(request.ways),request.bounds)}
  const data=await decodeTraffic(request.bytes)
  const net=build(packedWays(flatten(data)),request.bounds)
  // Motor lanes now live in net. Only the cycle paths and kerbs still need their source rows.
  return {net,traffic:{version:data.version,kerbs:data.kerbs,modes:{cycle:data.modes.cycle}}}
}

/** Build the complete motor network once, off the rendering thread. */
export function allRoads(traffic:RoadNetwork|ArrayBuffer,bounds:Bounds):Promise<{net:Net;traffic:RoadNetwork}>{
  const request:RoadRequest=traffic instanceof ArrayBuffer?{bytes:traffic,bounds}:{ways:flatten(traffic),bounds}
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./roads-worker.js',import.meta.url),{type:'module',name:'RC roads'})
    worker.onmessage=({data}:MessageEvent<RoadReply>)=>{
      worker.terminate()
      if('error' in data)reject(Error(data.error))
      else if(data.traffic)resolve({net:data.net,traffic:data.traffic})
      else if(!(traffic instanceof ArrayBuffer))resolve({net:data.net,traffic})
      else reject(Error('Missing cycle paths from the road worker'))
    }
    worker.onerror=event=>{
      event.preventDefault()
      worker.terminate()
      reject(Error(event.message||'The road worker stopped'))
    }
    worker.postMessage(request,['bytes' in request?request.bytes:request.ways.buffer])
  })
}
