import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {Display} from '../web/render/gpu/display.js'
import {Pass,lightMap,passPicture,pictureNode} from '../web/render/gpu/passes.js'
import {createCabinSun,type Cabin} from '../web/render/cabin-sun.js'
import {joinCasters} from '../web/render/shadows.js'
import {sheet,sheetState,showing} from '../web/render/rainlight/around.js'
import {createLast,last} from '../web/render/rainlight/trace.js'
import {vec3} from 'three/tsl'
import {cinemaUniforms} from '../web/render/optics/cinema.js'
import {createCells} from '../web/render/optics/cells.js'
import {growLump,type Lump} from '../web/render/optics/lumps.js'
import type {Bounce} from '../web/render/optics/bounce.js'
import type {CasterCity} from '../web/render/optics/distance.js'
import {createSpace} from '../web/render/optics/space.js'
import {createMist} from '../web/render/optics/mist.js'
import {createPeopleSun,portraitPage} from '../web/render/people-sun.js'
import {createSteps,opticsUniforms,stepSizes} from '../web/render/optics/steps.js'
import type {Clouds} from '../web/render/clouds.js'
import {skyUniforms} from '../web/render/weather.js'

bePage()

function mockDisplay(){
  let renders=0
  let target:T.RenderTarget|null=null
  const display={
    api:'WebGPU',
    reversedDepthBuffer:true,
    autoClear:true,
    missed:0,
    adopt(camera?:T.Camera){
      if(camera){
        camera.coordinateSystem=T.WebGPUCoordinateSystem
        Object.assign(camera,{_reversedDepth:true})
      }
    },
    rebind(){},
    getRenderTarget(){return target},
    setRenderTarget(t:T.RenderTarget|null){target=t},
    withKeep(_keep:(o:T.Object3D)=>boolean,fn:()=>void){fn()},
    render(){renders++},
  } as unknown as Display
  return {display,get renders(){return renders}}
}

function makeLight(x:number,y:number,z:number){
  const sun=new T.DirectionalLight()
  sun.position.set(x,y,z)
  sun.target.position.set(0,0,0)
  sun.updateMatrixWorld(true)
  sun.target.updateMatrixWorld(true)
  return sun
}

function makeLike(){
  const depthTexture=new T.DepthTexture(1,1)
  return new T.RenderTarget(1,1,{depthTexture})
}

