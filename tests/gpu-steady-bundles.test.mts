import test from 'node:test'
import assert from 'node:assert/strict'
import {AmbientLight,BoxGeometry,Mesh,MeshLambertMaterial,PerspectiveCamera,Scene} from 'three'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {Display} from '../web/render/gpu/display.js'
import {createFronts} from '../web/town/buildings/shopfronts/index.js'
import {displays} from '../web/town/buildings/stone/display.js'
import {eveningLight,roomLight} from '../web/stations/rail/hall-light.js'
import {editionOf} from '../web/render/gpu/nodes.js'

bePage()
// Shopfront atlas painting uses radial gradients in 2D canvas.
const makeElement=document.createElement.bind(document)
document.createElement=((tag:string)=>{
  const el=makeElement(tag) as HTMLCanvasElement
  const context=el.getContext?.bind(el)
  if(context)el.getContext=((...args:Parameters<typeof context>)=>{
    const ctx=context(...args)
    return ctx&&new Proxy(ctx,{get:(t,k)=>k==='createRadialGradient'?(()=>({addColorStop(){}})):Reflect.get(t,k)})
  }) as typeof el.getContext
  return el
}) as typeof document.createElement

async function setup(){
  const card=createCard()
  card.plug()
  const display=new Display(card.canvas,false)
  await display.init()
  display.adjust(false)
  display.setSize(320,180,false)
  return {card,display}
}

test('shopfronts and stone displays settle into render bundles and still update when dusk changes',async()=>{
  const {card,display}=await setup()
  const cam=new PerspectiveCamera(50,16/9,.5,200)
  cam.position.set(15,4,35);cam.lookAt(15,2,0)
  const scene=new Scene()
  scene.add(new AmbientLight(0xffffff,1))

  const fronts=createFronts({})
  const tile={
    key:'0_0',x:0,z:0,
    buildings:[{
      id:'b1',seed:1,
      sompa:{
        fronts:[{wall:[0,0,10,0],shops:[{id:'s1',x:5,y:0,width:6,kind:'cafe',name:'Kahvila'}],doors:[]}],
        panels:[]
      }
    }]
  }
  for(let i=0;i<4;i++){
    const group=fronts.makeTile(tile as never,0)
    if(group){group.position.set(i*12+2,0,0);scene.add(group)}
  }
  const cases=displays()
  for(let i=0;i<4;i++){
    const mesh=cases.make([{x:i*12+6,y:1.5,z:1,nx:0,nz:1,w:2,h:2,arch:.2,id:i}])
    if(mesh)scene.add(mesh)
  }

  let meshCount=0
  scene.traverse(o=>{if(o instanceof Mesh)meshCount++})
  assert.equal(meshCount,16)

  for(let f=0;f<20;f++){
    display.beginFrame()
    display.render(scene,cam)
  }
  // All 16 static meshes (4 solid, 8 PrintMaterial, 4 stone displays) should be repeated from bundles.
  assert.equal(display.recorder?.repeated,16)

  const beforeNight=card.take()
  fronts.update({night:1})
  display.beginFrame()
  display.render(scene,cam)
  const afterNight=card.take()
  assert.notDeepEqual(afterNight,beforeNight,'PrintMaterial emissiveIntensity change must still reach the GPU')
})

test('static hall-light materials are steady while dynamic roomLight ceilings stay un-steady',()=>{
  const fixed=roomLight(new MeshLambertMaterial(),12)
  const movable=roomLight(new MeshLambertMaterial(),{value:12})
  const evening=eveningLight(new MeshLambertMaterial())
  assert.notEqual(editionOf(fixed),undefined)
  assert.equal(editionOf(movable),undefined)
  assert.notEqual(editionOf(evening),undefined)
})
