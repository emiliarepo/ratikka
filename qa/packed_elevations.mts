// Compare the exact packaged heights with the compiler output using the game reader.
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {hydrate} from '../web/town/ground/spatial.js'
import {readElevations} from '../web/town/ground/elevations.js'
import {record} from '../web/core/rc.js'

function tile(path:string){
  const data=readFileSync(path)
  const obj:unknown=JSON.parse(gunzipSync(data).toString())
  assert.ok(record(obj),path)
  return {data,obj}
}

const [source,packed,mode]=process.argv.slice(2)
assert.ok(source&&packed,'Pass compiler and packaged tile directories')
const files=readdirSync(source).filter(name=>name.endsWith('.rc')).sort()
assert.ok(files.length)
assert.deepEqual(readdirSync(packed).filter(name=>name.endsWith('.rc')).sort(),files)
let bytes=0,compact=0,samples=0
for(const name of files){
  const src=tile(join(source,name)),dest=tile(join(packed,name))
  bytes+=src.data.length
  compact+=dest.data.length
  if(mode==='--compact-source'){
    assert.deepEqual(src.data,dest.data,name)
    assert.equal(dest.obj.h,undefined,name)
    const result=hydrate(dest.obj)
    assert.equal(result.key+'.rc',name)
    assert.equal(result.h.length,193*193,name)
    samples+=result.h.length
    continue
  }
  const {h,...old}=src.obj,{hPlanes,...rest}=dest.obj
  assert.ok(typeof h==='string'&&typeof hPlanes==='string',name)
  assert.deepEqual(rest,old,name)
  const expected=Buffer.from(h,'base64'),heights=readElevations(undefined,hPlanes)
  assert.deepEqual(Buffer.from(heights.buffer,heights.byteOffset,heights.byteLength),expected,name)
  // Both hydration paths apply surveyed stair landings after decoding.
  const result=hydrate(dest.obj)
  assert.equal(result.key+'.rc',name)
  if(rest.steps!==undefined)assert.deepEqual(result.h,hydrate(src.obj).h,name)
  else assert.deepEqual(result.h,heights,name)
  samples+=result.h.length
}
console.log({tiles:files.length,samples,bytes,compact})