test('cabinSun keeps map while tram, sun and riders stand still and redraws on any change',()=>{
  // Build a simple joined tram caster with 2 static parts (body + door).
  const car=new T.Group()
  const body=new T.Group()
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide})
  const shell=new T.Mesh(new T.BoxGeometry(2,2,8),mat)
  const door=new T.Mesh(new T.BoxGeometry(.1,2,1),mat)
  shell.castShadow=door.castShadow=true
  body.add(shell,door)
  car.add(body)
  car.updateMatrixWorld(true)
  const joined=joinCasters(car,0)!
  assert.ok(joined,'joinCasters creates BatchedMesh')
  joined.follow()
  const v1=joined.mesh.userData.casterVersion as number
  assert.equal(v1,1)
  // Unchanged parts must keep casterVersion stable.
  joined.follow()
  assert.equal(joined.mesh.userData.casterVersion,v1)

  const riders=new T.Group()
  const poseTex=new T.DataTexture(new Float32Array(16),2,2,T.RGBAFormat,T.FloatType)
  const riderPage=new T.Mesh(new T.BoxGeometry(1,1,1),mat)
  riderPage.userData.pose={value:poseTex}
  const propMesh=new T.InstancedMesh(new T.BoxGeometry(.3,.3,.3),mat,2)
  propMesh.count=1
  propMesh.setMatrixAt(0,new T.Matrix4().makeTranslation(0,1,0))
  riders.add(riderPage,propMesh)
  riders.updateMatrixWorld(true)

  const sun=makeLight(50,100,40)
  const scene=new T.Scene()
  const like=makeLike()
  const cabin:Cabin={car,body,half:1.2,height:2.8,eye:new T.Vector3(0,1.6,0),riders}

  const d=mockDisplay()
  const cabinSun=createCabinSun(d.display)

  // 1. First draw renders.
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,1)

  // 2. Identical frame skips render.
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,1)

  // 3. Head turn / small eye shift within the same integer metre keeps map.
  cabin.eye.set(.2,1.7,.35)
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,1)

  // 4. Walking to another metre along the car redraws.
  cabin.eye.set(0,1.6,1.2)
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,2)
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,2)

  // 5. Door opening moves a caster part -> casterVersion bumps -> redraws.
  door.position.z+=.3
  car.updateMatrixWorld(true)
  joined.follow()
  assert.equal(joined.mesh.userData.casterVersion,v1+1)
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,3)
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,3)

  // 6. Tram body moving redraws.
  body.position.x+=.05
  car.updateMatrixWorld(true)
  joined.follow()
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,4)

  // 7. Sun moving beyond SUN_EPS_SQ redraws.
  sun.position.set(52,100,40)
  sun.updateMatrixWorld(true)
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,5)
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,5)

  // 8. Rider pose texture version bump redraws.
  poseTex.needsUpdate=true
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,6)
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,6)

  // 9. Rider prop InstancedMesh transform change redraws.
  propMesh.setMatrixAt(0,new T.Matrix4().makeTranslation(.1,1,0))
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,7)
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,7)

  // 10. Toggling riders visibility redraws, and invisible riders stay cached.
  riders.visible=false
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,8)
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,8)

  // 11. Leaving car (undefined) and re-entering forces fresh draw.
  cabinSun.draw(undefined,undefined,sun,scene,like)
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,9)

  // 12. Async shader hole (`display.missed` increased) prevents freezing incomplete map.
  cabinSun.reset()
  const origRender=d.display.render.bind(d.display)
  let injectMiss=true
  d.display.render=((...args:Parameters<Display['render']>)=>{
    origRender(...args)
    if(injectMiss){d.display.missed++;injectMiss=false}
  }) as Display['render']
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,10)
  // Next frame must still redraw because previous frame missed a shader.
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,11)
  // Now complete -> cached again.
  cabinSun.draw(cabin,joined.mesh,sun,scene,like)
  assert.equal(d.renders,11)

  joined.dispose()
  like.dispose()
  poseTex.dispose()
  mat.dispose()
})

test('createLast skips mirror copy on dry ground and marks sheet dirty only when drawn',()=>{
  const d=mockDisplay()
  const camera=new T.PerspectiveCamera(60,16/9,.1,1000)
  camera.updateMatrixWorld(true)
  const space=createSpace(new T.DataTexture(new Uint8Array(4),1,1),new T.DataTexture(new Float32Array(1),1,1,T.RedFormat,T.FloatType))
  const kept=createLast(space,camera)

  showing.value=1
  sheetState.mipmaps=false
  last.live.value=1

  // Dry frame: skips draw, clears last.live, leaves sheetState.mipmaps false.
  kept.draw(d.display,false)
  assert.equal(d.renders,0)
  assert.equal(last.live.value,0)
  assert.equal(sheetState.mipmaps,false)

  // Wet frame: draws into sheet, marks last.live=1 and sheetState.mipmaps=true.
  kept.draw(d.display,true)
  assert.equal(d.renders,1)
  assert.equal(last.live.value,1)
  assert.equal(sheetState.mipmaps,true)

  // Returning to dry clears last.live without drawing.
  sheetState.mipmaps=false
  kept.draw(d.display,false)
  assert.equal(d.renders,1)
  assert.equal(last.live.value,0)
  assert.equal(sheetState.mipmaps,false)

  kept.dispose()
  showing.value=0
  void sheet
})

