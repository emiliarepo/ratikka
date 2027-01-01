import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,DataTexture,DepthTexture,DirectionalLight,DoubleSide,FloatType,FrontSide,Group,Mesh,MeshBasicMaterial,MeshLambertMaterial,OrthographicCamera,PerspectiveCamera,RedFormat,Scene,VSMShadowMap,type Material,type Object3D,type Side} from 'three'
import {MeshLambertNodeMaterial,type Node} from 'three/webgpu'
import {positionLocal,positionWorld,texture,uv,vec3,vec4} from 'three/tsl'
import {bePage,createCard,GONE} from './fixtures/gpu-card.mjs'
import {Display} from '../web/render/gpu/display.js'
import {lightMap,scenePicture} from '../web/render/gpu/passes.js'
import {createCasters} from '../web/render/optics/distance.js'
import {createCover} from '../web/render/optics/cover.js'
import {lightPlatforms,platformPaint} from '../web/render/platform-light.js'
import {number} from '../web/render/gpu/nodes.js'
import {WireRibbons} from '../web/town/track/wires/index.js'
import {createShadows} from '../web/render/shadows.js'
import {displays} from '../web/town/buildings/stone/display.js'

bePage()

interface RecordedPipeline {targets:(string|undefined)[]|undefined;depth:string|undefined;compare:string|undefined;writes:boolean|undefined;vCode:string;fCode:string}
interface RecordedPass {depthStore:string|null;depthLoad:string|null}

async function setup(){
  const card=createCard()
  card.plug()
  const pipelines:RecordedPipeline[]=[],passes:RecordedPass[]=[]
  let submits=0,copies=0
  const ask=navigator.gpu.requestAdapter
  navigator.gpu.requestAdapter=async()=>{
    const adapter=await ask.call(navigator.gpu)
    if(!adapter)return null
    const make=adapter.requestDevice.bind(adapter)
    adapter.requestDevice=async()=>{
      const dev=await make()
      const pipe=dev.createRenderPipeline.bind(dev)
      dev.createRenderPipeline=((desc:GPURenderPipelineDescriptor)=>{
        const fragment=desc.fragment as ({module?:{code?:string};targets?:({format?:string}|null)[]})|undefined
        const vertex=desc.vertex as ({module?:{code?:string}})|undefined
        pipelines.push({
          targets:fragment?.targets?.map(t=>t?.format),
          depth:desc.depthStencil?.format,
          compare:desc.depthStencil?.depthCompare,
          writes:desc.depthStencil?.depthWriteEnabled,
          vCode:vertex?.module?.code??'',
          fCode:fragment?.module?.code??'',
        })
        return pipe(desc)
      }) as typeof dev.createRenderPipeline
      const enc=dev.createCommandEncoder.bind(dev)
      dev.createCommandEncoder=((desc?:GPUCommandEncoderDescriptor)=>{
        const cmd=enc(desc),begin=cmd.beginRenderPass.bind(cmd),copy=cmd.copyTextureToTexture.bind(cmd)
        cmd.copyTextureToTexture=((from:GPUTexelCopyTextureInfo,to:GPUTexelCopyTextureInfo,size:GPUExtent3D)=>{copies++;copy(from,to,size)}) as typeof cmd.copyTextureToTexture
        cmd.beginRenderPass=((d:GPURenderPassDescriptor)=>{
          passes.push({depthStore:d.depthStencilAttachment?.depthStoreOp??null,depthLoad:d.depthStencilAttachment?.depthLoadOp??null})
          return begin(d)
        }) as typeof cmd.beginRenderPass
        return cmd
      }) as typeof dev.createCommandEncoder
      const sub=dev.queue.submit.bind(dev.queue)
      dev.queue.submit=(list)=>{submits++;return sub(list)}
      return dev
    }
    return adapter
  }
  const device=await (await navigator.gpu.requestAdapter())?.requestDevice()
  const display=new Display(card.canvas,device)
  await display.init()
  display.adjust(false)
  display.setSize(320,180,false)
  display.shadowMap.enabled=true
  return {display,pipelines,passes,take:card.take,submits:()=>submits,copies:()=>copies,reset(){pipelines.length=0;passes.length=0;submits=copies=0}}
}

