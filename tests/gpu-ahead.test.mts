import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {bePage,createCard} from './fixtures/gpu-card.mjs'

bePage()
const {createDisplay}=await import('../web/render/gpu/display.js'),{watchSea}=await import('../web/render/unseen-sea.js')

test('a frame never finds the target of a shader that is being built ahead',async()=>{
  const card=createCard()
  card.plug()
  const display=await createDisplay(card.canvas),scene=new T.Scene(),eye=new T.PerspectiveCamera(60,16/9,.1,900)
  const shapes=[1,2,3].map(shininess=>new T.Mesh(new T.BoxGeometry(),new T.MeshPhongMaterial({shininess,flatShading:shininess===2})))
  scene.add(...shapes)
  const mirror=new T.RenderTarget(544,312,{depthTexture:new T.DepthTexture(544,312)}),{_nodes}=display as unknown as {_nodes:{getForRender(drawn:object):unknown}}
  const build=_nodes.getForRender,built:(T.RenderTarget|null)[]=[]
  _nodes.getForRender=drawn=>{
    built.push(display.getRenderTarget())
    return build.call(_nodes,drawn)
  }
  display.ahead(scene,eye,shapes,mirror)
  // As a journey does that has waited for its station, and draws at any step after that.
  let found=0
  for(let turn=0;turn<20;turn++){
    for(let step=0;step<200;step++){
      await undefined
      if(display.getRenderTarget())found++
    }
    await new Promise(done=>setTimeout(done))
  }
  assert.equal(built[0],mirror,'the shader was built for the mirror')
  assert.equal(found,0)
})

test('a street that is left while its order waits or is under way takes nothing with it',async()=>{
  const card=createCard()
  card.plug()
  const display=await createDisplay(card.canvas),scene=new T.Scene(),eye=new T.PerspectiveCamera(60,16/9,.1,900),paint=new T.MeshPhongMaterial()
  const street=()=>[1,2,3].map(()=>new T.Mesh(new T.BoxGeometry(),paint)),leave=(shapes:T.Mesh[])=>{for(const o of shapes)o.geometry.dispose()}
  const stays=street(),waits=street(),{memory}=display.info
  const first=display.ahead(scene,eye,stays,null),second=display.ahead(scene,eye,waits,null)
  leave(waits)
  await second.ready
  assert.ok(first.done&&second.done)
  assert.equal(memory.geometries,3)
  assert.ok(stays.every(o=>!first.dropped(o))&&waits.every(o=>second.dropped(o)))
  // This time it goes between two steps of the build.
  const goes=street()
  const {_pipelines}=display as unknown as {_pipelines:{getForRender(...args:unknown[]):unknown}}
  const build=_pipelines.getForRender
  let leaving=goes
  _pipelines.getForRender=function(...args){
    const made=build.apply(this,args)
    leave(leaving)
    leaving=[]
    return made
  }
  await display.ahead(scene,eye,goes,null).ready
  assert.equal(memory.geometries,3)
  // The whole picture of the next camera is built in the same way.
  const last=street()
  leaving=last
  scene.add(...last)
  await display.compileAsync(scene,eye)
  assert.equal(memory.geometries,3)
  leave(stays)
  assert.equal(memory.geometries,0)
})

test('a shader of the watched sea can be built before the first picture',async()=>{
  const card=createCard()
  card.plug()
  const display=await createDisplay(card.canvas),scene=new T.Scene(),eye=new T.PerspectiveCamera(60,16/9,.1,900)
  const sea=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial()),faults:unknown[]=[]
  sea.position.z=-5
  scene.add(sea)
  display.setSize(320,180,false)
  display.onError=fault=>{faults.push(fault)}
  watchSea(sea,display,eye)
  await display.ahead(scene,eye,[sea],null).ready
  assert.deepEqual(faults,[])
  display.dispose()
})