test('surround horizon Break() bound never skips any eyeAt or 4x4-snapped eyeOf tap inside fine',()=>{
  // Mirror the exact ray(uv), eyeOf(q) block snap, and Break() test in src/render/optics/steps.ts.
  const w=1920,h=1080,smallW=480,smallH=270
  const pixelX=1/w,pixelY=1/h
  const fy=Math.tan((60*Math.PI/180)/2),fx=fy*(w/h)
  const ray=(u:number,v:number)=>[((u*2-1)*fx),((v*2-1)*fy),-1] as const
  const kept=(u:number,v:number)=>[
    (Math.floor(u/pixelX+.25)+.5)*pixelX,
    (Math.floor(v/pixelY+.25)+.5)*pixelY,
  ] as const
  const snappedSmall=(u:number,v:number)=>kept(
    (Math.floor(u*smallW)+.5)/smallW,
    (Math.floor(v*smallH)+.5)/smallH,
  )

  let seed=0x12345678
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}

  let broken=0,tested=0
  for(let trial=0;trial<5000;trial++){
    const u=.02+rand()*.96,v=.02+rand()*.96
    const z=1+rand()*150
    const r0=ray(u,v)
    const px=r0[0]*z,py=r0[1]*z,pz=r0[2]*z
    const far=Math.hypot(px,py,pz)
    const fine=Math.max(.35,far*.03)
    const fine2=fine*fine,bound2=fine2*1.01
    const r02=r0[0]*r0[0]+r0[1]*r0[1]+r0[2]*r0[2]
    const angle=rand()*Math.PI
    const dx=Math.cos(angle),dy=Math.sin(angle)
    const sx=dx*pixelX*2*fx,sy=dy*pixelY*2*fy
    const cx=r0[1]*0-r0[2]*sy,cy=r0[2]*sx-r0[0]*0,cz=r0[0]*sy-r0[1]*sx
    const c2=z*z*(cx*cx+cy*cy+cz*cz)
    const rb=r0[0]*sx+r0[1]*sy
    const u2=sx*sx+sy*sy
    const metres=z*2*pixelY*fy
    const wide=Math.min(9/metres,.36/pixelY)

    for(const s of [1,-1]){
      let didBreak=false
      for(let k=0;k<8;k++){
        const f=(k+.5)/8
        const off=wide*f*f+1.5
        const qu=u+dx*off*pixelX*s,qv=v+dy*off*pixelY*s
        if(Math.min(qu,qv,1-qu,1-qv)<.001)break
        const eff=Math.max(0,off-3.5),soff=eff*s
        const w2=r02+soff*(2*rb+soff*u2)
        if(!didBreak&&r02+soff*rb>0&&eff*eff*c2>bound2*w2){
          didBreak=true
          broken++
        }
        tested++
        if(didBreak){
          // Verify that NO depth `t` on either exact ray(q) or 4x4-snapped eyeOf(q) can satisfy |t*w - p|^2 < fine^2.
          const [su,sv]=off>16?snappedSmall(qu,qv):[qu,qv]
          const wv=ray(su,sv)
          const ww=wv[0]*wv[0]+wv[1]*wv[1]+wv[2]*wv[2]
          const pw=px*wv[0]+py*wv[1]+pz*wv[2]
          const tBest=pw/ww
          const ex=tBest*wv[0]-px,ey=tBest*wv[1]-py,ez=tBest*wv[2]-pz
          const minDist2=ex*ex+ey*ey+ez*ez
          assert.ok(minDist2>=fine2,`Break skipped reachable tap: minDist2=${minDist2} < fine2=${fine2} (off=${off}, z=${z}, fine=${fine})`)
        }
      }
    }
  }
  // Confirm Break() actually cuts a large share of taps on traced pixels.
  assert.ok(broken>tested*.05,`Expected Break() to trigger frequently (broken=${broken}, tested=${tested})`)
})

