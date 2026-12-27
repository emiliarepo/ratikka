import {createServer} from 'node:http'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {existsSync,statSync} from 'node:fs'
import test from 'node:test'
import {build} from 'esbuild'
import {menuLight,menuSkies,nightAt} from '../web/render/helsinki.js'

test('the initial menu import graph excludes the engine and city',async()=>{
  const {metafile}=await build({entryPoints:['web/main.js'],bundle:true,write:false,metafile:true,
    format:'esm',plugins:[{name:'defer',setup(builder){
      builder.onResolve({filter:/.*/},args=>args.kind==='dynamic-import'?{external:true}:undefined)
    }}]})
  assert.ok(!('web/core/route.js' in metafile.inputs))
  for(const path of Object.keys(metafile.inputs))
    assert.match(path,/^web\/(main\.js|(?:core|ui|render)\/)/,path)
})

test('the title follows the Helsinki sun even on short winter days',()=>{
  assert.equal(nightAt(16,'winter'),true)
  assert.equal(nightAt(16,'summer'),false)
  assert.equal(nightAt(23,'summer'),true)
  assert.equal(nightAt(12,'winter'),false)
})

test('title stills exist and stay compact for mobile first load',()=>{
  for(const shape of ['landscape','portrait'])for(const season of ['','-winter'])for(const light of ['','-grey','-dusk','-night']){
    const name='menu-'+shape+season+light
    const file=new URL('../web/identity/'+name+'.webp',import.meta.url)
    assert.ok(existsSync(file),name)
    assert.ok(statSync(file).size<=60_000,name+' too large: '+statSync(file).size)
  }
})

test('reading menu pages and saved sightings does not load the renderer or city',async()=>{
  const {metafile}=await build({entryPoints:['web/ui/early.js'],bundle:true,write:false,metafile:true,
    format:'esm',plugins:[{name:'defer',setup(builder){
      builder.onResolve({filter:/.*/},args=>args.kind==='dynamic-import'?{external:true}:undefined)
    }}]})
  for(const path of Object.keys(metafile.inputs))
    assert.doesNotMatch(path,/three\/|web\/(app\.js|scene\/|town\/|travel\/session\.js)/,path)
})

test('the first picture follows the local sun, snow cover and last sky',()=>{
  const winter=new Date('2026-12-21T16:30Z'),summer=new Date('2026-07-14T10:00Z')
  assert.equal(menuLight(18.5,'winter','mist',winter).light,'night')
  assert.equal(menuLight(13,'summer','clear',summer).light,'day')
  assert.equal(menuLight(13,'winter','snow',winter).light,'grey')
  for(const weather of ['rain','mist','overcast'] as const)
    assert.equal(menuLight(13,'autumn',weather).light,'grey')
  for(const season of ['summer','winter'] as const)
    for(const [light,[hour,weather]] of Object.entries(menuSkies[season]))
      assert.deepEqual(menuLight(hour,season,weather),{hour,season,weather,light})
})

test('a phone keeps its departure until the new app files reach the server',async t=>{
  let elapsed=0,notices=0,reloads=0
  const requests:number[]=[]
  const server=createServer((_req,res)=>{
    requests.push(elapsed)
    res.writeHead(elapsed<30000?404:200,{'Cache-Control':'no-store','Content-Type':'text/javascript'})
    res.end('export const ready=true')
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const address=server.address()
  assert.ok(address&&typeof address!=='string')
  const {sessionStorage,location}=globalThis,tab=new Map<string,string>()
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,writable:true,value:{
    getItem:(k:string)=>tab.get(k)??null,setItem:(k:string,v:string)=>tab.set(k,v),removeItem:(k:string)=>tab.delete(k)
  }})
  Object.assign(globalThis,{location:{reload(){reloads++}}})
  t.mock.timers.enable({apis:['setTimeout']})
  const choice={pending:'metro',metroDeparture:{mode:'ride',line:'M1',direction:0,index:16,time:43200}}
  try{
    for(const seconds of [3,6,12,24,0]){
      const page=await import('../web/core/part.js?visit='+elapsed) as typeof import('../web/core/part.js')
      const restored=page.recovering(()=>notices++,()=>choice)
      assert.deepEqual(restored,elapsed?choice:undefined)
      const res=await fetch('http://127.0.0.1:'+address.port+'/app-123.js')
      const body=await res.text()
      if(res.ok){
        assert.equal(await page.part(Promise.resolve(body)),'export const ready=true')
        page.started(()=>assert.fail('all parts have arrived'))
        break
      }
      void page.part(Promise.reject(TypeError('Failed to fetch dynamically imported module')))
      await Promise.resolve()
      t.mock.timers.tick(seconds*1000)
      elapsed+=seconds*1000
      assert.equal(reloads,requests.length)
    }
    assert.deepEqual(requests,[0,3000,9000,21000,45000])
    assert.equal(notices,4)
    assert.equal(tab.size,0)
  }finally{
    server.close()
    Object.defineProperty(globalThis,'sessionStorage',{configurable:true,writable:true,value:sessionStorage})
    Object.assign(globalThis,{location})
  }
})
