import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import {readSceneData,decodeWalkers,decodeWalkersOffThread,decodeTrafficOffThread,walkersWorkerSource,trafficWorkerMain} from '../web/scene/scene-data.js'
import {pedestrianIndex,pedestrianIndexFromPacked,type PackedWalkers} from '../web/life/walkers/index.js'

function bundle(){
  const points=[[0,0,0],[50,0,0]]
  const meta={bounds:[0,0,192,192],cells:['0_0'],extras:['signals.rc']}
  const paths={version:1,routes:{'12-0':{first:0,last:50,length:50,points,speed:[12,12],
    stops:[{s:0,side:1},{s:50,side:1}]}},turns:{'12-0':{to:'12-0',reverse:false}},bridges:[],crossings:[],
    platforms:[{track:'12-0',name:'Fixture',code:'H0000',side:1,s:10,width:3,start:0,end:25,
      points:[[0,0,0,1,0],[25,0,0,1,0]]}]}
  const roads={version:1,modes:{car:[{p:points,v:10,w:4,next:[[0,points]]}]}}
  const people={version:1,loops:[{hot:false,points:[[0,0,5],[1,1,7,3,0,false]]}]}
  return [meta,paths,roads,people] as const
}
test('scene reader preserves original package objects and accepts optional metadata',()=>{
  const data=bundle(),scene=readSceneData(...data)
  assert.equal(scene.meta,data[0]);assert.equal(scene.paths,data[1])
  assert.equal(scene.traffic,data[2]);assert.equal(scene.walkers,data[3])
})
test('scene reader rejects malformed render payloads before constructing the stage',()=>{
  const [meta,paths,roads,people]=bundle()
  assert.throws(()=>readSceneData({...meta,bounds:[0,0,192]},paths,roads,people),/city.json/)
  assert.throws(()=>readSceneData(meta,{...paths,platforms:[{...paths.platforms[0],s:undefined}]},roads,people),/paths.rc/)
  assert.throws(()=>readSceneData(meta,{...paths,yard:{pads:[]}},roads,people),/paths.rc/)
  assert.throws(()=>readSceneData(meta,paths,{version:1,modes:{car:[{p:[[0,0]],v:5,w:4,next:[]}]}},people),/traffic.rc/)
  assert.throws(()=>readSceneData(meta,paths,roads,{...people,loops:[{points:[[1,2,'bad']]}]}),/walkers.rc/)
})
const files=['city.json','paths.rc','traffic.rc','walkers.rc'].map(name=>new URL('../web/city/'+name,import.meta.url))
function decoded(url:URL):unknown{
  const data=readFileSync(url)
  return JSON.parse((data[0]===31?gunzipSync(data):data).toString('utf8'))
}
test('installed city payload agrees with the renderer input contracts',{skip:!files.every(existsSync)},()=>{
  const scene=readSceneData(decoded(files[0]),decoded(files[1]),decoded(files[2]),decoded(files[3]))
  assert.ok(scene.meta.cells.length)
  assert.ok(scene.paths.platforms.length)
  assert.ok(scene.walkers.loops.length)
})