test('Ultra field/composite emit 50 m cutoff and surround compiles cleanly to WGSL',async()=>{
  const card=createCard()
  card.plug()
  const shaders:string[]=[]
  const ask=navigator.gpu.requestAdapter
  navigator.gpu.requestAdapter=async()=>{
    const adapter=await ask.call(navigator.gpu)
    if(!adapter)return null
    const make=adapter.requestDevice.bind(adapter)
    adapter.requestDevice=async()=>{
      const dev=await make()
      const pipe=dev.createRenderPipeline.bind(dev)
      dev.createRenderPipeline=((desc:GPURenderPipelineDescriptor)=>{
        const frag=(desc.fragment as {module?:{code?:string}}|undefined)?.module?.code
        if(frag)shaders.push(frag)
        return pipe(desc)
      }) as typeof dev.createRenderPipeline
      return dev
    }
    return adapter
  }
  const device=await (await navigator.gpu.requestAdapter())?.requestDevice()
  const display=new Display(card.canvas,device)
  await display.init()
  display.adjust(false)
  display.setSize(320,180,false)
  const hdr=passPicture(),range=passPicture({type:T.FloatType,format:T.RedFormat})
  const maps=Object.fromEntries(['disc','raw','lighting','near','indirect','bright','wide','glow','spread','halo','spill','small','smallRange','over','smoke','marks']
    .map(k=>[k,passPicture().texture])) as Record<'disc'|'raw'|'lighting'|'near'|'indirect'|'bright'|'wide'|'glow'|'spread'|'halo'|'spill'|'small'|'smallRange'|'over'|'smoke'|'marks',T.Texture>
  const grains=new T.DataTexture(new Uint8Array(16),2,2)
  grains.needsUpdate=true
  const sky=skyUniforms(),u=opticsUniforms(),glass=cinemaUniforms(),sizes=stepSizes()
  sky.high.value=sky.film.value=1
  const space=createSpace(hdr.texture,range.texture)
  const sunDepth=lightMap(display).depthTexture
  const steps=createSteps(space,sky,u,glass,sizes,undefined,{...maps,
    sun:pictureNode(sunDepth),distantSun:pictureNode(sunDepth),sunDepth:pictureNode(sunDepth)},grains)
  const target=passPicture()
  target.setSize(64,64)
  const compile=(pass:Pass)=>{
    shaders.length=0
    display.beginFrame()
    pass.draw(display,target)
    return shaders[shaders.length-1]??''
  }

  const ultraField=compile(new Pass('Ultra field',steps.field(0,0,true,16,true)))
  assert.ok(ultraField.includes('<= 50.0')&&!ultraField.includes('<= 105.0'),'Ultra field skips normalAt beyond 50 m')

  const highField=compile(new Pass('High field',steps.field(6,9,true,0,false)))
  assert.ok(highField.includes('<= 105.0'),'High field keeps 105 m AO cutoff')

  const ultraLight=compile(new Pass('Ultra light',steps.composite(16,false,true,'light',true)))
  assert.ok(ultraLight.includes('<= 50.0')&&!ultraLight.includes('<= 112.0'),'Ultra light upsamples contact shadow only within 50 m')

  const highComp=compile(new Pass('High composite',steps.composite(6,false,false,'whole',false)))
  assert.ok(highComp.includes('<= 112.0'),'Non-surrounded composite keeps 112 m upsample')

  const surroundCode=compile(new Pass('Ultra surround',steps.surround(9)))
  assert.ok(surroundCode.includes('break;')&&surroundCode.includes('3.5'),'surround compiles with Break() horizon bound')

  display.dispose()
})

