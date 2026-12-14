import test from 'node:test'
import assert from 'node:assert/strict'
import {MeshBasicMaterial} from 'three'
import {createTrack} from '../web/view/track.js'
import {networkWires} from '../web/contact/index.js'

test('all compiled directions can support a span, including new lines and chained joins',()=>{
  const geometry=[]
  const routes={}
  const shared={}
  for(const [key,y] of [['1T-0',2],['5T-0',3],['7-0',4],['8-0',5]]){
    routes[key]={points:Array(26),length:25,step:1,pose:x=>({x,y,z:0,tx:1,tz:0})}
    shared[key]=[]
  }
  shared['5T-0']=[[5,15,'1T-0',20,10]]
  shared['7-0']=[[5,20,'5T-0',5,20]]
  const material=new MeshBasicMaterial()
  const at=networkWires(routes,{shared},m=>geometry.push(m.geometry),null,material)
  assert.deepEqual(at('7-0',10),at('1T-0',15))
  assert.deepEqual(at('5T-0',7.5),at('1T-0',17.5))
  assert.equal(at('8-0',12)[1],10.5)
  assert.equal(geometry.length,4)
  geometry.forEach(g=>g.dispose())
  material.dispose()
})

test('touch jumps retire and restore wire, mast, lamp and concrete geometry',()=>{
  const key='12-0',points=Array.from({length:41},(_,i)=>[i,0,0,1,0])
  const routes={[key]:{key,points,length:40,step:1,bridgeRanges:[],stops:[{code:'a'}],
    pose:x=>({x,y:0,z:0,tx:1,tz:0,bearing:0})}}
  const bases=[[20,0,4]]
  const paths={contactNetwork:{shared:{[key]:[]},rows:[{contacts:[[key,20]],bases,median:true}]},
    platforms:[{track:key,s:20,start:0,end:40,side:1,width:3,points,code:'a',name:'Test'}]}
  const track=createTrack(routes,paths,{},{mobile:true,streamPlatforms:true})
  const meshes=()=>[...track.wireLayer.children,...track.stops.children]
  const move=z=>track.update({position:{x:20,z}},{night:0})
  assert.deepEqual(track.poleMap,bases)
  assert.equal(meshes().length,0)
  move(400)
  const first=meshes()
  assert.deepEqual(first.map(o=>o.name),['contact wire','traction poles','pole lights','island Test'])
  assert.ok(first.every(o=>o.visible))
  let released=0
  for(const mesh of first)mesh.geometry.addEventListener('dispose',()=>released++)
  move(581)
  assert.deepEqual(first.map(o=>o.visible),[false,true,false,false])
  assert.equal(released,0)
  move(2000)
  assert.equal(released,4)
  assert.equal(meshes().length,0)
  move(400)
  assert.equal(meshes().length,4)
  for(const [i,mesh] of meshes().entries()){
    const old=first[i].geometry
    assert.notEqual(mesh.geometry,old)
    assert.deepEqual(mesh.geometry.index.array,old.index.array)
    for(const k of ['position','normal','color'])assert.deepEqual(mesh.geometry.attributes[k].array,old.attributes[k].array)
  }
})
