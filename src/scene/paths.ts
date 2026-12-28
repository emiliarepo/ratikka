import {list,record} from '../core/rc.js'
import {fromShort} from '../core/short.js'
import {Column,Points,type Part} from '../core/survey.js'
import {packLists,restIn,tuckAway,type Packed} from '../core/tuck.js'
import {checkCrossing,vouchFor} from '../town/ground/decks.js'

// Safari keeps most of the memory that a large file needs while it is unpacked, some 300 MB for the paths of the region.
// So a worker unpacks it and ends, and the page only gets the blocks of numbers that stay.

export interface PathsRequest {bytes:ArrayBuffer;digest:string}
type Line=[holder:Record<string,unknown>,points:readonly Part[]|undefined,speed:readonly Part[]|undefined]
export interface Parcel {paths:unknown;decks?:Packed;rails?:Packed;lines:Line[]}
/** No parcel when the short file belongs to other paths. */
export type PathsReply={parcel:Parcel|undefined}|{error:string}

function parts(paths:unknown){
  if(!record(paths))return {}
  const {crossings,rata}=paths
  return {
    decks:list(crossings)&&crossings.every(record)?crossings:undefined,
    rails:record(rata)&&list(rata.lines)?rata.lines.filter(record):undefined,
  }
}
/** Most decks and tracks are far from any one ride, so their lists rest in few blocks of memory. */
function deckFields(decks:readonly object[]){
  const fields=new Set(decks.flatMap(deck=>Object.keys(deck)))
  // Read for every deck near the player, many times a second.
  fields.delete('axis')
  return [...fields]
}
const RAIL_FIELDS=['points']
export function restSurvey(paths:unknown){
  const {decks,rails}=parts(paths)
  if(decks)tuckAway(decks,deckFields(decks))
  if(rails)tuckAway(rails,RAIL_FIELDS)
}

async function open({bytes,digest}:PathsRequest){
  const value:unknown=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
  return fromShort(value,digest)
}

/** Takes the lists out of the records. Something else keeps their place, so that the fields stay in order. */
function takeOut(records:readonly Record<string,unknown>[],fields:readonly string[]){
  const packed=packLists(records,fields)
  for(const [i,row] of records.entries())for(const [k,field] of fields.entries())
    if(packed.at[i*fields.length+k]>=0)row[field]=null
  return packed
}
/** The paths in a form that can move to another thread. Uses up the paths. */
export function parcel(paths:unknown):Parcel{
  const {decks,rails}=parts(paths),lines:Line[]=[]
  if(decks&&!decks.every(checkCrossing))throw Error('Invalid crossing geometry in the short paths')
  if(record(paths)&&record(paths.routes))for(const route of Object.values(paths.routes))if(record(route))
    for(const holder of [route,route.start,route.end])if(record(holder)){
      const {points,speed}=holder
      const line:Line=[holder,points instanceof Points?points.parts:undefined,speed instanceof Column?speed.parts:undefined]
      if(line[1])holder.points=null
      if(line[2])holder.speed=null
      if(line[1]||line[2])lines.push(line)
    }
  return {paths,lines,decks:decks&&takeOut(decks,deckFields(decks)),rails:rails&&takeOut(rails,RAIL_FIELDS)}
}
/** The blocks of numbers, to hand over without a copy. */
export function blocks({decks,rails,lines}:Parcel){
  const found=new Set<ArrayBuffer>()
  for(const packed of [decks,rails])if(packed)for(const block of [packed.at,packed.whole,packed.exact])found.add(block.buffer)
  for(const [,points,speed] of lines)for(const part of [...points??[],...speed??[]])found.add(part.store.buffer)
  return [...found]
}
export function unparcel({paths,decks,rails,lines}:Parcel):unknown{
  for(const [holder,points,speed] of lines){
    if(points)holder.points=Points.from(points)
    if(speed)holder.speed=Column.from(speed)
  }
  const at=parts(paths)
  if(at.rails&&rails)restIn(at.rails,rails)
  if(at.decks&&decks){
    restIn(at.decks,decks)
    vouchFor(at.decks)
  }
  return paths
}

export async function pack(request:PathsRequest){
  const paths=await open(request)
  return paths===undefined?undefined:parcel(paths)
}

function away(request:PathsRequest){
  return new Promise<Parcel|undefined>((resolve,reject)=>{
    const worker=new Worker(new URL('./paths-worker.js',import.meta.url),{type:'module',name:'RC paths'})
    const fail=(why:string)=>{worker.terminate();reject(Error(why))}
    worker.onmessage=({data}:MessageEvent<PathsReply>)=>{
      worker.terminate()
      if('error' in data)reject(Error(data.error))
      else resolve(data.parcel)
    }
    worker.onmessageerror=()=>{fail('The paths did not come through')}
    worker.onerror=event=>{
      event.preventDefault()
      fail(event.message||'The paths worker stopped')
    }
    // A copy of the packed file, so that it is still here if the worker fails.
    worker.postMessage(request)
  })
}
/** The contents of `paths.rc` from its short form, or nothing when that was made from other paths. */
export async function readShort(bytes:ArrayBuffer,digest:string):Promise<unknown>{
  const request={bytes,digest}
  try{
    const parcel=await away(request)
    return parcel&&unparcel(parcel)
  }catch(error){
    console.warn('Reading the paths on the page',error)
    return open(request)
  }
}