test('a masked opaque material drops its colour graph in the shadow pass, while alphaTest keeps it',async()=>{
  const {display,pipelines,reset}=await setup()
  const cam=new PerspectiveCamera(50,16/9,.5,200)
  cam.position.set(0,5,15);cam.lookAt(0,0,0)
  const sun=new DirectionalLight(0xffffff,2)
  sun.position.set(5,10,5);sun.castShadow=true;sun.shadow.mapSize.set(256,256)
  const map=new DataTexture(new Uint8Array(16),2,2,RedFormat)
  map.needsUpdate=true
  const paint=vec4(texture(map,uv()).rgb,texture(map,uv()).r)
  const mask=positionWorld.x.greaterThan(0) as unknown as Node<'bool'>

  const masked=Object.assign(new MeshLambertMaterial(),{colorNode:paint,maskNode:mask})
  const maskedOther=Object.assign(new MeshLambertMaterial(),{colorNode:vec4(1,0,0,1),maskNode:mask})
  const tested=Object.assign(new MeshLambertMaterial({alphaTest:.4}),{colorNode:paint,maskNode:mask})
  const scene=new Scene()
  const a=new Mesh(new BoxGeometry(),masked),b=new Mesh(new BoxGeometry(),tested),c=new Mesh(new BoxGeometry(),maskedOther)
  a.castShadow=b.castShadow=c.castShadow=true
  a.receiveShadow=b.receiveShadow=c.receiveShadow=true
  b.position.x=3;c.position.x=-3
  scene.add(sun,a,b,c)

  reset()
  display.beginFrame()
  display.render(scene,cam)

  const shadowPipes=pipelines.filter(p=>p.depth==='depth24plus')
  const readsTex=(code:string)=>/textureSample|textureLoad/.test(code)
  const maskedShadows=shadowPipes.filter(p=>p.fCode.includes('discard')&&!readsTex(p.fCode))
  const testedShadows=shadowPipes.filter(p=>p.fCode.includes('discard')&&readsTex(p.fCode))
  assert.equal(maskedShadows.length,1,'materials sharing a maskNode without alphaTest should share one shadow pipeline without colorNode textures')
  assert.equal(testedShadows.length,1,'alphaTest shadow shader should keep sampling colorNode alpha')
})

test('masked shadow passes preserve vertex displacement, transparent flag, and uv/instance masks',async()=>{
  const {display,pipelines,reset}=await setup()
  const cam=new PerspectiveCamera(50,16/9,.5,200)
  cam.position.set(0,5,15);cam.lookAt(0,0,0)
  const sun=new DirectionalLight(0xffffff,2)
  sun.position.set(5,10,5);sun.castShadow=true;sun.shadow.mapSize.set(256,256)
  const map=new DataTexture(new Uint8Array(16),2,2,RedFormat)
  map.needsUpdate=true
  const paint=vec4(texture(map,uv()).rgb,texture(map,uv()).r)
  const mask=uv().x.greaterThan(.25) as unknown as Node<'bool'>

  const displaced=Object.assign(new MeshLambertMaterial({transparent:true}),{
    colorNode:paint,
    maskNode:mask,
    positionNode:positionLocal.add(vec3(0,1.2345,0)),
  })
  const cases=displays()
  const instanced=cases.make([{x:4,y:1,z:0,nx:0,nz:1,w:2,h:2,arch:.3,id:1,house:1}])!
  instanced.castShadow=instanced.receiveShadow=true

  const scene=new Scene()
  const mesh=new Mesh(new BoxGeometry(),displaced)
  mesh.castShadow=mesh.receiveShadow=true
  scene.add(sun,mesh,instanced)

  reset()
  display.beginFrame()
  display.render(scene,cam)

  const shadowPipes=pipelines.filter(p=>p.depth==='depth24plus')
  const displacedShadow=shadowPipes.find(p=>p.vCode.includes('1.2345')&&p.fCode.includes('discard'))
  const instancedShadow=shadowPipes.find(p=>p.vCode.includes('displayCode')&&p.fCode.includes('discard'))
  assert.ok(displacedShadow,'masked transparent displaced material should keep positionNode and mask discard without colorNode')
  assert.ok(!/textureSample|textureLoad/.test(displacedShadow.fCode),'masked transparent material without alphaTest should drop colorNode textures')
  assert.ok(instancedShadow,'maskNode reading uv and instanceColor varying from positionNode should still work in the shadow pass')
})

