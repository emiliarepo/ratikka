import './fixtures/halves.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {CanvasTexture,DirectionalLight,Mesh,PerspectiveCamera,Raycaster,Scene,Vector3} from 'three'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {Display} from '../web/render/gpu/display.js'
import {createFronts} from '../web/town/buildings/shopfronts/index.js'

bePage()

test('a shop reads its name from its own row of the sheet of the tile',async()=>{
  const card=createCard()
  card.plug()
  const display=new Display(card.canvas,await (await navigator.gpu.requestAdapter())?.requestDevice())
  await display.init()
  display.adjust(false)
  display.setSize(320,180,false)
  const fronts=createFronts({b1:[{wall:[-6,0,6,0],shops:[{id:'n1',x:6,y:0,width:6,kind:'books',name:'Kirjat'}],doors:[],street:null}]})
  const group=fronts.makeTile({key:'0_0',buildings:[{id:'b1'}]} as unknown as Parameters<typeof fronts.makeTile>[0],0)
  assert.ok(group)
  const next=fronts.makeTile({key:'1_0',buildings:[{id:'b1'}]} as unknown as Parameters<typeof fronts.makeTile>[0],0)
  assert.ok(next)
  const ink=(tile:typeof group)=>tile.children.find(o=>o instanceof Mesh&&o.material.outputNode) as Mesh<import('three').BufferGeometry,import('three').Material>
  const first=ink(group),second=ink(next)
  assert.ok(first&&second)
  assert.notEqual(first.material,second.material)
  assert.equal(first.material.customProgramCacheKey(),second.material.customProgramCacheKey())
  next.userData.dispose()
  const scene=new Scene(),eye=new PerspectiveCamera(50,16/9,.5,200)
  scene.add(group,new DirectionalLight())
  eye.position.set(0,2,12)
  const sheets=group.children.flatMap(o=>o instanceof Mesh&&'sheet' in o.material&&o.material.sheet instanceof CanvasTexture?[o.material.sheet]:[])
  // The rows of names are counted from below, so that a sheet can grow. Its repeat makes parts of the height of them.
  const picture=(rows:number)=>{
    for(const sheet of sheets)sheet.repeat.y=1/rows
    display.rebind()
    display.beginFrame()
    display.render(scene,eye)
    return card.take()
  }
  picture(2)
  const two=picture(2)
  assert.ok(two.length>0)
  assert.deepEqual(picture(2),two)
  assert.notDeepEqual(picture(8),two)
})

test('the canopy clears the door and leaves both faces of the projecting sign visible',()=>{
  const fronts=createFronts({b1:[{wall:[0,0,10,0],shops:[{id:'n1',x:4,y:0,width:6,kind:'cafe',name:'Kahvila'}],
    doors:[{x:8.5,y:0,label:'12'}]}]})
  const group=fronts.makeTile({key:'0_0',buildings:[{id:'b1'}]} as unknown as Parameters<typeof fronts.makeTile>[0],0)
  assert.ok(group)
  group.updateMatrixWorld(true)
  const ray=new Raycaster()
  for(const side of [-1,1]){
    ray.set(new Vector3(6.5+side*2,3.03,1),new Vector3(-side,0,0))
    const [sign]=ray.intersectObject(group)
    assert.ok(sign.object instanceof Mesh&&sign.object.material.sheet instanceof CanvasTexture)
  }
  ray.set(new Vector3(4,0,1.1),new Vector3(0,1,0))
  const [canvas]=ray.intersectObject(group)
  assert.ok(canvas.distance>2.2&&canvas.distance<2.8)
  ray.set(new Vector3(8.5,0,1.1),new Vector3(0,1,0))
  assert.equal(ray.intersectObject(group).length,0)
  group.userData.dispose()
  fronts.dispose()
})
