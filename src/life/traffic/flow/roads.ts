import type {Platform} from '../../../town/ground/spatial.js'
import {flatWays,packedWays} from './map.js'
import {build,type Bounds,type Net} from './net.js'

export interface RoadRequest {ways:Int32Array<ArrayBuffer>;bounds:Bounds;platforms:readonly Platform[]}
export type RoadReply={net:Net}|{error:string}

export function readRoads({ways,bounds,platforms}:RoadRequest){return build(packedWays(ways),bounds,true,platforms)}

/** Build the complete motor network once, off the rendering thread. */
export function allRoads(traffic:unknown,bounds:Bounds,platforms:readonly Platform[]):Promise<Net>{
  const ways=flatWays(traffic,true)
  if(!ways)throw Error('Missing roads in traffic.rc')
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./roads-worker.js',import.meta.url),{type:'module',name:'RC roads'})
    worker.onmessage=({data}:MessageEvent<RoadReply>)=>{
      worker.terminate()
      if('net' in data)resolve(data.net)
      else reject(Error(data.error))
    }
    worker.onerror=event=>{
      event.preventDefault()
      worker.terminate()
      reject(Error(event.message||'The road worker stopped'))
    }
    worker.postMessage({ways,bounds,platforms} satisfies RoadRequest,[ways.buffer])
  })
}
