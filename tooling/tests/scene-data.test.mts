import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readWorld,roads as roadNetwork,walkerNetwork} from '../web/view/scene-data.js'

function bundle(){
  const points=[[0,0,0],[50,0,0]]
  const meta={bounds:[0,0,192,192],cells:['0_0'],extras:['signals.rc']}
  const paths={version:1,routes:{'12-0':{first:0,last:50,length:50,points,speed:[12,12],
    stops:[{s:0,side:1},{s:50,side:1}]}},turns:{'12-0':{to:'12-0',reverse:false}},bridges:[],crossings:[],
    platforms:[{track:'12-0',name:'Fixture',code:'H0000',side:1,s:10,width:3,start:0,end:25,
      points:[[0,0,0,1,0],[25,0,0,1,0]]}]}
  const horizon={step:8,h:'',ground:'',skyline:{'0_0':[[1,8,'apartment',[1,1,2,1,2,2],'building']]},crowns:{}}
  const roads={version:1,modes:{car:[{p:points,v:10,w:4,next:[[0,points]]}]}}
  const people={version:1,loops:[{hot:false,points:[[0,0,5],[1,1,7,3,0,false]]}]}
  return [meta,paths,horizon,roads,people] as const
}
test('scene reader preserves original package objects and accepts optional metadata',()=>{
  const [meta,paths,horizon,roads,people]=bundle(),scene=readWorld(meta,paths,horizon)
  assert.equal(scene.meta,meta);assert.equal(scene.paths,paths);assert.equal(scene.horizon,horizon)
  assert.ok(roadNetwork(roads));assert.ok(walkerNetwork(people))
})
test('scene reader rejects malformed render payloads before constructing the stage',()=>{
  const [meta,paths,horizon,,people]=bundle()
  assert.throws(()=>readWorld({...meta,bounds:[0,0,192]},paths,horizon),/city.json/)
  assert.throws(()=>readWorld(meta,{...paths,platforms:[{...paths.platforms[0],s:undefined}]},horizon),/paths.rc/)
  assert.throws(()=>readWorld(meta,{...paths,yard:{pads:[]}},horizon),/paths.rc/)
  assert.throws(()=>readWorld(meta,paths,{...horizon,skyline:{'0_0':[[1,8,'apartment',{}]]}}),/horizon.rc/)
  assert.ok(!roadNetwork({version:1,modes:{car:[{p:[[0,0]],v:5,w:4,next:[]}]}}))
  assert.ok(!walkerNetwork({...people,loops:[{points:[[1,2,'bad']]}]}))
})
const files=['city.json','paths.rc','horizon.rc','traffic.rc','walkers.rc'].map(name=>new URL('../web/city/'+name,import.meta.url))
function decoded(url:URL):unknown{
  const data=readFileSync(url)
  return JSON.parse((data[0]===31?gunzipSync(data):data).toString('utf8'))
}
test('installed city payload agrees with the renderer input contracts',{skip:!files.every(existsSync)},()=>{
  const [scene,roads,walkers]=[readWorld(decoded(files[0]),decoded(files[1]),decoded(files[2])),decoded(files[3]),decoded(files[4])]
  assert.ok(scene.meta.cells.length)
  assert.ok(scene.paths.platforms.length)
  assert.ok(roadNetwork(roads))
  assert.ok(walkerNetwork(walkers)&&walkers.loops.length)
})