test('cells compiles trace/fold/sweep compute WGSL and dispatches rolling vs full sweep',async()=>{
  const prevWorker=globalThis.Worker
  class SyncWorker {
    onmessage:((e:{data:unknown})=>void)|null=null
    onerror:((e:unknown)=>void)|null=null
    postMessage(data:Lump){this.onmessage?.({data:growLump(data)})}
    terminate(){}
  }
  globalThis.Worker=SyncWorker as unknown as typeof Worker
  try{
  const card=createCard()
  card.plug()
  const computeShaders:string[]=[]
  const ask=navigator.gpu.requestAdapter
  navigator.gpu.requestAdapter=async()=>{
    const adapter=await ask.call(navigator.gpu)
    if(!adapter)return null
    const make=adapter.requestDevice.bind(adapter)
    adapter.requestDevice=async()=>{
      const dev=await make()
      const fakeCompute=(desc:GPUComputePipelineDescriptor)=>{
        const code=(desc.compute as {module?:{code?:string}}|undefined)?.module?.code
        if(code)computeShaders.push(code)
        return {getBindGroupLayout:()=>({})} as unknown as GPUComputePipeline
      }
      ;(dev as unknown as Record<string,unknown>).createComputePipeline=fakeCompute
      ;(dev as unknown as Record<string,unknown>).createComputePipelineAsync=async(d:GPUComputePipelineDescriptor)=>fakeCompute(d)
      const origEnc=dev.createCommandEncoder.bind(dev)
      dev.createCommandEncoder=(()=>{
        const enc=origEnc() as unknown as Record<string,unknown>
        enc.beginComputePass=()=>({setPipeline(){},setBindGroup(){},dispatchWorkgroups(){},dispatchWorkgroupsIndirect(){},end(){}})
        return enc as unknown as GPUCommandEncoder
      }) as typeof dev.createCommandEncoder
      return dev
    }
    return adapter
  }
  const device=await (await navigator.gpu.requestAdapter())?.requestDevice()
  const display=new Display(card.canvas,device)
  await display.init()
  display.adjust(false)
  display.setSize(320,180,false)

  const hdr=passPicture(),range=passPicture({type:T.FloatType,format:T.RedFormat})
  const space=createSpace(hdr.texture,range.texture)
  const u=opticsUniforms(),glass=cinemaUniforms()
  const moved={times:0,jumps:0}
  const bounce={
    waiting:()=>false,
    moved,
    arriving:()=>vec3(1,1,1),
    light:()=>vec3(1,1,1),
  } as unknown as Bounce
  const house=new T.Mesh(new T.BoxGeometry(10,10,10),new T.MeshBasicMaterial())
  house.updateMatrixWorld(true)
  const buildings=new T.Group()
  buildings.add(house)
  const city:CasterCity={
    layers:{buildings,landmarks:{visible:false}},
    active:new Map([['0_0',{tile:{x:0,z:0,ground:new Uint8Array(1),dim:1,factor:1},house}]]),
    palette:[[1,1,1]],
    changed:1,
  }
  const cells=createCells(display,space,u,bounce,city,glass)

  const calls:{name:string;dispatch:unknown}[]=[]
  const origCompute=display.compute.bind(display)
  display.compute=((node:unknown,dispatch?:unknown)=>{
    calls.push({name:(node as {name?:string}).name??'',dispatch})
    return origCompute(node as Parameters<Display['compute']>[0],dispatch as Parameters<Display['compute']>[1])
  }) as Display['compute']

  // Warm rays until the test house is linked (sync step in rays.follow).
  const eye=new T.Vector3(0,2,0)
  for(let i=0;i<10&&calls.length===0;i++)cells.update(eye,1)
  assert.ok(calls.length>=3,'trace, fold, and sweep all dispatched once house is linked')
  assert.deepEqual(calls.slice(-3).map(c=>c.name),['Light, traced','Light, kept','Light, swept'])
  // First call has bare=false (single house linked) -> steady rolling sweep (256 workgroups = 1/32 of 524288).
  const steadySweep=calls[calls.length-1].dispatch as number[]
  assert.deepEqual(steadySweep,[256,1,1],'steady state sweeps 1/32 slice (256 workgroups)')

  // Clock jump lowers memory to JUMPED (1) -> full sweep (8192 workgroups = all 524288 cells).
  calls.length=0
  moved.jumps++
  cells.update(eye,1)
  assert.deepEqual(calls.map(c=>c.name),['Light, traced','Light, kept','Light, swept'])
  assert.deepEqual(calls[2].dispatch,[8192,1,1],'clock jump sweeps full table (8192 workgroups)')

  // Next steady frame returns to 1/32 rolling sweep.
  calls.length=0
  cells.update(eye,1)
  assert.deepEqual(calls[2].dispatch,[256,1,1],'next steady frame returns to 1/32 rolling sweep')

  assert.equal(computeShaders.length,3,'all three compute shaders compiled to WGSL')
  cells.dispose()
  display.dispose()
  }finally{globalThis.Worker=prevWorker}
})

