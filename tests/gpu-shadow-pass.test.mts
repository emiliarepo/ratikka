import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,DataTexture,DepthTexture,DirectionalLight,FloatType,Mesh,MeshBasicMaterial,MeshLambertMaterial,PerspectiveCamera,RedFormat,Scene} from 'three'
import type {Node} from 'three/webgpu'
import {positionLocal,positionWorld,texture,uv,vec3,vec4} from 'three/tsl'
import {bePage,createCard,GONE} from './fixtures/gpu-card.mjs'
import {Display} from '../web/render/gpu/display.js'
import {scenePicture} from '../web/render/gpu/passes.js'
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
  return {display,pipelines,passes,submits:()=>submits,copies:()=>copies,reset(){pipelines.length=0;passes.length=0;submits=copies=0}}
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
  const instanced=cases.make([{x:4,y:1,z:0,nx:0,nz:1,w:2,h:2,arch:.3,id:1}])!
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

test('the shadows of what moves are drawn in one pass that starts from those that stand still',async()=>{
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
  assert.deepEqual(usual(),[1,1],'two steps unless asked')
  display.shadowTurns={one:true}
  reset()
  shadows.refresh()
  const frame=()=>{
    reset()
    display.beginFrame()
    display.render(scene,cam)
    assert.equal(copies(),0,'a copy takes a turn of its own')
    assert.equal(submits(),passes.length)
    return passes.map(p=>p.depthLoad)
  }
  // What stands still, what moves, the scene and the step to the canvas.
  const first=frame(),[still,moving]=first,count=first.length
  assert.deepEqual([still,moving],['clear','clear'])
  const standing=pipelines.filter(p=>p.fCode.includes('frag_depth'))
  assert.equal(standing.length,1)
  assert.match(standing[0].fCode,/textureLoad/)
  assert.equal(standing[0].depth,'depth24plus')
  assert.equal(standing[0].compare,'always')
  assert.ok(standing[0].writes)
  assert.equal(frame().length,count-1,'what stands still is not drawn again')
  tram.position.x=3
  assert.equal(frame()[0],'clear','the old map is never fetched')
  shadows.refresh()
  assert.equal(frame().length,count)
  // Another size of the map needs both anew.
  sun.shadow.mapSize.set(512,512)
  assert.equal(frame().length,count)
  assert.equal(frame().length,count-1)
  // And back, as when the two take turns.
  display.shadowTurns.one=false
  assert.deepEqual(usual(),[1,1])
  display.shadowTurns.one=true
  assert.equal(frame().length,count-1)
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
