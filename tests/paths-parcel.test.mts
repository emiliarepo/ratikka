import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync,gzipSync} from 'node:zlib'
import {blocks,pack,parcel,readShort,unparcel} from '../web/scene/paths.js'
import {fromShort} from '../web/core/short.js'
import {isTucked} from '../web/core/tuck.js'
import {soundDeck} from '../web/town/ground/decks.js'
import {Column,Points} from '../web/core/survey.js'

/** Everything written out as lists, with the fields in order. */
const plain=(value:unknown):unknown=>value instanceof Points||value instanceof Column?[...value]:Array.isArray(value)?value.map(plain):
  typeof value==='object'&&value!==null?Object.fromEntries(Object.entries(value).map(([key,v])=>[key,plain(v)])):value
const file=(bytes:Uint8Array)=>new Uint8Array(bytes).buffer
const deck=(way:string)=>({way,axis:[0,0,1,0,5,1,1,0],outline:{'~rows':[2,1,1,0,10,10,0,0,20]},rim:{'~rows':[4,1,1,0,10,1,0,2,0,3,1]},
  faces:[[7,'a',{'~corners':[1,3,10,5,20,0,30,1,0,1,0,0,1,2]}]],name:'Bridge'})
const paths=()=>({version:1,crossings:[deck('w1'),{...deck('w2'),towers:[]}],rata:{lines:[{ref:'P',points:{'~rows':[3,1,1,1,2,3,4,5,6]},last:1}]},
  routes:{'1-0':{line:'1',points:{'~rows':[3,2,1,100,1,250,0,-5,1]},speed:{'~runs':[20,2]},stops:[]},
    '1-1':{of:'1-0',start:{at:1,points:{'~rows':[3,0,1,1,1,1,1,1,1]},speed:{'~runs':[5,2]}}}}})
const short=(value:unknown=paths())=>({version:1,of:'a',paths:value})
/** As a worker hands it over. */
const moved=(value:ReturnType<typeof parcel>)=>structuredClone(value,{transfer:blocks(value)})
const same=(a:unknown,b:unknown)=>{
  assert.deepStrictEqual(plain(a),plain(b))
  assert.equal(JSON.stringify(plain(a)),JSON.stringify(plain(b)),'the fields keep their order')
}

test('paths from the worker equal the paths read on the page',async()=>{
  const sent=await pack({bytes:file(gzipSync(JSON.stringify(short()))),digest:'a'})
  assert(sent)
  const buffers=blocks(sent),got=unparcel(moved(sent)) as {crossings:object[];rata:{lines:object[]};routes:Record<string,{points:unknown}>}
  assert(buffers.length>4&&buffers.every(b=>b.byteLength===0),'handed over without a copy')
  same(got,fromShort(short(),'a'))
  assert(isTucked(got.crossings[0],'faces')&&isTucked(got.rata.lines[0],'points')&&!isTucked(got.crossings[0],'axis'))
  assert(got.crossings.every(soundDeck),'the checked decks are not unpacked for a second check')
  assert(got.routes['1-0'].points instanceof Points)
})
test('a broken deck or the paths of another city do not pass',async()=>{
  const broken=paths()
  broken.crossings[1].axis=[1,2]
  await assert.rejects(pack({bytes:file(gzipSync(JSON.stringify(short(broken)))),digest:'a'}),/crossing geometry/)
  assert.equal(await pack({bytes:file(gzipSync(JSON.stringify(short()))),digest:'b'}),undefined)
})
test('without a worker the page reads the file itself',async t=>{
  t.mock.method(console,'warn',()=>{})
  const bytes=file(gzipSync(JSON.stringify(short()))),host=globalThis as {Worker?:unknown},own=host.Worker
  try{
    host.Worker=undefined
    same(await readShort(bytes,'a'),fromShort(short(),'a'))
    host.Worker=class{onerror?:(e:object)=>void;terminate(){};postMessage(){queueMicrotask(()=>this.onerror?.({preventDefault(){},message:'no room'}))}}
    same(await readShort(bytes,'a'),fromShort(short(),'a'))
  }finally{host.Worker=own}
})

const city=process.env.RATIKKA_CITY??'web/city',whole=city+'/paths-short.rc'
if(existsSync(whole))test('every value of the city comes through',async()=>{
  const bytes=readFileSync(whole),digest=createHash('sha256').update(readFileSync(city+'/paths.rc')).digest('hex')
  const sent=await pack({bytes:file(bytes),digest})
  assert(sent)
  same(unparcel(moved(sent)),fromShort(JSON.parse(gunzipSync(bytes).toString()),digest))
})
