import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import test from 'node:test'
import type * as Update from '../native/desktop/update.cjs'

const {findUpdate}=createRequire(import.meta.url)('../native/desktop/update.cjs') as typeof Update
const url=(version:string,label:string)=>`https://github.com/emiliarepo/ratikka/releases/download/v${version}/RATIKKA-${version}-${label}.zip`
const reply=(body:unknown,ok=true)=>async()=>({ok,json:async()=>body})
const release=(version:string,...labels:string[])=>({tag_name:'v'+version,
  assets:labels.map(label=>({browser_download_url:url(version,label)}))})

test('a newer release offers the download for this system',async()=>{
  const get=reply(release('2.10.0','macos-arm64','windows-x64'))
  assert.deepEqual(await findUpdate('2.9.3','win32-x64',get),{version:'2.10.0',url:url('2.10.0','windows-x64')})
  assert.deepEqual(await findUpdate('2.9.3','darwin-arm64',get),{version:'2.10.0',url:url('2.10.0','macos-arm64')})
  assert.equal(await findUpdate('2.9.3','linux-x64',get),null)
  assert.equal(await findUpdate('2.9.3','win32-arm64',get),null)
})

test('the same, older or malformed releases offer nothing',async()=>{
  for(const version of ['2.10.0','2.9.9','1.99.99','3.0.0-beta','latest'])
    assert.equal(await findUpdate('2.10.0','win32-x64',reply(release(version,'windows-x64'))),null,version)
  for(const body of [null,[],{},{tag_name:'v3.0.0'},{tag_name:'v3.0.0',assets:[{browser_download_url:'https://example.invalid/RATIKKA.zip'}]}])
    assert.equal(await findUpdate('2.10.0','win32-x64',reply(body)),null)
  assert.equal(await findUpdate('2.10.0','win32-x64',reply(release('3.0.0','windows-x64'),false)),null)
  assert.equal(await findUpdate('2.10.0','win32-x64',async()=>{throw Error('offline')}),null)
})
