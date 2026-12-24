import assert from 'node:assert/strict'
import test from 'node:test'
import {PIECE,pieces} from '../web/ui/map/pieces.js'

const all=Uint8Array.from({length:PIECE*2+500},(_,i)=>i*7%251)
async function join(parts:AsyncIterable<Uint8Array>){
  const out:number[]=[]
  for await(const part of parts)for(const byte of part)out.push(byte)
  return Uint8Array.from(out)
}

test('a dropped connection costs the minimap one piece, not the whole file',async t=>{
  t.mock.method(console,'warn',()=>{})
  const asked:number[]=[]
  let drop=true
  t.mock.method(globalThis,'fetch',async(_:string,{headers}:{headers:{Range:string}})=>{
    const [from,to]=headers.Range.slice(6).split('-').map(Number)
    asked.push(from/PIECE)
    if(from>=all.length)return new Response('',{status:416})
    if(from===PIECE&&drop){drop=false;return new Response(new ReadableStream({pull(c){c.error(new TypeError('Load failed'))}}),{status:206})}
    return new Response(all.slice(from,to+1),{status:206})
  })
  assert.deepEqual(await join(pieces('map',async()=>{})),all)
  assert.deepEqual(asked,[0,1,1,2])
})

test('a host that sends only whole files is asked once',async t=>{
  let calls=0
  t.mock.method(globalThis,'fetch',async()=>{calls++;return new Response(all)})
  assert.deepEqual(await join(pieces('map')),all)
  assert.equal(calls,1)
})
