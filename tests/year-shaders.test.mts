import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {Display} from '../web/render/gpu/display.js'
import {passPicture,pictureNode} from '../web/render/gpu/passes.js'
import {createExposure} from '../web/render/optics/exposure.js'
import {SIDES} from '../web/town/flora/portrait.js'
import {PortraitMaterial,createAlbum,easel} from '../web/town/flora/far.js'
import {floraUniforms} from '../web/town/flora/shader.js'
import {createIcicles} from '../web/scene/year/icicles.js'

bePage()
async function makeDisplay(){
  const card=createCard()
  card.plug()
  const display=new Display(card.canvas,await (await navigator.gpu.requestAdapter())?.requestDevice())
  await display.init()
  display.adjust(false)
  display.setSize(320,180,false)
  return display
}
test('a long exposure takes the place of the picture and starts anew after a pause',async()=>{
  const display=await makeDisplay(),drawn=passPicture(),image=pictureNode(drawn.texture),exposure=createExposure()
  drawn.setSize(320,180)
  const shown=new Set<T.Texture>()
  for(let i=0;i<4;i++){
    image.value=drawn.texture
    exposure.draw(display,image,{seconds:.7,step:1/30})
    assert.notEqual(image.value,drawn.texture)
    shown.add(image.value)
  }
  assert.equal(shown.size,2,'two pictures take turns')
  exposure.release()
  image.value=drawn.texture
  exposure.draw(display,image,{seconds:.7,step:1/30})
  exposure.dispose()
})
test('far trees with a bare picture and icicles can be drawn',async()=>{
  const display=await makeDisplay(),u=floraUniforms(),album=createAlbum(2),scene=new T.Scene(),camera=new T.PerspectiveCamera(50,16/9,.1,100)
  scene.add(new T.DirectionalLight(),new T.HemisphereLight())
  for(const trades of [false,true]){
    const mesh=new T.InstancedMesh(easel(),new PortraitMaterial(u,album,trades,1),1)
    mesh.setColorAt(0,new T.Color(1,1,1))
    mesh.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,-9))
    mesh.frustumCulled=false
    scene.add(mesh)
  }
  assert.ok(SIDES>1)
  const icicles=createIcicles({origin:{x:0,y:0,z:-4,tx:0,tz:-1},sign:{width:3.6,side:1,code:'H1'}},0)
  icicles.grow(.8)
  assert.ok(icicles.mesh.visible)
  scene.add(icicles.mesh)
  for(const leaves of [1,.4,0]){u.leaves.value=leaves;display.render(scene,camera)}
  icicles.grow(0)
  assert.ok(!icicles.mesh.visible)
  icicles.dispose()
})