test('cabin-sun invalidates cache when a loose object moves',()=>{
  const mock=mockDisplay()
  const cabinSun=createCabinSun(mock.display)
  const car=new T.Group(),body=new T.Group(),riders=new T.Group(),loose=new T.Mesh(new T.BoxGeometry(0.2,0.2,0.2),new T.MeshBasicMaterial())
  car.add(body,riders,loose)
  car.updateMatrixWorld(true)
  const caster=new T.Mesh(new T.BoxGeometry(2,2,4),new T.MeshBasicMaterial())
  caster.updateMatrixWorld(true)
  const cabin:Cabin={car,body,half:1.2,height:3,eye:new T.Vector3(0,1.6,0),riders,loose:[loose]}
  const sun=makeLight(5,10,3),scene=new T.Scene(),like=lightMap(mock.display)

  cabinSun.draw(cabin,caster,sun,scene,like)
  assert.equal(mock.renders,1,'initial draw')
  cabinSun.draw(cabin,caster,sun,scene,like)
  assert.equal(mock.renders,1,'unchanged loose object skips redraw')

  loose.position.x+=0.05
  loose.updateMatrixWorld(true)
  cabinSun.draw(cabin,caster,sun,scene,like)
  assert.equal(mock.renders,2,'moving loose object triggers redraw')
})

test('portraitSun skips redraws when nothing moved and respects frustum/receiver reach',()=>{
  const mock=mockDisplay()
  const people=createPeopleSun(mock.display)
  const world=new T.Scene(),scratch=new T.Scene(),like=lightMap(mock.display)
  const sun=makeLight(5,10,5)
  const view=new T.PerspectiveCamera(50,1,.05,200)
  view.position.set(0,1.6,0)
  view.lookAt(0,1.6,-5)
  view.updateMatrixWorld(true)

  const poseTex=new T.DataTexture(new Float32Array(4),1,1,T.RGBAFormat,T.FloatType)
  const mesh=new T.Mesh(new T.BoxGeometry(0.5,1.8,0.5),new T.MeshBasicMaterial())
  mesh.position.set(0,0.9,-1.8)
  mesh.updateMatrixWorld(true)
  mesh.userData.pose={value:poseTex}
  world.add(mesh)

  let inReceiver=true
  const forget=portraitPage(
    mesh,
    (_centre,frustum)=>{
      const sphere=new T.Sphere(mesh.position.clone(),0.9)
      return frustum?frustum.intersectsSphere(sphere):true
    },
    ()=>inReceiver,
  )
  try{
    people.prepare(view,1)
    people.draw(sun,world,scratch,like)
    assert.equal(mock.renders,1,'first active frame draws portraitSun')

    // Unchanged camera, sun, and mesh pose skips redraw.
    people.prepare(view,1)
    people.draw(sun,world,scratch,like)
    assert.equal(mock.renders,1,'still portraitSun skips redraw')

    // Pose texture update forces redraw.
    poseTex.needsUpdate=true
    people.prepare(view,1)
    people.draw(sun,world,scratch,like)
    assert.equal(mock.renders,2,'pose texture version bump forces redraw')

    // Still again skips redraw.
    people.prepare(view,1)
    people.draw(sun,world,scratch,like)
    assert.equal(mock.renders,2,'cached after pose update')

    // Person laterally outside the 3.2 m frustum skips redraw.
    mesh.position.set(4.0,0.9,-1.8)
    mesh.updateMatrixWorld(true)
    people.prepare(view,1)
    people.draw(sun,world,scratch,like)
    assert.equal(mock.renders,2,'person outside orthographic frustum skips pass')

    // Back inside frustum but no receiver within 3.5 m skips redraw.
    mesh.position.set(0,0.9,-1.8)
    mesh.updateMatrixWorld(true)
    inReceiver=false
    people.prepare(view,1)
    people.draw(sun,world,scratch,like)
    assert.equal(mock.renders,2,'no close receiver skips pass')

    // Receiver back triggers redraw.
    inReceiver=true
    people.prepare(view,1)
    people.draw(sun,world,scratch,like)
    assert.equal(mock.renders,3,'receiver returning redraws pass')
  }finally{
    forget()
    poseTex.dispose()
  }
})

