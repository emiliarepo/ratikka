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