test('what the sun lights asks its map from either side of a sheet, also when its shape is wound inwards',async()=>{
  const {display,pipelines,reset}=await setup()
  const cam=new PerspectiveCamera(50,16/9,.5,200)
  cam.position.set(0,5,15);cam.lookAt(0,0,0)
  const sun=new DirectionalLight(0xffffff,2)
  sun.position.set(5,10,5);sun.castShadow=true;sun.shadow.mapSize.set(256,256)
  createShadows(display,sun)
  /** Whether a pixel asks when its shape looks towards the sun, 1, or away from it, -1. */
  const asks=(material:Material)=>{
    const scene=new Scene(),mesh=new Mesh(new BoxGeometry(),material)
    mesh.receiveShadow=true
    scene.add(sun,mesh)
    reset()
    display.beginFrame()
    display.render(scene,cam)
    const code=pipelines.find(p=>p.fCode.includes('textureSampleCompare'))!.fCode,way=/NORMAL_normalView = (.+);/.exec(code)![1]
    const facing=/(\w+) = dot\( normalView, normalize\(/.exec(code)?.[1],before=code.slice(0,code.indexOf('textureSampleCompare(',code.indexOf('fn main')))
    assert.ok(before.includes(`( ${facing} > 0.0 )`),'the normal that takes the light decides')
    const seen=new Function('normalViewGeometry','isFront','return '+way.replace(/vec3<f32>|f32/g,'Number')) as (shape:number,front:boolean)=>number
    return (shape:number,front:boolean)=>seen(shape,front)>0
  }
  const wall=asks(new MeshLambertMaterial()),sheet=asks(new MeshLambertMaterial({side:DoubleSide}))
  assert.deepEqual([wall(1,true),wall(-1,true)],[true,false])
  assert.deepEqual([sheet(1,true),sheet(-1,true)],[true,false])
  assert.deepEqual([sheet(-1,false),sheet(1,false)],[true,false],'seen from behind')
})

test('the shadows of what moves are drawn over a copy of those that stand still',async()=>{
  const {display,passes,pipelines,submits,copies,reset}=await setup()
  const cam=new PerspectiveCamera(50,16/9,.5,200)
  cam.position.set(0,5,15);cam.lookAt(0,0,0)
  const sun=new DirectionalLight(0xffffff,2)
  sun.position.set(5,10,5);sun.castShadow=true;sun.shadow.mapSize.set(256,256)
  const cast=()=>{
    const box=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
    box.castShadow=box.receiveShadow=true
    return box
  }
  const scene=new Scene(),tram=cast()
  tram.position.x=2
  scene.add(sun,cast(),tram)
  const shadows=createShadows(display,sun)
  shadows.moving.add(tram)
  const usual=()=>{
    reset()
    display.beginFrame()
    display.render(scene,cam)
    return [copies(),submits()-passes.length]
  }
  usual()
  const drawn=()=>{const [copied]=usual();return [copied,passes.length]}
  const [copied,rest]=drawn()
  assert.equal(copied,1)
  shadows.refresh()
  assert.deepEqual(drawn(),[1,rest+1],'what stands still is drawn only when asked')
  assert.deepEqual(drawn(),[1,rest])
})

test('scenePicture discards MSAA depth unless a depthTexture is requested',async()=>{
  const {display,passes,reset}=await setup()
  const cam=new PerspectiveCamera(50,16/9,.5,200)
  cam.position.set(0,0,5);cam.lookAt(0,0,0)
  const scene=new Scene()
  scene.add(new Mesh(new BoxGeometry(),new MeshBasicMaterial()))

  const noDepth=scenePicture(64,64)
  reset()
  display.setRenderTarget(noDepth)
  display.beginFrame()
  display.render(scene,cam)
  assert.equal(passes.at(-1)?.depthStore,'discard')

  const withDepth=scenePicture(64,64,{depthTexture:new DepthTexture(64,64,FloatType)})
  reset()
  display.setRenderTarget(withDepth)
  display.beginFrame()
  display.render(scene,cam)
  display.setRenderTarget(null)
  assert.equal(passes.at(-1)?.depthStore,'store')
})

test('the sun map comes back in the first frame after its memory was given up, and nothing reads the old one',async()=>{
  const card=createCard()
  card.plug()
  const display=new Display(card.canvas,await (await navigator.gpu.requestAdapter())?.requestDevice())
  await display.init()
  display.adjust(true)
  display.setSize(320,180,false)
  const eye=new PerspectiveCamera(50,16/9,.5,200),scene=new Scene(),sun=new DirectionalLight(0xffffff,2)
  eye.position.set(0,5,15);eye.lookAt(0,0,0)
  sun.position.set(5,10,5);sun.castShadow=true;sun.shadow.mapSize.set(256,256)
  const shadows=createShadows(display,sun),house=new Mesh(new BoxGeometry(),new MeshLambertMaterial()),tram=house.clone()
  for(const o of [house,tram])o.castShadow=o.receiveShadow=true
  tram.position.x=2
  shadows.moving.add(tram)
  scene.add(sun,house,tram)
  const frame=()=>{
    display.beginFrame()
    display.render(scene,eye)
    return card.take()
  }
  for(let i=0;i<5;i++)frame()
  const before=frame().length
  display.idle!.rest()
  shadows.release()
  display.letGo()
  const back=frame()
  assert.ok(back.length>=before,'the ground and both casters are drawn again')
  for(const notes of [back,frame(),frame()])assert.deepEqual(notes.filter(note=>note.includes(GONE)),[])
})

function watchDraws(display:Display){
  const seen={shadow:new Set<Object3D>(),main:new Set<Object3D>()}
  const orig=display.renderObject.bind(display)
  display.renderObject=((object:Object3D,scene:Scene,...rest:unknown[])=>{
    ;(scene.overrideMaterial?seen.shadow:seen.main).add(object)
    return (orig as (...args:unknown[])=>unknown)(object,scene,...rest)
  }) as typeof display.renderObject
  return {
    seen,
    clear(){seen.shadow.clear();seen.main.clear()},
    restore(){display.renderObject=orig},
  }
}

test('shadow pass draws a casting child under a non-casting parent and leaves main pass intact',async()=>{
  const {display}=await setup()
  const cam=new PerspectiveCamera(50,16/9,.5,200)
  cam.position.set(0,5,15);cam.lookAt(0,0,0)
  const sun=new DirectionalLight(0xffffff,2)
  sun.position.set(5,10,5);sun.castShadow=true;sun.shadow.mapSize.set(256,256)
  const scene=new Scene()
  const floor=new Mesh(new BoxGeometry(10,1,10),new MeshLambertMaterial())
  floor.receiveShadow=true
  const stillCaster=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
  stillCaster.castShadow=stillCaster.receiveShadow=true
  stillCaster.position.x=-2
  const stillPlain=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
  stillPlain.position.x=-4
  const parent=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
  parent.castShadow=false
  parent.position.x=2
  const child=new Mesh(new BoxGeometry(.5,.5,.5),new MeshLambertMaterial())
  child.castShadow=child.receiveShadow=true
  child.position.y=1
  parent.add(child)
  scene.add(sun,floor,stillCaster,stillPlain,parent)
  const shadows=createShadows(display,sun)
  shadows.moving.add(parent)

  const draws=watchDraws(display)
  const tested=new Map<Object3D,number>()
  for(const mesh of [floor,stillCaster,stillPlain,parent,child]){
    const check=mesh.intersectsFrustum.bind(mesh)
    mesh.intersectsFrustum=frustum=>{
      tested.set(mesh,(tested.get(mesh)??0)+1)
      return check(frustum)
    }
  }
  try{
    display.beginFrame()
    display.render(scene,cam)
  }finally{draws.restore()}

  assert.equal(draws.seen.shadow.has(stillCaster),true,'static caster draws in shadow pass')
  assert.equal(draws.seen.shadow.has(child),true,'casting child under non-casting parent draws in shadow pass')
  assert.equal(draws.seen.shadow.has(parent),false,'non-casting parent is excluded from shadow pass')
  assert.equal(draws.seen.shadow.has(floor),false,'non-casting floor is excluded from shadow pass')
  assert.equal(draws.seen.shadow.has(stillPlain),false,'non-casting static mesh is excluded from shadow pass')
  for(const mesh of [floor,stillCaster,stillPlain,parent,child]){
    assert.equal(draws.seen.main.has(mesh),true,'every visible mesh still draws in main pass')
  }
  // Each mesh is frustum-tested once for the main pass; only casters are tested in the shadow pass.
  assert.equal(tested.get(floor),1,'non-casting floor skips frustum test in shadow pass')
  assert.equal(tested.get(stillPlain),1,'non-casting static mesh skips frustum test in shadow pass')
  assert.equal(tested.get(parent),1,'non-casting parent skips frustum test in shadow pass')
  assert.equal(tested.get(stillCaster),2,'static caster is frustum-tested in both passes')
  assert.equal(tested.get(child),2,'casting child under non-casting parent is frustum-tested in both passes')
  assert.throws(()=>display.withKeep(()=>false,()=>{throw Error('shadow')}),/shadow/)
  const after=watchDraws(display)
  try{
    display.beginFrame()
    display.render(scene,cam)
  }finally{after.restore()}
  assert.equal(after.seen.main.has(stillPlain),true,'withKeep restores filter on error')
})

test('VSM shadow pass keeps non-casting shadow receivers',async()=>{
  const {display}=await setup()
  display.shadowMap.type=VSMShadowMap
  const cam=new PerspectiveCamera(50,16/9,.5,200)
  cam.position.set(0,5,15);cam.lookAt(0,0,0)
  const sun=new DirectionalLight(0xffffff,2)
  sun.position.set(5,10,5);sun.castShadow=true;sun.shadow.mapSize.set(256,256)
  const scene=new Scene()
  const caster=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
  caster.castShadow=caster.receiveShadow=true
  const receiverOnly=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
  receiverOnly.castShadow=false;receiverOnly.receiveShadow=true;receiverOnly.position.x=2
  const neither=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
  neither.castShadow=false;neither.receiveShadow=false;neither.position.x=-2
  scene.add(sun,caster,receiverOnly,neither)
  createShadows(display,sun)

  const draws=watchDraws(display)
  try{
    display.beginFrame()
    display.render(scene,cam)
  }finally{draws.restore()}

  assert.equal(draws.seen.shadow.has(caster),true,'caster draws in VSM shadow pass')
  assert.equal(draws.seen.shadow.has(receiverOnly),true,'receiveShadow mesh stays in VSM shadow pass')
  assert.equal(draws.seen.shadow.has(neither),false,'mesh that neither casts nor receives is excluded')
})

test('the Pasila bicycle markings keep their cutouts without reading the roof map being drawn',async()=>{
  const {initialLevel,levels,startGraphics}=await import('../web/render/levels.js')
  const before=levels.indexOf(initialLevel),{display,take}=await setup()
  startGraphics(5)
  const room=new Group(),map=new DataTexture(new Uint8Array(4*6*4),4,6)
  map.needsUpdate=true
  const ink=platformPaint({map,alphaTest:.5,vertexColors:false})
  const print=new Mesh(new BoxGeometry(),ink)
  room.add(print)
  const casters=createCasters(display,{layers:{landmarks:room},active:new Map(),palette:[]})
  const cover=createCover(display,casters,new Group(),()=>[room]),eye=new PerspectiveCamera()
  const unlight=lightPlatforms(room,[[1,4,0,9,38,1,1,1]],0,number())
  assert.ok(unlight)
  try{
    cover.update(eye,true,false)
    await new Promise<void>(done=>setImmediate(done))
    cover.again()
    cover.update(eye,true,false)
    const reads=take().join('\n')
    assert.match(reads,/\/4\/6\/1\/rgba8unorm/,'the pass needs the print mask')
    assert.doesNotMatch(reads,/\/depth/,'a depth attachment cannot also be a texture binding')
  }finally{
    startGraphics(before)
    unlight();cover.dispose();casters.dispose();print.geometry.dispose();ink.dispose();map.dispose();display.dispose()
  }
})

test('createCasters keeps non-casting tile houses and roofs for distant sun and rain cover',async()=>{
  const {display}=await setup()
  const eye=new OrthographicCamera(-20,20,20,-20,1,100)
  eye.position.set(0,30,0);eye.lookAt(0,0,0);eye.updateMatrixWorld(true)
  const buildings=new Group(),bridges=new Group(),landmarks=new Group()
  const house=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
  house.castShadow=false
  const roof=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
  roof.castShadow=false;roof.userData.roof=true;roof.position.x=3
  const caster=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
  caster.castShadow=true;caster.position.x=-3
  const plain=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
  plain.castShadow=false;plain.position.z=3
  buildings.add(house,plain);bridges.add(caster);landmarks.add(roof)
  const ribbon=new WireRibbons()
  ribbon.wire([-5,6,0],[5,6,0],.006,0x222222)
  const span=ribbon.finish('lamp wires')!
  for(const g of [buildings,bridges,landmarks,span])g.updateMatrixWorld(true)

  const casters=createCasters(display,{
    layers:{buildings,bridges,landmarks},
    active:new Map([['0_0',{house}]]),
    palette:[],
  })
  const map=lightMap(display)
  map.setSize(64,64)
  const draws=watchDraws(display)
  try{
    display.beginFrame()
    casters.draw(map,eye,casters.all())
    assert.equal(draws.seen.shadow.has(house),true,'distant tile house draws even with castShadow=false')
    assert.equal(draws.seen.shadow.has(caster),true,'regular caster draws')
    assert.equal(draws.seen.shadow.has(roof),false,'roof mesh waits for cover pass')
    assert.equal(draws.seen.shadow.has(plain),false,'unrelated non-caster is skipped')

    draws.clear()
    casters.draw(map,eye,casters.all(),[])
    assert.equal(draws.seen.shadow.has(house),true,'house draws in cover pass')
    assert.equal(draws.seen.shadow.has(roof),true,'userData.roof draws in cover pass even with castShadow=false')
    assert.equal(draws.seen.shadow.has(plain),false,'plain non-caster is skipped in cover pass')

    // All that stands in a street counts for the snow of a storm, except for wires. A map from above would show each as wide as a house.
    draws.clear()
    casters.draw(map,eye,[buildings,span],[buildings,span])
    assert.equal(draws.seen.shadow.has(plain),true,'what stands in a street counts even if it casts no shadow')
    assert.equal(draws.seen.shadow.has(span),false,'a wire is no house')
  }finally{
    draws.restore()
    casters.dispose()
    map.dispose()
  }
})

test('the distant sun and the rain cover never wait for a shader, and draw their map again once it is there',async()=>{
  const {display,pipelines,reset}=await setup(),eye=new OrthographicCamera(-20,20,20,-20,1,100)
  eye.position.set(0,30,0);eye.lookAt(0,0,0);eye.updateMatrixWorld(true)
  const buildings=new Group(),tower=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
  tower.castShadow=true
  buildings.add(tower)
  buildings.updateMatrixWorld(true)
  const casters=createCasters(display,{layers:{buildings,landmarks:new Group()},active:new Map(),palette:[]}),map=lightMap(display)
  map.setSize(64,64)
  const picture=()=>{reset();display.beginFrame();casters.draw(map,eye,casters.all())}
  picture()
  assert.deepEqual([pipelines.length,display.built.length,casters.complete(map),casters.due(map)],[0,0,false,false])
  assert.ok(display.missed>1,'a paused game goes on drawing')
  assert.deepEqual([display.patient,display.casting],[false,false])
  await new Promise(resolve=>setTimeout(resolve,20))
  assert.equal(casters.due(map),true)
  picture()
  assert.deepEqual([casters.complete(map),casters.due(map),display.missed],[true,false,0])
  casters.dispose()
  map.dispose()
})

test('two views in one frame and a paused film camera turn do not leak culling or shadow state',async()=>{
  const {display}=await setup()
  const mainCam=new PerspectiveCamera(50,16/9,.5,200)
  mainCam.position.set(0,5,15);mainCam.lookAt(0,0,0)
  const mirrorCam=new PerspectiveCamera(50,16/9,.5,200)
  mirrorCam.position.set(0,-5,15);mirrorCam.lookAt(0,0,0)
  const sun=new DirectionalLight(0xffffff,2)
  sun.position.set(5,10,5);sun.castShadow=true;sun.shadow.mapSize.set(256,256)
  const scene=new Scene()
  const front=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
  front.castShadow=front.receiveShadow=true
  const mirrorHidden=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
  mirrorHidden.castShadow=false;mirrorHidden.position.x=2
  const behind=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
  behind.castShadow=behind.receiveShadow=true;behind.position.set(0,0,30)
  scene.add(sun,front,mirrorHidden,behind)
  const shadows=createShadows(display,sun)

  const draws=watchDraws(display)
  try{
    // Frame 1: view 1 (mirror, hiding mirrorHidden) then view 2 (main with shadows)
    display.beginFrame()
    const auto=display.shadowMap.autoUpdate
    display.shadowMap.autoUpdate=false
    mirrorHidden.visible=false
    display.render(scene,mirrorCam)
    mirrorHidden.visible=true
    display.shadowMap.autoUpdate=auto
    draws.clear()
    display.render(scene,mainCam)
    assert.equal(draws.seen.main.has(front),true)
    assert.equal(draws.seen.main.has(mirrorHidden),true,'view 1 hide and shadow pass do not leak into main view')
    assert.equal(draws.seen.main.has(behind),false,'mesh behind camera is frustum-culled in frame 1')

    // Frame 2: paused film camera turns 180 deg and sunset moves the sun
    mainCam.lookAt(0,0,30)
    sun.position.set(-8,6,35)
    sun.target.position.set(0,0,30)
    sun.target.updateMatrixWorld()
    shadows.refresh()
    draws.clear()
    display.beginFrame()
    display.render(scene,mainCam)
    assert.equal(draws.seen.main.has(behind),true,'film camera turn brings previously culled mesh into main view')
    assert.equal(draws.seen.shadow.has(behind),true,'sunset shift draws newly lit caster in shadow pass')
  }finally{draws.restore()}
})

test('a picture that must not wait lets shadows come later, and draws the kept map again for them',async()=>{
  const {display,pipelines,reset}=await setup(),cam=new PerspectiveCamera(50,16/9,.5,200)
  cam.position.set(0,5,15);cam.lookAt(0,0,0)
  const sun=new DirectionalLight(0xffffff,2)
  sun.position.set(5,10,5);sun.castShadow=true;sun.shadow.mapSize.set(256,256)
  const cast=(side:Side)=>{
    const box=new Mesh(new BoxGeometry(),new MeshLambertMaterial({side}))
    box.castShadow=box.receiveShadow=true
    return box
  }
  // Another side to draw needs another shader.
  const scene=new Scene(),tram=cast(DoubleSide),shadows=createShadows(display,sun)
  scene.add(sun,cast(FrontSide),tram)
  shadows.moving.add(tram)
  display.patient=true
  // Even a tram right beside the eye.
  display.urgent=()=>true
  const picture=()=>{reset();display.beginFrame();display.render(scene,cam);return pipelines.filter(p=>p.depth==='depth24plus').length}
  assert.equal(picture(),0)
  assert.ok(display.missed)
  assert.equal(shadows.holes,true,'the house has no shadow yet')
  await new Promise(resolve=>setTimeout(resolve,20))
  assert.equal(picture(),0)
  assert.equal(display.missed,0,'the tram casts too')
  assert.equal(shadows.holes,false,'nobody had to ask for the house again')
})

test('phone sun waits for finished pictures, warms one layer at a time and forgets an old scene',async()=>{
  const {display,passes,reset}=await setup()
  const scene=new Scene(),sun=new DirectionalLight(),eye=new PerspectiveCamera(50,1,.5,200)
  eye.position.z=10
  sun.position.set(5,10,5)
  sun.castShadow=true
  scene.add(sun)
  const shadows=createShadows(display,sun)
  for(let i=0;i<36;i++){
    const box=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
    box.castShadow=box.receiveShadow=true
    scene.add(box)
    if(i%2)shadows.moving.add(box)
  }
  const {seen,clear}=watchDraws(display)
  const done:(()=>void)[]=[],notes:string[]=[]
  display.drawn=()=>new Promise(resolve=>done.push(resolve))
  const frame=()=>{
    reset()
    display.beginFrame()
    clear()
    sun.shadow.intensity=shadows.starting?0:1
    display.render(scene,eye)
    if(shadows.starting)assert.ok(seen.shadow.size<=8)
    shadows.submitted()
    return passes.length
  }
  const finish=async()=>{for(const resolve of done.splice(0))resolve();await Promise.resolve()}
  const begin=()=>shadows.start(step=>notes.push(step))
  begin()
  const plain=frame()
  for(let i=0;i<6;i++)assert.equal(frame(),plain)
  begin()
  await finish()
  for(let i=0;i<4;i++){assert.equal(frame(),plain);await finish()}
  assert.equal(frame(),plain+1)
  assert.equal(frame(),plain)
  await finish()
  for(let i=0;i<20&&shadows.starting;i++){
    assert.equal(frame(),plain+1)
    await finish()
  }
  assert.equal(shadows.starting,false)
  assert.ok(notes.some(s=>s.includes('still')&&s.includes('submitted')))
  assert.ok(notes.some(s=>s.includes('moving')&&s.includes('done')))
  assert.ok(frame()>plain)
  assert.equal(seen.shadow.size,36)
  assert.equal(sun.shadow.intensity,1)
})

test('without a sun a phone gives the memory of both sun maps back, and has them again in the morning',async()=>{
  const card=createCard()
  card.plug()
  const device=await (await navigator.gpu.requestAdapter())!.requestDevice(),maps=new Map<GPUTexture,number>(),{createTexture}=device
  device.createTexture=description=>{
    const made=createTexture.call(device,description),{destroy}=made
    if(description.format==='depth24plus')maps.set(made,(description.size as GPUExtent3DDict).width)
    made.destroy=()=>{maps.delete(made);destroy.call(made)}
    return made
  }
  const display=new Display(card.canvas,device)
  await display.init()
  display.adjust(true)
  display.setSize(320,180,false)
  const eye=new PerspectiveCamera(50,16/9,.5,200),scene=new Scene(),sun=new DirectionalLight(0xffffff,2)
  eye.position.set(0,5,15);eye.lookAt(0,0,0)
  sun.position.set(5,10,5);sun.castShadow=true;sun.shadow.mapSize.set(256,256)
  const shadows=createShadows(display,sun),house=new Mesh(new BoxGeometry(),new MeshLambertMaterial()),tram=house.clone()
  for(const o of [house,tram])o.castShadow=o.receiveShadow=true
  tram.position.x=2
  shadows.moving.add(tram)
  scene.add(sun,house,tram)
  display.drawn=()=>Promise.resolve()
  const frame=async()=>{
    display.beginFrame()
    sun.shadow.intensity=shadows.dark||shadows.starting?0:1
    display.render(scene,eye)
    shadows.submitted()
    await Promise.resolve()
    assert.deepEqual(card.take().filter(note=>note.includes(GONE)),[])
    return [...maps.values()].filter(width=>width===256).length
  }
  await frame()
  assert.equal(await frame(),2)
  shadows.dark=true
  await frame()
  assert.equal(await frame(),0,'at dusk')
  shadows.dark=false
  await frame()
  assert.equal(await frame(),2,'at once on a computer')
  shadows.dark=true
  await frame()
  // Whoever waits for the first shadows does not wait all night.
  shadows.start(()=>{})
  assert.equal(shadows.starting,false)
  assert.equal(await frame(),0)
  shadows.dark=false
  assert.equal(shadows.starting,true)
  for(let i=0;i<20&&shadows.starting;i++)await frame()
  assert.equal(shadows.starting,false)
  assert.equal(await frame(),2,'in steps on a phone')
})

// Curtains hang behind a wall without a hole, and ask outside their window. Three writes the lookup for the wall, which comes first,
// and every other material gets the same one.
test('a material that asks for the sun at a place of its own is heard',async()=>{
  const {display,pipelines,reset}=await setup()
  const cam=new PerspectiveCamera(50,16/9,.5,200),sun=new DirectionalLight(0xffffff,2),scene=new Scene()
  cam.position.set(0,5,15);cam.lookAt(0,0,0)
  sun.position.set(5,10,5);sun.castShadow=true;sun.shadow.mapSize.set(256,256)
  createShadows(display,sun)
  const wall=new Mesh(new BoxGeometry(),new MeshLambertNodeMaterial())
  const curtain=new Mesh(new BoxGeometry(),Object.assign(new MeshLambertNodeMaterial(),{receivedShadowPositionNode:positionWorld.add(vec3(0,0,7.125))}))
  wall.renderOrder=-1
  for(const mesh of [wall,curtain])mesh.castShadow=mesh.receiveShadow=true
  scene.add(sun,wall,curtain)
  reset();display.beginFrame();display.render(scene,cam)
  const lit=pipelines.map(p=>p.fCode).filter(code=>/textureSampleCompare/.test(code)),own=lit.filter(code=>/7\.125/.test(code))
  assert.equal(lit.length,2)
  assert.equal(own.length,1,'the wall keeps its place')
  const [,place]=/(\w+) = .*7\.125/.exec(own[0])??[]
  assert.ok(place)
  const reads=own[0].split('\n').filter(line=>new RegExp(`\\b${place}\\b(?! [=:])`).test(line))
  assert.ok(reads.length>0,'the lookup reads the place of the curtain')
})

test('only Ultra draws nearby people together for the sunlight that gets through',async()=>{
  const {initialLevel,levels,startGraphics}=await import('../web/render/levels.js')
  const {portraitPage}=await import('../web/render/people-sun.js')
  const previous=levels.indexOf(initialLevel),{display}=await setup()
  const view=new PerspectiveCamera(50,1,.05,200),sun=new DirectionalLight(0xffffff,2)
  sun.position.set(5,10,5);sun.castShadow=true;sun.shadow.mapSize.set(128,128)
  const scene=new Scene(),group=new Group()
  scene.add(sun,group)
  let draws=0
  const rider=new Mesh(new BoxGeometry(),new MeshLambertMaterial())
  rider.position.z=-2
  rider.receiveShadow=true
  rider.onBeforeShadow=()=>{draws++}
  group.add(rider)
  const forget=portraitPage(rider,centre=>centre.distanceTo(rider.position)<4)
  try{
    startGraphics(4)
    assert.equal(createShadows(display,sun).people,undefined)
    startGraphics(5)
    const shadows=createShadows(display,sun)
    shadows.moving.add(group)
    const frame=(day:number)=>{
      draws=0
      view.updateMatrixWorld()
      shadows.people!.prepare(view,day)
      display.beginFrame()
      display.render(scene,view)
      assert.equal(rider.castShadow,false)
      return draws
    }
    assert.equal(frame(.1),0)
    assert.equal(frame(1),1)
    group.visible=false
    assert.equal(frame(1),0)
    group.visible=true
    view.position.z=12
    assert.equal(frame(1),0)
    view.position.z=0
    assert.equal(frame(1),1)
    forget()
    assert.equal(frame(1),0)
  }finally{
    forget()
    startGraphics(previous)
  }
})