test('mist compiles depth-reduction and bounded-walk compute shaders and dispatches both',async()=>{
  const card=createCard()
  card.plug()
  const computeShaders:string[]=[]
  const ask=navigator.gpu.requestAdapter
  navigator.gpu.requestAdapter=async()=>{
    const adapter=await ask.call(navigator.gpu)
    if(!adapter)return null
    const make=adapter.requestDevice.bind(adapter)
    adapter.requestDevice=async()=>{
      const dev=await make()
      const fakeCompute=(desc:GPUComputePipelineDescriptor)=>{
        const code=(desc.compute as {module?:{code?:string}}|undefined)?.module?.code
        if(code)computeShaders.push(code)
        return {getBindGroupLayout:()=>({})} as unknown as GPUComputePipeline
      }
      ;(dev as unknown as Record<string,unknown>).createComputePipeline=fakeCompute
      ;(dev as unknown as Record<string,unknown>).createComputePipelineAsync=async(d:GPUComputePipelineDescriptor)=>fakeCompute(d)
      const origEnc=dev.createCommandEncoder.bind(dev)
      dev.createCommandEncoder=(()=>{
        const enc=origEnc() as unknown as Record<string,unknown>
        enc.beginComputePass=()=>({setPipeline(){},setBindGroup(){},dispatchWorkgroups(){},dispatchWorkgroupsIndirect(){},end(){}})
        return enc as unknown as GPUCommandEncoder
      }) as typeof dev.createCommandEncoder
      return dev
    }
    return adapter
  }
  const device=await (await navigator.gpu.requestAdapter())?.requestDevice()
  const display=new Display(card.canvas,device)
  await display.init()
  display.adjust(false)
  display.setSize(320,180,false)

  const hdr=passPicture(),range=passPicture({type:T.FloatType,format:T.RedFormat})
  const space=createSpace(hdr.texture,range.texture)
  const sky=skyUniforms(),u=opticsUniforms()
  const sunDepth=lightMap(display).depthTexture
  const clouds={grain:()=>vec3(0.5,0.5,0.5).x} as unknown as Clouds
  const mist=createMist(display,space,sky,u,clouds,{sun:pictureNode(sunDepth),distantSun:pictureNode(sunDepth)})

  const calls:string[][] = []
  const origCompute=display.compute.bind(display)
  display.compute=((node:unknown,dispatch?:unknown)=>{
    const list=Array.isArray(node)?node:[node]
    calls.push(list.map(n=>(n as {name?:string}).name??''))
    return origCompute(node as Parameters<Display['compute']>[0],dispatch as Parameters<Display['compute']>[1])
  }) as Display['compute']

  const cam=new T.PerspectiveCamera(50,16/9,.1,1000)
  cam.updateMatrixWorld(true)

  u.scattering.value=0
  assert.equal(mist.update(cam),false,'skips mist when scattering and low mist are zero')
  assert.equal(calls.length,0)

  u.scattering.value=0.5
  assert.equal(mist.update(cam),true,'runs mist when scattering is positive')
  assert.deepEqual(calls,[['Air, depth','Air']],'dispatches depth reduction and bounded air walk in one submission')
  assert.equal(computeShaders.length,2,'both Air, depth and Air compiled to WGSL')
  const loadMatch=computeShaders[0].match(/textureLoad\(\s*\w+\s*,\s*vec2<i32>\(\s*(\w+)\s*,\s*(\w+)\s*\)/)
  assert.ok(loadMatch,'Air, depth loads range texels with vec2<i32>(px, py)')
  assert.notEqual(loadMatch[1],loadMatch[2],'Air, depth must not shadow loop indices into vec2<i32>(i, i)')
  assert.ok(computeShaders[1].includes('break;'),'Air walk includes Break() at visible surface')

  mist.dispose()
  display.dispose()
})
