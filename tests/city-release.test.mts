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
    request:new Request('https://test.invalid/city/'+path),params:{path:path.split('/')},
    waitUntil() {},env:{CITY_BUCKET:{get,head:get}}
  })
  Object.defineProperty(globalThis,'caches',{configurable:true,value:{
    default:{match:async()=>undefined,put:async()=>undefined}
  }})
  try{
    const root='r/'+revision+'/'
    for(const path of ['r/short/metro.rc',root+'../metro.rc','service.rc','vehicle-mark.json','minimap.rc',
      'trunk/metro.rc','matinkyla.json','release.json',root+'trunk/../city.json',root+'other/city.json',
      root+'tiles/a.rc',root+'tiles/%2e%2e',root+'tiles//0_0.rc',root+'.env',root+'city.json.map'])
      assert.equal((await route(path)).status,404)
    assert.equal(keys.length,0)
    for(const name of ['city.json','metro.rc','minimap.rc','a-file-of-the-next-city.rc','tiles/-27_3.rc','release.json','service.rc',
      'matinkyla.json','kivenlahti.json','vuosaari.json','mellunmaki.json','trunk/city.json',
      'trunk/metro.rc','trunk/metro-world.rc','trunk/release.json','trunk/tiles/-41_-3.rc']){
      const response=await route(root+name)
      assert.equal(response.status,200)
      assert.equal(keys.at(-1),'city/'+root+name)
      assert.match(response.headers.get('cache-control')??'',/immutable/)
      // Cloudflare compresses JSON on the way, and the other .rc files are compressed already.
      assert.equal(response.headers.get('content-type')?.startsWith('application/json'),!name.endsWith('.rc')||name==='trunk/metro-world.rc')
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

test('the city route answers one byte range and caches only whole files',async()=>{
  const url=new URL('../functions/city/[[path]].js',import.meta.url)
  const api:{onRequestGet(context:unknown):Promise<Response>}=await import(url.href)
  const file=Uint8Array.from({length:100},(_,i)=>i),later:Promise<unknown>[]=[],stored:[Request,Response][]=[],matched:(string|null)[]=[]
  const get=async(_:string,options?:{range:{offset:number;length?:number}})=>{
    const {offset=0,length=file.length}=options?.range??{}
    return {body:file.slice(offset,offset+length),size:file.length}
  }
  const ask=(range?:string)=>{
    const path='r/'+'a'.repeat(64)+'/horizon.rc'
    return api.onRequestGet({request:new Request('https://test.invalid/city/'+path,{headers:range?{Range:range}:{}}),
      params:{path:path.split('/')},waitUntil(work:Promise<unknown>){later.push(work)},env:{CITY_BUCKET:{get}}})
  }
  Object.defineProperty(globalThis,'caches',{configurable:true,value:{default:{
    match:async(request:Request)=>void matched.push(request.headers.get('range')),
    put:async(request:Request,response:Response)=>void stored.push([request,response])}}})
  try{
    for(const [range,from,to] of [['bytes=0-19',0,19],['bytes=20-',20,99],['bytes=90-400',90,99]] as const){
      const response=await ask(range)
      assert.equal(response.status,206)
      assert.equal(response.headers.get('content-range'),`bytes ${from}-${to}/100`)
      assert.deepEqual(new Uint8Array(await response.arrayBuffer()),file.slice(from,to+1))
      assert.equal(matched.at(-1),range)
    }
    for(const range of [undefined,'bytes=-5','bytes=5-2','bytes=0-1,4-5']){
      const response=await ask(range)
      assert.equal(response.status,200)
      assert.equal((await response.arrayBuffer()).byteLength,100)
    }
    assert.equal((await ask('bytes=100-')).status,416)
    await Promise.all(later)
    assert.ok(stored.length)
    for(const [request,response] of stored){
      assert.equal(request.headers.get('range'),null)
      assert.equal(response.status,200)
      assert.equal(response.headers.get('content-range'),null)
      assert.equal(response.headers.get('content-length'),'100')
    }
  }finally{Reflect.deleteProperty(globalThis,'caches')}
})

test('the film route serves only numbered trailers',async()=>{
  const url=new URL('../functions/film/[[path]].js',import.meta.url)
  const api:{onRequestGet(context:unknown):Promise<Response>}=await import(url.href),keys:string[]=[]
  const ask=(path:string,range?:string)=>api.onRequestGet({params:{path:path.split('/')},waitUntil() {},
    request:new Request('https://test.invalid/film/'+path,{headers:range?{Range:range}:{}}),
    env:{CITY_BUCKET:{get:async(key:string)=>{keys.push(key);return {body:'film',size:4}}}}})
  Object.defineProperty(globalThis,'caches',{configurable:true,value:{default:{match:async()=>undefined,put:async()=>undefined}}})
  try{
    for(const path of ['trailer-3.mp4','trailer-3-phone.mp4']){
      const whole=await ask(path)
      assert.equal(whole.status,200)
      assert.equal(whole.headers.get('content-type'),'video/mp4')
      // Safari plays nothing from a host that ignores this.
      assert.equal((await ask(path,'bytes=0-1')).status,206)
    }
    keys.length=0
    for(const path of ['city.json','../city/city.json','trailer.mp4','trailer-3.mp4/x','r/trailer-3.mp4'])
      assert.equal((await ask(path)).status,404,path)
    assert.deepEqual(keys,[])
  }finally{Reflect.deleteProperty(globalThis,'caches')}
})

test('the route of the check data serves only the files of a set',async()=>{
  const url=new URL('../functions/checks/[[path]].js',import.meta.url),set='a'.repeat(64)
  const api:{onRequestGet(context:unknown):Promise<Response>}=await import(url.href),keys:string[]=[]
  const ask=(path:string)=>api.onRequestGet({params:{path:path.split('/')},waitUntil() {},
    request:new Request('https://test.invalid/checks/'+path),
    env:{CITY_BUCKET:{get:async(key:string)=>{keys.push(key);return {body:'data',size:4}}}}})
  Object.defineProperty(globalThis,'caches',{configurable:true,value:{default:{match:async()=>undefined,put:async()=>undefined}}})
  try{
    const files=['release.json','manifest.json','README.txt','ways.jsonl.gz','survey-000.tif'].map(name=>set+'/'+name)
    for(const path of files)assert.equal((await ask(path)).status,200,path)
    assert.deepEqual(keys,files.map(path=>'checks/'+path))
    keys.length=0
    for(const path of ['release.json','r/'+set+'/city.json',set+'/city.json',set+'/../city/city.json',set+'/survey-1.tif','A'.repeat(64)+'/release.json'])
      assert.equal((await ask(path)).status,404,path)
    assert.deepEqual(keys,[])
  }finally{Reflect.deleteProperty(globalThis,'caches')}
})
