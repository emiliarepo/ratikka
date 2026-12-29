import {StationBatch} from '../web/stations/rail/station-batch.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {AmbientLight,BoxGeometry,DataTexture,DirectionalLight,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,MeshLambertMaterial,PerspectiveCamera,Scene} from 'three'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {Display} from '../web/render/gpu/display.js'
import {createFronts} from '../web/town/buildings/shopfronts/index.js'
import {pane} from '../web/render/rainlight/shaders.js'
import {displays} from '../web/town/buildings/stone/display.js'
import {eveningLight,roomLight} from '../web/render/room-light.js'
import {platformReflections} from '../web/stations/parts/platforms/reflection.js'
import {puistola} from '../web/stations/rail/puistola.js'
import {createSky} from '../web/render/weather.js'
import {Batch} from '../web/render/mesh.js'
import {editionOf,number} from '../web/render/gpu/nodes.js'
import {contactShade,lampHead} from '../web/render/dress.js'
import {headGlare} from '../web/render/gpu/lamplight.js'
import {createResidential} from '../web/town/buildings/residential/index.js'
import {waterline} from '../web/town/ground/bank.js'
import {tapiolaId} from '../web/stations/metro/tapiola/layout.js'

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
  const device=await (await navigator.gpu.requestAdapter())?.requestDevice()
  const display=new Display(card.canvas,device)
  await display.init()
  display.adjust(false)
  display.setSize(320,180,false)
  return {card,display}
}

function settle(display:Display,scene:Scene,cam:PerspectiveCamera,frames=25){
  for(let f=0;f<frames;f++){
    display.beginFrame()
    display.render(scene,cam)
  }
}

test('stone windows can be drawn into the shop reflection without reading it back',async t=>{
  const {display}=await setup()
  const cam=new PerspectiveCamera(50,16/9,.5,200)
  cam.position.set(0,1.5,5)
  const scene=new Scene(),cases=displays()
  scene.add(cases.make([{x:0,y:1.5,z:0,nx:0,nz:1,w:2,h:2,arch:.2,id:2,house:1}])!)
  const sample=t.mock.method(pane.image,'sample')
  settle(display,scene,cam,2)
  assert.ok(display.info.render.drawCalls>0)
  assert.equal(sample.mock.callCount(),0)
  cases.dispose()
})

test('shopfronts and stone displays settle into render bundles and still update when night changes',async()=>{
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
    const mesh=cases.make([{x:i*12+6,y:1.5,z:1,nx:0,nz:1,w:2,h:2,arch:.2,id:i,house:1}])
    if(mesh)scene.add(mesh)
  }

  let meshCount=0
  scene.traverse(o=>{if(o instanceof Mesh)meshCount++})
  assert.equal(meshCount,16)

  settle(display,scene,cam)
  // All 16 static meshes (4 solid, 8 PrintMaterial, 4 stone displays) should be repeated from bundles.
  assert.equal(display.recorder?.repeated,16)

  // 1. Stone displays night uniform (renderGroup) updates without dropping the bundle.
  card.take()
  display.beginFrame();display.render(scene,cam)
  const dayDraw=card.take()
  cases.update({night:1})
  display.beginFrame();display.render(scene,cam)
  const displayNightDraw=card.take()
  assert.notDeepEqual(displayNightDraw,dayDraw,'stone display night uniform must reach the GPU while bundled')
  assert.equal(display.recorder?.repeated,16)

  // 2. PrintMaterial emissiveIntensity change also reaches the GPU.
  fronts.update({night:1})
  display.beginFrame();display.render(scene,cam)
  const frontsNightDraw=card.take()
  assert.notDeepEqual(frontsNightDraw,displayNightDraw,'PrintMaterial emissiveIntensity change must reach the GPU')
})

