import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {tracks} from '../web/audio/score.js'
import {PiecedSource,framesOf,joint,type CueSource,type PlayerContext} from '../web/audio/pieces.js'

const RATE=48000,FRAME=1152
/** A steady noise that differs everywhere, so that only one place fits. */
const sound=(i:number)=>Math.sin(i*.37)*Math.sin(i*.0131+Math.sin(i*.0007)*9)*.5
interface Clip {duration:number,sampleRate:number,length:number,numberOfChannels:number,first:number,getChannelData():Float32Array}
/** Frames of 480 bytes with their number inside, as 160 kbit/s at 48 kHz has them. */
function file(frames:number){
  const bytes=new Uint8Array(frames*480),view=new DataView(bytes.buffer)
  for(let i=0;i<frames;i++){
    bytes.set([255,0xfb,0xa4,0],i*480)
    view.setUint32(i*480+4,i)
  }
  return bytes.buffer
}
type Playing=CueSource<Clip,unknown> & {at:number,offset:number,length:number}
/** A decoder that adds `extra` samples before every clip that does not start the file. */
function deck(extra:number){
  const played:Playing[]=[],ctx={
    currentTime:0,
    decodeAudioData:async(data:ArrayBuffer):Promise<Clip>=>{
      const count=data.byteLength/480,start=new DataView(data).getUint32(4)*FRAME,pad=start?extra:0
      const samples=Float32Array.from({length:count*FRAME},(_,i)=>i<pad?0:sound(start+i-pad))
      return {duration:samples.length/RATE,sampleRate:RATE,length:samples.length,numberOfChannels:2,first:start-pad,getChannelData:()=>samples}
    },
    createGain:()=>({gain:{value:1,cancelScheduledValues(){},setTargetAtTime(){}},connect:(node:unknown)=>node,disconnect(){}}),
    createBufferSource(){
      const source:Playing={buffer:null,onended:null,at:0,offset:0,length:0,connect:()=>({connect(){}}),disconnect(){},stop(){},
        start(at=0,offset=0,length=0){Object.assign(source,{at,offset,length});played.push(source)}}
      return source
    }
  }
  return {ctx:ctx satisfies PlayerContext<Clip,unknown>,played}
}
/** The sample of the whole track that a source begins with. */
const place=({buffer,offset}:Playing)=>(buffer?.first??NaN)+offset*RATE
const settle=()=>new Promise(resolve=>setTimeout(resolve,5))

test('every track of the game can play in pieces',()=>{
  for(const id of Object.keys(tracks)){
    const path='web/audio/tracks/'+id+'.mp3'
    assert.ok(existsSync(path),path)
    const {starts,rate}=framesOf(readFileSync(path))
    assert.ok(rate>=32000&&starts.length>1241,id)
  }
  assert.deepEqual(framesOf(new TextEncoder().encode('not music')).starts.length,1)
})

test('pieces go on exactly where the last one stopped, whatever the decoder adds',async()=>{
  for(const extra of [0,1728,2257,3500]){
    const {ctx,played}=deck(extra),source=await PiecedSource.open<Clip,unknown>(ctx,file(2000))
    assert.ok(source)
    source.connect({})
    let ended=0
    source.onended=()=>ended++
    source.start()
    const begin=played[0].at
    for(let i=0;i<4;i++){
      assert.equal(ended,0)
      ctx.currentTime=played[i].at+played[i].length
      played[i].onended?.(new Event('ended'))
      await settle()
    }
    assert.equal(ended,1)
    assert.equal(played.length,4)
    for(const one of played)assert.ok(Math.abs(place(one)-place(played[0])-(one.at-begin)*RATE)<1e-3)
    assert.ok(source.duration===1999*FRAME/RATE)
  }
})

test('two pieces of a track are in memory, not all of it',async()=>{
  const {ctx,played}=deck(1728),source=await PiecedSource.open<Clip,unknown>(ctx,file(5400))
  assert.ok(source)
  source.connect({})
  source.start()
  for(let i=0;i<5;i++){
    assert.ok(source.held<5400*480+13e6,String(source.held))
    ctx.currentTime=played[i].at+played[i].length
    played[i].onended?.(new Event('ended'))
    await settle()
  }
})

test('a stopped track loads no more pieces and ends once',async()=>{
  const {ctx,played}=deck(0),source=await PiecedSource.open<Clip,unknown>(ctx,file(4000))
  assert.ok(source)
  source.connect({})
  let ended=0
  source.onended=()=>ended++
  source.start()
  source.stop(1)
  for(const one of played)one.onended?.(new Event('ended'))
  await settle()
  assert.deepEqual([played.length,ended],[2,1])
})

test('a late piece keeps the beat',async()=>{
  const {ctx,played}=deck(0),source=await PiecedSource.open<Clip,unknown>(ctx,file(4000))
  assert.ok(source)
  source.connect({})
  source.start()
  ctx.currentTime=played[1].at+played[1].length+2
  played[0].onended?.(new Event('ended'))
  await settle()
  assert.equal(played[2].at,ctx.currentTime)
  assert.ok(Math.abs(place(played[2])-place(played[0])-(played[2].at-played[0].at)*RATE)<1e-3)
})

test('silence and other music have no joint',()=>{
  const a=Float32Array.from({length:9000},(_,i)=>sound(i)),b=Float32Array.from({length:9000},(_,i)=>sound(i*1.7+5e5))
  assert.equal(joint(new Float32Array(9000),100,a,100,50),undefined)
  assert.equal(joint(a,3000,b,3000,800),undefined)
  assert.equal(joint(a,3000,a.slice(500),3000,800),2500)
})
