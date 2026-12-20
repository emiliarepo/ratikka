import assert from 'node:assert/strict'
import {test} from 'node:test'

const revision='1'.repeat(64)

test('game and data page share a fixed city base, including deferred assets',async()=>{
  const module='../web/core/city-url.js'
  const local:typeof import('../web/core/city-url.js')=await import(module)
  assert.ok(local.asset('city.json').pathname.endsWith('/city/city.json'))
  const tag={content:revision}
  Object.defineProperty(globalThis,'document',{configurable:true,value:{querySelector:()=>tag}})
  try{
    const pinned:typeof local=await import(module+'?test')
    tag.content='bad'
    for(const name of ['city.json','metro.rc','kartta.rc','map.webp','tiles/-27_3.rc'])
      assert.ok(pinned.asset(name).pathname.endsWith('/city/r/'+revision+'/'+name))
    assert.throws(()=>pinned.asset('../../metro.rc'))
    await assert.rejects(import(module+'?invalid'),/Invalid city revision/)
  }finally{Reflect.deleteProperty(globalThis,'document')}
})

test('Pages routes one exact immutable key and never falls back to legacy',async()=>{
  const url=new URL('../functions/city/[[path]].js',import.meta.url)
  type Serve=(context:unknown)=>Promise<Response>
  const api:{onRequestGet:Serve;onRequestHead:Serve}=await import(url.href)
  const keys:string[]=[]
  const get=async(key:string)=>{
    keys.push(key)
    return key.endsWith('fronts.json')?null:{body:'ok',size:2}
  }
  const route=(path:string,fn=api.onRequestGet)=>fn({
    request:{url:'https://test.invalid/city/'+path},params:{path:path.split('/')},
    waitUntil() {},env:{CITY_BUCKET:{get,head:get}}
  })
  Object.defineProperty(globalThis,'caches',{configurable:true,value:{
    default:{match:async()=>undefined,put:async()=>undefined}
  }})
  try{
    const root='r/'+revision+'/'
    for(const path of ['r/short/metro.rc',root+'../metro.rc','service.rc',root+'vehicle-mark.json',
      'trunk/metro.rc','matinkyla.json',root+'trunk/tiles/0_0.rc',root+'trunk/paths.rc',
      root+'tiles/a.rc',root+'tiles/%2e%2e',root+'tiles//0_0.rc','release.json'])
      assert.equal((await route(path)).status,404)
    assert.equal(keys.length,0)
    for(const name of ['city.json','metro.rc','tiles/-27_3.rc','release.json','service.rc',
      'matinkyla.json','kivenlahti.json','vuosaari.json','mellunmaki.json','trunk/city.json',
      'trunk/metro.rc','trunk/metro-world.rc','trunk/release.json','trunk/tiles/-41_-3.rc']){
      const response=await route(root+name)
      assert.equal(response.status,200)
      assert.equal(keys.at(-1),'city/'+root+name)
      assert.match(response.headers.get('cache-control')??'',/immutable/)
    }
    const before=keys.length
    assert.equal((await route(root+'fronts.json')).status,404)
    assert.deepEqual(keys.slice(before),['city/'+root+'fronts.json'])
    const legacy=await route('city.json',api.onRequestHead)
    assert.equal(keys.at(-1),'city/city.json')
    assert.match(legacy.headers.get('cache-control')??'',/must-revalidate/)
    assert.equal(legacy.body,null)
  }finally{Reflect.deleteProperty(globalThis,'caches')}
})