test('platformReflections updates clip, gloss, and resized reflection texture after bundles settle',async()=>{
  const {card,display}=await setup()
  const cam=new PerspectiveCamera(50,16/9,.5,200)
  cam.position.set(20,1.7,30);cam.lookAt(20,1,0)
  const scene=new Scene()
  const room=new Group()
  const floorTex=new DataTexture(new Uint8Array(16).fill(200),2,2)
  floorTex.needsUpdate=true
  for(let i=0;i<4;i++){
    const mat=new MeshBasicMaterial({map:floorTex})
    mat.userData.platformFloor=true
    const g=new BoxGeometry(4,.2,4)
    g.setAttribute('color',new Float32BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1),3))
    const mesh=new Mesh(g,mat)
    mesh.position.set(12+i*5,0,0)
    room.add(mesh)
  }
  const actor=new Mesh(new BoxGeometry(2,2,2),new MeshBasicMaterial({color:0xff6600}))
  actor.position.set(20,2,0)
  scene.add(room)

  const station={id:tapiolaId,fi:'Tapiola',sv:'Hagalund',platform:[[0,0,-5],[80,0,-5],[80,0,5],[0,0,5]],entrances:[]} as never
  const refl=platformReflections(cam,[station],{tapiola:{group:room},deferred:new Map()} as never)

  // Settle all 4 floor slabs into a bundle while target is still 1x1 (gloss=0).
  settle(display,scene,cam)
  assert.equal(display.recorder?.repeated,4)
  card.take()
  display.beginFrame();display.render(scene,cam)
  const beforeEnter=card.take().join('\n')
  assert.ok(beforeEnter.includes('/1/1/1/rgba8unorm')||beforeEnter.includes('/1/1/1/rgba16float'))

  // Enter platform at quality=2: target resizes to 640x360 and display.rebind() runs.
  refl.update(display,2,()=>[actor],true)
  card.take()
  display.beginFrame();display.render(scene,cam)
  const atHigh=card.take().join('\n')
  assert.ok(atHigh.includes('/640/360/'),'resized 640x360 reflection target must rebind onto steady floor')
  assert.notEqual(atHigh,beforeEnter)

  // Settle bundles again at 640x360 (backoff doubled wait to 32 after rebind).
  settle(display,scene,cam,40)
  assert.equal(display.recorder?.repeated,4)
  card.take()
  display.beginFrame();display.render(scene,cam)
  const settledHigh=card.take()

  // Move camera on platform (clip + gloss uniforms change without resizing).
  cam.position.set(23,3.5,28);cam.lookAt(20,1,0);cam.updateMatrixWorld()
  refl.update(display,2,()=>[actor],true)
  card.take()
  display.beginFrame();display.render(scene,cam)
  const movedHigh=card.take()
  assert.equal(display.recorder?.repeated,4,'camera move on platform stays bundled')
  assert.notDeepEqual(movedHigh,settledHigh,'clip and gloss renderGroup uniforms must update while bundled')

  // Quality drop resizes target to 256x144 and rebinds.
  cam.position.set(26,1.7,28);cam.lookAt(20,1,0);cam.updateMatrixWorld()
  refl.update(display,1,()=>[actor],true)
  card.take()
  display.beginFrame();display.render(scene,cam)
  const atMedium=card.take().join('\n')
  assert.ok(atMedium.includes('/256/144/'),'resized 256x144 reflection target must rebind onto steady floor')
  refl.dispose()
})

test('puistola paving and eveningLight update sun direction and night after bundles settle',async()=>{
  const {card,display}=await setup()
  const cam=new PerspectiveCamera(50,16/9,.5,200)
  cam.position.set(16,15,40);cam.lookAt(16,1,0)
  const scene=new Scene()
  const sky=createSky(scene,display)
  sky.u.sunDir.value.set(0.3,0.8,0.5).normalize()
  sky.u.sunBright.value=1

  const root=new Group(),m=new StationBatch(),floor=new Batch()
  floor.quad([-2,0,-2],[2,0,-2],[2,0,2],[-2,0,2],0xffffff)
  puistola({name:'Puistola',id:'p',width:12,axis:[[0,0,-20],[0,0,20]]},root,m,floor,()=>0,sky)
  const paving=root.getObjectByName('Laiturikiveys') as Mesh
  assert.ok(paving,'expected Puistola paving mesh')
  assert.notEqual(editionOf(paving.material as MeshLambertMaterial),undefined)

  const night=number(0)
  const hallMat=eveningLight(new MeshLambertMaterial({color:0xffffff}),night)
  const bundleScene=new Scene()
  const sun=new DirectionalLight(0xffffff,1)
  sun.position.set(10,20,10)
  bundleScene.add(sun,new AmbientLight(0xffffff,.5))
  for(let i=0;i<4;i++){
    const p=new Mesh(paving.geometry,paving.material)
    p.position.set(10+i*4,0,0)
    const h=new Mesh(new BoxGeometry(2,1,2),hallMat)
    h.position.set(10+i*4,3,0)
    bundleScene.add(p,h)
  }

  settle(display,bundleScene,cam)
  assert.equal(display.recorder?.repeated,8)
  card.take()
  display.beginFrame();display.render(bundleScene,cam)
  const before=card.take()

  // Change sun direction & brightness (puistola) and night (eveningLight) while bundled.
  sky.u.sunDir.value.set(-0.7,0.4,-0.5).normalize()
  sky.u.sunBright.value=0.35
  night.value=0.9
  display.beginFrame();display.render(bundleScene,cam)
  const after=card.take()
  assert.equal(display.recorder?.repeated,8,'puistola and eveningLight stay in bundles')
  assert.notDeepEqual(after,before,'sunDir/sunBright and night renderGroup uniforms must update while bundled')
})

