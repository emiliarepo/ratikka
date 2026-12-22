import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readSceneData} from '../web/scene/scene-data.js'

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
  const data=bundle(),scene=readSceneData(...data)
  assert.equal(scene.meta,data[0]);assert.equal(scene.paths,data[1]);assert.equal(scene.horizon,data[2])
  assert.equal(scene.traffic,data[3]);assert.equal(scene.walkers,data[4])
})
test('scene reader rejects malformed render payloads before constructing the stage',()=>{
  const [meta,paths,horizon,roads,people]=bundle()
  assert.throws(()=>readSceneData({...meta,bounds:[0,0,192]},paths,horizon,roads,people),/city.json/)
  assert.throws(()=>readSceneData(meta,{...paths,platforms:[{...paths.platforms[0],s:undefined}]},horizon,roads,people),/paths.rc/)
  assert.throws(()=>readSceneData(meta,{...paths,yard:{pads:[]}},horizon,roads,people),/paths.rc/)
  assert.throws(()=>readSceneData(meta,paths,{...horizon,skyline:{'0_0':[[1,8,'apartment',{}]]}},roads,people),/horizon.rc/)
  assert.throws(()=>readSceneData(meta,paths,horizon,{version:1,modes:{car:[{p:[[0,0]],v:5,w:4,next:[]}]}},people),/traffic.rc/)
  assert.throws(()=>readSceneData(meta,paths,horizon,roads,{...people,loops:[{points:[[1,2,'bad']]}]}),/walkers.rc/)
})
const files=['city.json','paths.rc','horizon.rc','traffic.rc','walkers.rc'].map(name=>new URL('../web/city/'+name,import.meta.url))
function decoded(url:URL):unknown{
  const data=readFileSync(url)
  return JSON.parse((data[0]===31?gunzipSync(data):data).toString('utf8'))
}
test('installed city payload agrees with the renderer input contracts',{skip:!files.every(existsSync)},()=>{
  const scene=readSceneData(decoded(files[0]),decoded(files[1]),decoded(files[2]),decoded(files[3]),decoded(files[4]))
  assert.ok(scene.meta.cells.length)
  assert.ok(scene.paths.platforms.length)
  assert.ok(scene.walkers.loops.length)
})
