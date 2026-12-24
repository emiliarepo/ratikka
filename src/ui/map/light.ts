import {asset,cityResponse} from '../../town/ground/files.js'
import {patiently} from '../../core/patient.js'
import type {Bucket,Prepared} from './atlas.js'
import {AtlasReader,CompactWays,trace} from './compact.js'

/** Metres between two points that are kept, for each kind of shape. */
export const GAPS:Readonly<Record<string,number>>={main:3,street:3,bridge:3,rail:3,buildings:2.5,water:4,green:5,sea:5}
/** Milliseconds of reading before the page gets its turn, and bytes between two looks at the clock. */
const SLICE=6,PIECE=16384
type Shape=[Int16Array,number,number]

/** The shapes in the full map's squares of 512 m, each with its real extent. They stay packed, and `scale` says how fine to draw them. */
export function squares(ways:CompactWays,scale:()=>number){
  const groups:Prepared['groups']={},water=new Path2D()
  for(const {kind,points,ends,boxes} of ways.batches){
    const own=new Map<number,{bucket:Bucket;shapes:Shape[]}>()
    for(let i=0;i<ends.length;i++){
      const from=i?ends[i-1]:0,j=4*i
      if(kind==='sea'){trace(water,points,from,ends[i],0);water.closePath();continue}
      const id=(points[from]>>9)*1000+(points[from+1]>>9)
      let square=own.get(id)
      if(!square){
        const shapes:Shape[]=[]
        own.set(id,square={shapes,bucket:{l:Infinity,t:Infinity,r:-Infinity,b:-Infinity,
          path:c=>{for(const shape of shapes)trace(c,...shape,.7/scale())}}})
        ;(groups[kind]??=[]).push(square.bucket)
      }
      square.shapes.push([points,from,ends[i]])
      const {bucket}=square
      bucket.l=Math.min(bucket.l,boxes[j]);bucket.t=Math.min(bucket.t,boxes[j+1])
      bucket.r=Math.max(bucket.r,boxes[j+2]);bucket.b=Math.max(bucket.b,boxes[j+3])
    }
  }
  return {groups,water}
}

/** The shapes of the small map file, still packed. */
export function readLight(gaps:Readonly<Record<string,number>>,signal?:AbortSignal,reached:(step:string)=>void=()=>{}){
  return patiently(async()=>{
    const {body}=await cityResponse(asset('minimap.rc'),signal)
    reached('file here')
    if(!body)throw Error('Missing map atlas')
    const ways=new CompactWays(),reader=new AtlasReader(ways,gaps),input=body.getReader()
    let due=performance.now()+SLICE
    try{
      read:for(let part=await input.read();!part.done;part=await input.read()){
        for(let at=0;at<part.value.length;at+=PIECE){
          if(reader.feed(part.value.subarray(at,at+PIECE)))break read
          if(performance.now()<due)continue
          // The ride goes on under the map.
          await new Promise(done=>setTimeout(done))
          due=performance.now()+SLICE
        }
      }
    }finally{await input.cancel().catch(()=>{})}
    return {ways,reader}
  }).then(({ways,reader})=>({ways,bounds:reader.finish()}))
}

/** The map for a phone. The full file unpacks to 141 MB, and a phone in the middle of a ride then closes the page.
 * The minimap's has 7 MB, with the streets, rails, water and larger houses, but no names and footpaths. */
export async function prepareLight(scale:()=>number,signal?:AbortSignal,reached:(step:string)=>void=()=>{}):Promise<Prepared>{
  const {ways,bounds}=await readLight(GAPS,signal,reached)
  reached('read')
  return {bounds,...squares(ways,scale),platforms:[]}
}