test('packed pedestrian index round-trip and off-thread fallbacks match direct decode',async()=>{
  const [,,roads,]=bundle()
  const loops=[
    {hot:true,points:[[10,10,5,0,1,false],[140,10,7,0,0,true],[140,140,9,0,0,false]]},
    {busy:0.65,points:[[20,25,11,0,0,false],[40,25,13,0,1,true],[30,45,17,0,0,false]]},
    {hot:false,points:[[-200,-200,19],[ -180,-200,23],[-190,-180,29]]},
    {busy:.2,points:[[-61234.57,24.07,3],[-61200.29,24.11,3],[-61200.31,57.99,4]]},
  ]
  const rawWalkers=gzipSync(Buffer.from(JSON.stringify({version:1,loops})))
  const rawBuf=rawWalkers.buffer.slice(rawWalkers.byteOffset,rawWalkers.byteOffset+rawWalkers.byteLength)
  const direct=await decodeWalkers(rawBuf)
  const restored=pedestrianIndexFromPacked(direct.pack().packed)
  const offThread=await decodeWalkersOffThread(rawBuf)
  for(const p of [{x:25,z:25},{x:135,z:12},{x:-190,z:-190},{x:-61210,z:30}]){
    const norm=(idx:typeof direct)=>[...idx.nearby(p)].map(l=>({
      xy:[...l.xy],flags:[...l.flags],length:l.length,actors:l.actors,rush:l.rush(),
    }))
    assert.deepEqual(norm(restored),norm(direct))
    assert.deepEqual(norm(offThread),norm(direct))
    assert.deepEqual(restored.ways(p.x,p.z,40),direct.ways(p.x,p.z,40))
    assert.deepEqual(offThread.ways(p.x,p.z,40),direct.ways(p.x,p.z,40))
  }
  // Corners that are not whole centimetres, or too far apart, keep all their digits.
  for(const x of [10.123456,900]){
    const index=pedestrianIndex(),points=[[10,10,5],[x,10,7],[30,45,17]] as [number,number,number][]
    index.append([{hot:true,points},{hot:true,points:[[20,20,1],[20.01,30,1],[30,30,2]]}])
    const packed=pedestrianIndexFromPacked(index.pack().packed)
    assert.deepEqual([...packed.nearby({x:10,z:10})].map(l=>[...l.xy]),[...index.nearby({x:10,z:10})].map(l=>[...l.xy]))
  }
  const rawTraffic=gzipSync(Buffer.from(JSON.stringify(roads)))
  const trafficBuf=rawTraffic.buffer.slice(rawTraffic.byteOffset,rawTraffic.byteOffset+rawTraffic.byteLength)
  assert.deepEqual(await decodeTrafficOffThread(trafficBuf),roads)
  // Execute the serialized self-contained worker bodies directly in isolation.
  async function execWorker<R>(source:string,bytes:ArrayBuffer):Promise<R>{
    const selfBox:{onmessage?:(e:{data:ArrayBuffer})=>Promise<void>}={}
    let reply:{ok:true;value:R}|{ok:false;error:string}|undefined
    const runner=new Function('self','postMessage',`(${source})()`) as (s:typeof selfBox,pm:(m:typeof reply,options?:StructuredSerializeOptions)=>void)=>void
    runner(selfBox,(msg,options)=>{reply=structuredClone(msg,options)})
    assert.ok(selfBox.onmessage)
    await selfBox.onmessage({data:bytes})
    assert.ok(reply&&reply.ok,reply&&!reply.ok?reply.error:'no reply')
    return reply.value
  }
  const wPacked=await execWorker<PackedWalkers>(walkersWorkerSource(),rawBuf)
  assert.ok(wPacked.batches[0].coords instanceof Int16Array)
  assert.deepEqual(wPacked,direct.pack().packed)
  const tDecoded=await execWorker<typeof roads>(trafficWorkerMain.toString(),trafficBuf)
  assert.deepEqual(tDecoded,roads)
})

test('a long step keeps its batch wide without changing later pedestrian loops',()=>{
  const index=pedestrianIndex()
  for(const x of [1,800,3.25,4.125,5]){
    index.append([{points:[[0,0,1],[x,2,2],[5,6,3]]},{points:[[10,10,4],[12,11,5],[11,14,6]]}])
  }
  const {packed,transfer}=index.pack()
  assert.deepEqual(packed.batches.map(b=>b.coords.BYTES_PER_ELEMENT),[2,8,2,8,2])
  for(const batch of packed.batches)if('starts' in batch)assert.equal(batch.starts.buffer,batch.coords.buffer)
  const nearby=(source:typeof index)=>[...source.nearby({x:1,z:1})].map(loop=>[...loop.xy])
  const expected=nearby(index)
  const copy=pedestrianIndexFromPacked(structuredClone(packed,{transfer}))
  assert.deepEqual(nearby(copy),expected)
})
