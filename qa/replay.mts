/** Makes the sound of a ride again without a browser, as a phone would turn it to the sides:
 * node qa/replay.mjs RIDE.heard.json.gz OUT.wav [--without kind,thing,...] [--only kind,thing,...] [--seconds N]
 * `qa.ride --log` writes the file. A tram answers to `own`, `body`, `wheels` and `tram`. */
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {Engine} from '../web/audio/engine/engine.js'
import {Packer} from '../web/audio/pack.js'
import type {Placed,SoundFrame} from '../web/audio/index.js'

const RATE=48000
type Call=[at:number,name:string,args:unknown[]]
const names=({kind,type,machine,part}:Placed)=>[kind,type??'',machine===0?'own':'',kind==='tram'?part===3?'body':'wheels':'']
export function replay(calls:readonly Call[],seconds:number,hears:(sound:Placed)=>boolean=()=>true,voices=16){
  const engine=new Engine(RATE,true),packer=new Packer(voices===16?10:voices),n=Math.floor(seconds*RATE/128),out=new Float32Array(n*256)
  let i=0
  for(let b=0;b<n;b++){
    for(;i<calls.length&&calls[i][0]<=b*128/RATE;i++){
      const [,name,[first]]=calls[i]
      if(name==='bell')engine.take(packer.ring(!!first))
      if(name!=='update')continue
      const frame=first as SoundFrame
      engine.take(packer.pack({...frame,placed:frame.placed?.filter(hears)}))
    }
    engine.render()
    for(let k=0;k<128;k++){out[(b*128+k)*2]=engine.left[k];out[(b*128+k)*2+1]=engine.right[k]}
  }
  return out
}
export function wav(x:Float32Array){
  const head=Buffer.alloc(44),data=Int16Array.from(x,v=>Math.round(Math.max(-1,Math.min(1,v))*32767)),size=data.byteLength
  head.write('RIFF',0);head.writeUInt32LE(36+size,4);head.write('WAVEfmt ',8);head.writeUInt32LE(16,16);head.writeUInt16LE(1,20);head.writeUInt16LE(2,22)
  head.writeUInt32LE(RATE,24);head.writeUInt32LE(RATE*4,28);head.writeUInt16LE(4,32);head.writeUInt16LE(16,34);head.write('data',36);head.writeUInt32LE(size,40)
  return Buffer.concat([head,Buffer.from(data.buffer)])
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const [file,out,...rest]=process.argv.slice(2),option=(name:string)=>{const at=rest.indexOf('--'+name);return at<0?undefined:rest[at+1]}
  const without=option('without')?.split(','),only=option('only')?.split(','),calls=JSON.parse(gunzipSync(readFileSync(file)).toString()) as Call[]
  const x=replay(calls,Number(option('seconds')??calls.at(-1)?.[0]??0),sound=>{
    const all=names(sound)
    return !without?.some(name=>all.includes(name))&&(!only||only.some(name=>all.includes(name)))
  })
  writeFileSync(out,wav(x))
}
