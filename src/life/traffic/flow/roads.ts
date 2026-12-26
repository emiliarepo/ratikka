import {streamAtlas} from '../../../ui/map/atlas.js'
import {finite,list,record} from '../../../core/rc.js'
import {patiently} from '../../../core/patient.js'
import {complete,type Work} from '../../../core/works.js'
import {estimate,packedWays,type Known} from './map.js'
import {build,type Bounds,type Net} from './net.js'

// Reads the roads of the published street map in a worker. They lead the
// file, so the rest of it is never downloaded.
export interface RoadRequest {
  url:string
  ways?:Int32Array<ArrayBuffer>  // rows packed with the city, which need no map
  known:Float64Array    // surveyed sections, six numbers each
  rails:Float32Array    // x and z along every street tram line
  lanes:Float32Array    // x, z and direction along the lanes the interacting controller drives near them
  bounds:Bounds
  streets:boolean       // main roads alone take a tenth of the download
}
export type RoadReply={net:Net}|{error:string}

const enough=Symbol('enough')
type Rows=Parameters<typeof estimate>[0]
async function readRows(streets:boolean,body:()=>Promise<ReadableStream<Uint8Array>>){
  const main:Rows[number][]=[],street:Rows[number][]=[],bridges=new Set<number>()
  const wanted=new Set(streets?['main','bridge','street']:['main','bridge'])
  let last=''
  try{
    await streamAtlas(await body(),(key,id,points,count,name)=>{
      if(!wanted.has(key))return
      if(typeof id!=='number')throw Error('Invalid road in '+key)
      if(key==='bridge'){bridges.add(id);return}
      const row=[id,Array.from({length:count},(_,i)=>[points[i*2],points[i*2+1]] as const),name] as const
      if(key==='main')main.push(row)
      else street.push(row)
    },key=>{
      wanted.delete(last)
      last=key
      if(!wanted.size)throw enough
    })
  }catch(error){if(error!==enough)throw error}
  return {main,street,bridges}
}
export async function readRoads(request:RoadRequest,body:()=>Promise<ReadableStream<Uint8Array>>):Promise<Net>{
  if(request.ways)return build(packedWays(request.ways),request.rails,request.bounds,true,request.lanes)
  const {main,street,bridges}=await patiently(()=>readRows(request.streets,body))
  const known:Known[]=[],k=request.known
  for(let i=0;i<k.length;i+=6)known.push({id:k[i],x0:k[i+1],z0:k[i+2],x1:k[i+3],z1:k[i+4],v:k[i+5]})
  return build(estimate(main,street,bridges,known),request.rails,request.bounds,false,request.lanes)
}

/** Car sections of the older street network, which fix directions and speeds. */
export function surveyed(traffic:unknown){
  const out:number[]=[]
  if(record(traffic)&&record(traffic.modes)&&list(traffic.modes.car))for(const e of traffic.modes.car){
    if(!record(e)||!finite(e.w)||!finite(e.v)||!list(e.p))continue
    const a=e.p[0],b=e.p[e.p.length-1]
    if(list(a)&&list(b)&&finite(a[0])&&finite(a[2])&&finite(b[0])&&finite(b[2]))out.push(e.w,a[0],a[2],b[0],b[2],e.v)
  }
  return new Float64Array(out)
}

/** Where the interacting controller drives cars within reach of a track. */
export const drivenLanes=(traffic:unknown,rails:ArrayLike<number>):Float32Array=>complete(drivenLanesSteps(traffic,rails))
export function* drivenLanesSteps(traffic:unknown,rails:ArrayLike<number>):Work<Float32Array>{
  const size=32,near=new Set<number>(),around=new Set<number>(),out:number[]=[],key=(x:number,z:number)=>Math.floor(x/size)+65536*Math.floor(z/size)
  for(let i=0;i<rails.length;i+=2)for(let u=-1;u<2;u++)for(let v=-1;v<2;v++)near.add(key(rails[i],rails[i+1])+u+65536*v)
  yield
  for(const k of near)for(let u=-1;u<2;u++)for(let v=-1;v<2;v++)around.add(k+u+65536*v)
  yield
  if(record(traffic)&&record(traffic.modes)&&list(traffic.modes.car))for(let idx=0;idx<traffic.modes.car.length;idx++){
    if(idx>0&&(idx&63)===0)yield
    const e=traffic.modes.car[idx]
    if(!record(e)||!list(e.p))continue
    for(let i=1;i<e.p.length;i++){
      const a:unknown=e.p[i-1],b:unknown=e.p[i]
      if(!list(a)||!list(b)||!finite(a[0])||!finite(a[2])||!finite(b[0])||!finite(b[2]))continue
      const dx=b[0]-a[0],dz=b[2]-a[2]
      if(dx*dx+dz*dz<=size*size&&!around.has(key(a[0],a[2])))continue
      const d=Math.hypot(dx,dz),n=Math.ceil(d/6)
      for(let j=0;j<=n&&d;j++){
        const x=a[0]+dx*j/n,z=a[2]+dz*j/n
        if(near.has(key(x,z)))out.push(x,z,dx/d,dz/d)
      }
    }
  }
  return new Float32Array(out)
}

export function loadRoads(request:RoadRequest):Promise<Net>{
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
    worker.postMessage(request,[request.known.buffer,request.rails.buffer,request.lanes.buffer,...request.ways?[request.ways.buffer]:[]])
  })
}
