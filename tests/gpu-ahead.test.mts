import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {bePage,createCard} from './fixtures/gpu-card.mjs'

bePage()
const {createDisplay}=await import('../web/render/gpu/display.js')

test('a frame never finds the target of a shader that is being built ahead',async()=>{
  const card=createCard()
  card.plug()
  const display=await createDisplay(card.canvas),scene=new T.Scene(),eye=new T.PerspectiveCamera(60,16/9,.1,900)
  const shapes=[1,2,3].map(shininess=>new T.Mesh(new T.BoxGeometry(),new T.MeshPhongMaterial({shininess,flatShading:shininess===2})))
  scene.add(...shapes)
  const mirror=new T.RenderTarget(544,312,{depthTexture:new T.DepthTexture(544,312)}),{_nodes}=display as unknown as {_nodes:{getForRenderAsync(drawn:object):Promise<unknown>}}
  const build=_nodes.getForRenderAsync,built:(T.RenderTarget|null)[]=[]
  _nodes.getForRenderAsync=drawn=>{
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