test('static hall-light materials are steady while dynamic roomLight ceilings stay un-steady',()=>{
  const fixed=roomLight(new MeshLambertMaterial(),12)
  const movable=roomLight(new MeshLambertMaterial(),{value:12})
  const evening=eveningLight(new MeshLambertMaterial())
  assert.notEqual(editionOf(fixed),undefined)
  assert.equal(editionOf(movable),undefined)
  assert.notEqual(editionOf(evening),undefined)
})

test('the sky reaches WebGPU finishes even without the street lamp grid',async()=>{
  const {display}=await setup()
  const scene=new Scene()
  assert.ok(!display.lamps)
  const sky=createSky(scene,display)
  assert.ok(scene.environmentNode)
  sky.sky.material.dispose()
  display.dispose()
})

test('lampHead, contactShade, residential trim and reeds are steady and still update for lamps, seasons and snow',async()=>{
  const {card,display}=await setup()
  const cam=new PerspectiveCamera(50,16/9,.5,200)
  cam.position.set(12,6,35);cam.lookAt(12,3,0)
  const scene=new Scene()
  scene.add(new AmbientLight(0xffffff,1))

  // 1. lampHead: settles into bundles, updates on emissiveIntensity and headGlare.
  const head=lampHead(0xffdd9d)
  assert.notEqual(editionOf(head),undefined)
  for(let i=0;i<4;i++){
    const g=new BoxGeometry(1,1,1)
    g.setAttribute('color',new Float32BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1),3))
    const m=new Mesh(g,head)
    m.position.set(10+i*4,4,10)
    m.frustumCulled=false
    scene.add(m)
  }

  // 2. contactShade: transparent (unbundled) but steady, so static patches do not force FULL refreshes.
  const shadeMat=contactShade()
  assert.notEqual(editionOf(shadeMat),undefined)
  const shadeGeo=new BoxGeometry(2,.05,2)
  shadeGeo.setAttribute('color',new Float32BufferAttribute(new Float32Array(shadeGeo.attributes.position.count*3).fill(.5),3))
  const shade=new Mesh(shadeGeo,shadeMat)
  shade.position.set(12,0,10)
  shade.frustumCulled=false
  scene.add(shade)

  // 3. Reeds from waterline(): settle into bundles and update for snow and autumn uniforms.
  const snow=number(0),autumn=number(0)
  const stride=193,dim=194,h=new Int16Array(stride*stride),ground=new Uint8Array(dim*dim)
  for(let z=0;z<stride;z++)for(let x=0;x<stride;x++)h[z*stride+x]=z>96?-20:40
  for(let z=0;z<dim;z++)for(let x=0;x<dim;x++)ground[z*dim+x]=z>97?0:2
  const bank=waterline({x:0,z:0,dim,factor:1,h,ground},snow,autumn)
  assert.ok(bank?.reeds,'expected reeds mesh from waterline()')
  assert.notEqual(editionOf(bank.reeds.material),undefined)
  for(let i=0;i<4;i++){
    const m=new Mesh(bank.reeds.geometry,bank.reeds.material)
    m.position.set(i*2,0,0)
    m.frustumCulled=false
    scene.add(m)
  }

  // 4. Residential balconies (finish) and window sills (sillMaterial): steady, update on night and season.
  const res=createResidential(undefined,{level:{passes:2}})
  const quad=(a:number[],b:number[],c:number[],e:number[])=>[...a,...b,...c,...a,...c,...e]
  const hw=1200,hd=600,hh=1800
  const tri=new Int16Array([
    ...quad([-hw,0,hd],[hw,0,hd],[hw,hh,hd],[-hw,hh,hd]),
    ...quad([hw,0,-hd],[-hw,0,-hd],[-hw,hh,-hd],[hw,hh,-hd]),
    ...quad([hw,0,hd],[hw,0,-hd],[hw,hh,-hd],[hw,hh,hd]),
    ...quad([-hw,0,-hd],[-hw,0,hd],[-hw,hh,hd],[-hw,hh,-hd]),
    ...quad([-hw,hh,hd],[hw,hh,hd],[hw,hh,-hd],[-hw,hh,-hd]),
  ])
  const tile={
    key:'0_0',x:0,z:0,i:0,k:0,factor:1,dim,version:1,h:new Int16Array(stride*stride),ground:new Uint8Array(dim*dim),
    blocked:new Uint8Array(Math.ceil(stride*stride/8)),edgePixels:{},props:[],plants:[],
    buildings:[
      {id:'h1',kind:'apartment',seed:7,base:0,top:18,floors:5,year:1975,tri,rings:[[[[84,90],[108,90],[108,102],[84,102]]]]},
      {id:'h2',kind:'classic',seed:11,base:0,top:18,floors:5,year:1925,tri,rings:[[[[84,90],[108,90],[108,102],[84,102]]]]},
    ]
  }
  let resOpaque=0
  for(let i=0;i<4;i++){
    const g=res.makeTile(tile as never,0)
    assert.ok(g,'expected residential tile group')
    g.position.set(i*5,0,0)
    g.traverse(o=>{
      if(o instanceof Mesh){
        o.frustumCulled=false
        if(!Array.isArray(o.material)&&!o.material.transparent)resOpaque++
      }
    })
    scene.add(g)
  }
  assert.ok(resOpaque>=8,'expected both finish and sillMaterial opaque meshes across 4 tiles, got '+resOpaque)
  const steadyOpaque:Mesh[]=[]
  scene.traverse(o=>{
    if(o instanceof Mesh&&!Array.isArray(o.material)&&!o.material.transparent){
      assert.notEqual(editionOf(o.material),undefined,'expected steady opaque material on '+o.name)
      steadyOpaque.push(o)
    }
  })

  settle(display,scene,cam,30)
  assert.equal(display.recorder?.repeated,steadyOpaque.length,'all opaque lamp, reed and residential meshes settle into bundles')

  // Verify static contactShade no longer returns FULL (2) on steady frames.
  const {_nodes}=display as unknown as {_nodes:{needsRefresh(d:unknown):number}},{needsRefresh}=_nodes
  let shadeRefresh=-1
  _nodes.needsRefresh=d=>{
    const need=needsRefresh.call(_nodes,d)
    if((d as {object?:unknown}).object===shade)shadeRefresh=need
    return need
  }
  card.take()
  display.beginFrame();display.render(scene,cam)
  const dayDraw=card.take()
  _nodes.needsRefresh=needsRefresh
  assert.ok(shadeRefresh===0||shadeRefresh===1,'steady contactShade should not force FULL refresh, got '+shadeRefresh)

  // Lamps on via emissiveIntensity reaches the GPU.
  head.emissiveIntensity=2.7
  display.beginFrame();display.render(scene,cam)
  const lampsOn=card.take()
  assert.notDeepEqual(lampsOn,dayDraw,'lampHead emissiveIntensity change must reach GPU')

  // Settle again, then headGlare (renderGroup) updates without leaving bundles.
  settle(display,scene,cam,40)
  assert.equal(display.recorder?.repeated,steadyOpaque.length)
  card.take()
  display.beginFrame();display.render(scene,cam)
  const glareBefore=card.take()
  const prevGlare=headGlare.value
  headGlare.value=2.5
  display.beginFrame();display.render(scene,cam)
  const glareAfter=card.take()
  headGlare.value=prevGlare
  assert.equal(display.recorder?.repeated,steadyOpaque.length)
  assert.notDeepEqual(glareAfter,glareBefore,'headGlare renderGroup uniform must reach GPU while bundled')

  // Reeds autumn + snow (renderGroup) update while staying bundled.
  autumn.value=1
  snow.value=.8
  display.beginFrame();display.render(scene,cam)
  const winterReeds=card.take()
  assert.equal(display.recorder?.repeated,steadyOpaque.length)
  assert.notDeepEqual(winterReeds,glareAfter,'reeds snow/autumn renderGroup uniforms must reach GPU while bundled')

  // Residential night (renderGroup) updates while staying bundled.
  res.update({night:1,season:'summer'})
  display.beginFrame();display.render(scene,cam)
  const nightBalconies=card.take()
  assert.equal(display.recorder?.repeated,steadyOpaque.length)
  assert.notDeepEqual(nightBalconies,winterReeds,'residential night uniform must reach GPU while bundled')

  // Residential season toggle rewrites seasonal furnishings (instanceMatrix/instanceColor/count) and reaches GPU.
  res.update({night:1,season:'winter'})
  display.beginFrame();display.render(scene,cam)
  const winterBalconies=card.take()
  assert.notDeepEqual(winterBalconies,nightBalconies,'residential winter furnishings must reach GPU')

  res.dispose()
  display.dispose()
})
