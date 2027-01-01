import {MeshBasicNodeMaterial,MeshStandardNodeMaterial,type Node} from 'three/webgpu'
import {skyLight} from '../web/render/sky-light.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {Fn,float,length,positionWorld,step,vec2,vec3,vec4} from 'three/tsl'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {fragmentOf} from './fixtures/shader-uniforms.mjs'
import type {Passer,RoadBody} from '../web/render/optics/velocity.js'
import {Display} from '../web/render/gpu/display.js'
import {LampLighting,Lamplight,WINDOW,mirrors} from '../web/render/gpu/lamplight.js'
import {four,number,pair,triple} from '../web/render/gpu/nodes.js'
import {Surroundings} from '../web/render/gpu/surroundings.js'
import {Pass,depthOf,lightMap,looksAround,passPicture,pictureNode,scenePicture} from '../web/render/gpu/passes.js'
import {cinemaUniforms} from '../web/render/optics/cinema.js'
import {localLights,sightline,type Lamp,type LightCity} from '../web/render/optics/lamps.js'
import {LEVEL,NEAR,POWER,lantern,lanternLight,over,road,softPool,streetPool,streetOf,wayOf} from '../web/render/gpu/street-pool.js'
import {createClouds} from '../web/render/clouds.js'
import {createLampShade} from '../web/render/optics/lamp-shade.js'
import {createMist} from '../web/render/optics/mist.js'
import {createSpace,farthestOf} from '../web/render/optics/space.js'
import {createSteps,opticsUniforms,stepSizes,underCloud} from '../web/render/optics/steps.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {skyUniforms} from '../web/render/weather.js'
import {valueOf} from './tsl-value.mjs'

bePage()

async function makeDisplay(){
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
  let computes=0
  display.compute=(()=>{computes++}) as typeof display.compute
  return {display,shaders,computes:()=>computes,reset(){shaders.length=0;computes=0}}
}

function fakeSky(){
  const grains=new T.DataTexture(new Uint8Array(16),2,2)
  grains.needsUpdate=true
  const sky=skyUniforms()
  sky.high.value=sky.film.value=1
  return {sky,grains}
}

test('composite and extract branch around spill sampling, wet beads, and field beams when mist owns sunbeams',async()=>{
  const {display,shaders,reset}=await makeDisplay()
  const hdr=passPicture(),range=passPicture({type:T.FloatType,format:T.RedFormat})
  const maps=Object.fromEntries(['disc','raw','lighting','near','indirect','bright','wide','glow','spread','halo','spill','small','smallRange','over','smoke','marks']
    .map(k=>[k,passPicture().texture])) as Record<'disc'|'raw'|'lighting'|'near'|'indirect'|'bright'|'wide'|'glow'|'spread'|'halo'|'spill'|'small'|'smallRange'|'over'|'smoke'|'marks',T.Texture>
  const {sky,grains}=fakeSky(),u=opticsUniforms(),glass=cinemaUniforms(),sizes=stepSizes()
  const space=createSpace(hdr.texture,range.texture)
  const sunDepth=lightMap(display).depthTexture
  const city=scenePicture(1,1,{depthTexture:new T.DepthTexture(1,1)})
  const steps=createSteps(space,sky,u,glass,sizes,undefined,{...maps,farthest:farthestOf(depthOf(city),pair(),space.size),
    sun:pictureNode(sunDepth),distantSun:pictureNode(sunDepth),sunDepth:pictureNode(sunDepth)},grains)
  const target=passPicture()
  target.setSize(64,64)

  const compile=(pass:Pass)=>{
    reset()
    display.beginFrame()
    pass.draw(display,target)
    return shaders[shaders.length-1]??''
  }

  const extractCode=compile(new Pass('Extract',steps.extract()))
  // Four calls to lampLight must each sit inside an `if (...)` branch, never unconditional `select(...)`.
  assert.ok(extractCode.includes('if ('), 'extract should guard spill samples with an if branch')
  assert.equal((extractCode.match(/if \(/g)??[]).length>=4,true,'every extract tap guards spill sampling')

  // Around the pass that settles the picture, the first half has all the light and the second all the glass.
  const light=compile(new Pass('Light',steps.composite(6,false,true,'light'))),lens=compile(new Pass('Lens',steps.composite(6,false,true,'lens')))
  const lit=compile(new Pass('Extract from the lit picture',steps.extract(true)))
  const taps=(code:string)=>(code.match(/textureSample|textureLoad/g)??[]).length
  assert.ok(taps(lit)<=taps(extractCode),'the lit picture has its lamps already, and looks for rain instead')
  assert.ok(light.length<lens.length+light.length&&!light.includes('fwidth')&&lens.includes('fwidth'),'only the lens has drops of rain')
  // With the grid of bounced light, a pixel that holds the edge of a car asks for the shade of both surfaces in it.
  const both=compile(new Pass('Light around',steps.composite(6,false,true,'light',true)))
  assert.ok(both.includes('texture_depth_multisampled_2d')&&!light.includes('texture_depth_multisampled_2d'),'only the shade of Ultra looks at all four samples')
  const icy=compile(new Pass('Light in frost',steps.composite(6,false,true,'light',false,true)))
  assert.ok(taps(icy)>taps(light)+3,'only frosty air has smoke in front of the picture')
  const withBeams=compile(new Pass('Composite with beams',steps.composite(6,true)))
  const withoutBeams=compile(new Pass('Composite without beams',steps.composite(6,false)))
  // The shade upsample past 112 m darkens edges beside nearer surfaces, whoever draws the beams.
  for(const text of [withBeams,withoutBeams])assert.ok(text.includes('<= 112.0')&&text.includes('> 0.001'),'both keep the shade beyond 112 m')
  assert.ok(withoutBeams.length<withBeams.length,'omitting dead beam path shrinks composite WGSL')

  // Whoever stands close has the shade of the finest map. The short look towards the sun takes only what that map has left, once and before
  // anything is drawn darker.
  const before=levels.indexOf(initialLevel)
  const guarded=(step:number)=>{
    startGraphics(step)
    try{
      const code=compile(new Pass('Light on step '+step,steps.composite(6,false,true,'light')))
      const [,taken]=/(\w+) = \( min\( 0\.8, .*\) \* \w+ \);/.exec(code)??[]
      assert.ok(taken,'the pass takes the sun in one place')
      const from=code.indexOf(taken+' = ( min( 0.8,'),used=code.indexOf(`( 1.0 - ${taken} )`,from)
      assert.ok(used>from)
      return {asks:(code.slice(from,used).match(/textureSampleCompare/g)??[]).length,weighs:code.slice(from,used).includes(`${taken} = ( ${taken} * `)}
    }finally{startGraphics(before)}
  }
  assert.deepEqual(guarded(5),{asks:9,weighs:true},'on Ultra it asks the map of close bodies')
  assert.deepEqual(guarded(4),{asks:0,weighs:false},'High has no such map')

  const gathered=compile(new Pass('Bounce',steps.gather(34,9)))
  assert.equal((gathered.slice(gathered.indexOf('for (')).match(/textureLoad|textureSample/g)??[]).length,2,'each of the many taps reads the two small pictures once')
})

for(const [name,step] of [['High',2],['Ultra',3]] as const)test(`on ${name} every lamp ahead still draws its line in the wet road once the shader is built`,async()=>{
  const before=levels.indexOf(initialLevel)
  startGraphics(levels.findIndex(({passes})=>passes===step))
  try{
    const {display,shaders,reset}=await makeDisplay()
    display.lamps=new Lamplight()
    display.surroundings=new Surroundings()
    display.lighting=new LampLighting(display.lamps,display.surroundings)
    const scene=new T.Scene()
    scene.add(new T.Mesh(new T.PlaneGeometry(5,5),new MeshStandardNodeMaterial()),new T.DirectionalLight())
    reset()
    display.render(scene,new T.PerspectiveCamera(60,2,.1,100))
    // The row with the lamps of each direction lies behind the two of every square of the ground.
    const row=String(48*48*2),code=shaders.find(text=>text.includes(`+ ${row} )`))
    assert.ok(code,'a lit floor looks up the lamps ahead')
    const loop=code.slice(code.indexOf(`+ ${row} )`)),end=loop.indexOf('break;')
    // Three once took the rest of this loop for dead code, and the streets were without lines for a day. Ultra reads the lamps from a plain list.
    assert.match(loop.slice(end,end+400),step===3?/^break;[\s}]*nodeVar\d+ = .*4864[\s\S]*\.value\[/:/^break;[\s}]*nodeVar\d+ = .*4864[\s\S]*textureLoad/,'after the end of the list comes the light of a lamp')
  }finally{startGraphics(before)}
})

test('the sun between leaves is one soft fleck for the ground and for the last picture',async()=>{
  // A hole 6 cm wide, 10 m up: its edge spreads by almost 5 cm. The map is 100 m wide.
  const hole=.03/100,ring=vec2(.0465/100),sun={depth:()=>float(0),pixels:vec2(4096),way:1,compare:(at:Node<'vec2'>)=>step(length(at.sub(.5)),hole) as unknown as Node<'float'>}
  const share=(beside:number)=>{
    let sum=0
    for(let i=0;i<48;i++)sum+=valueOf(looksAround(sun,vec3(.5+beside/100,.5,0),vec2(0),undefined,float(i*Math.PI/24)).lit(ring,0,9,9).div(9))[0]/48
    return sum
  }
  const middle=share(0),rim=share(.05)
  assert.ok(middle>.2&&middle<.7,'the middle has a part of the sun, not all: '+middle)
  assert.ok(rim>.05&&rim<middle,'and beside the hole is some of it, but less: '+rim)
  // One sharp look says all and nothing there, so a cloud took too much from the middle and nothing from the rim.
  const {display,shaders,reset}=await makeDisplay(),before=levels.indexOf(initialLevel)
  const maps=Object.fromEntries(['disc','raw','lighting','near','indirect','bright','wide','glow','spread','halo','spill','small','smallRange','over','smoke','marks']
    .map(k=>[k,passPicture().texture])) as Record<'disc'|'raw'|'lighting'|'near'|'indirect'|'bright'|'wide'|'glow'|'spread'|'halo'|'spill'|'small'|'smallRange'|'over'|'smoke'|'marks',T.Texture>
  const compares=(level:number)=>{
    startGraphics(level)
    try{
      const {sky,grains}=fakeSky(),range=passPicture({type:T.FloatType,format:T.RedFormat}),map=pictureNode(lightMap(display).depthTexture),target=passPicture()
      const steps=createSteps(createSpace(passPicture().texture,range.texture),sky,opticsUniforms(),cinemaUniforms(),stepSizes(),()=>vec4(0,0,0,1),{...maps,sun:map,distantSun:map,sunDepth:map},grains)
      target.setSize(64,64)
      reset()
      display.beginFrame()
      new Pass('Light with soft sun '+level,steps.composite(6,false,true,'light')).draw(display,target)
      return (shaders[shaders.length-1].match(/textureSampleCompare\w*\(/g)??[]).length
    }finally{startGraphics(before)}
  }
  const [balanced,high,ultra]=[3,4,5].map(compares)
  assert.ok(high>=balanced+5&&ultra>high,`on High and Ultra the last picture asks as the ground does: ${balanced}, ${high}, ${ultra}`)
})

test('a cloud takes the warm light of the sun and leaves a paler blue than the sky has',()=>{
  const lum=([r,g,b]:number[])=>r*.2126+g*.7152+b*.0722,fill=[.8,1,1.4],beam=[3,2.6,1.9]
  const share=lum(beam)/(lum(beam)+lum(fill)),lit=fill.map((x,i)=>x+beam[i])
  const after=(hidden:number)=>valueOf(underCloud(float(hidden),float(share),vec3(...fill as [number,number,number]),vec3(...beam as [number,number,number]))).map((x,i)=>x*lit[i])
  const blue=(c:number[])=>c[2]/c[0],previous=levels.indexOf(initialLevel),on=(level:number)=>{
    startGraphics(level)
    try{return after(share)}finally{startGraphics(previous)}
  }
  const high=on(4),thick=on(5)
  assert.ok(Math.abs(lum(thick)-lum(fill))<1e-6,'a thick cloud leaves as much light as the sky gives')
  assert.ok(blue(high)>1.1&&blue(high)<blue(thick)&&blue(thick)<blue(fill)-.1,`but whiter, and most on High: ${blue(high)}, ${blue(thick)}, ${blue(fill)}`)
  assert.ok(Math.abs(lum(after(share/2))-lum(lit)*(1-share/2))<1e-6,'a thin one takes as much light as before')
})

test('mist skips its 3D compute dispatch when scattering and low mist are both zero',async()=>{
  const {display,computes,reset}=await makeDisplay()
  const hdr=passPicture(),range=passPicture({type:T.FloatType,format:T.RedFormat})
  const space=createSpace(hdr.texture,range.texture),{sky}=fakeSky(),u=opticsUniforms()
  const clouds=createClouds(display,sky,{across:64,frames:8,cells:16})
  const depth=lightMap(display).depthTexture
  const loaded={sun:{value:depth} as never,distantSun:{value:depth} as never}
  const mist=createMist(display,space,sky,u,clouds,loaded)
  const camera=new T.PerspectiveCamera(50,16/9,.1,1000)

  // Clear noon looking away from the sun (scattering=0, mist=0, lowSun=0): no work needed.
  reset()
  u.scattering.value=0;sky.banks.value=0;sky.lowSun.value=0;sky.night.value=0
  assert.equal(mist.update(camera),false)
  assert.equal(computes(),0)

  // Night with no mist (scattering=0, mist=0, lowSun=1, night=1): early=0, still no work.
  sky.lowSun.value=1;sky.night.value=1
  assert.equal(mist.update(camera),false)
  assert.equal(computes(),0)

  // Misty night rain (scattering=0, mist=0.49): must run compute.
  sky.banks.value=.49
  assert.equal(mist.update(camera),true)
  assert.equal(computes(),1)

  // Clear day with visible sun scattering (scattering>0, mist=0): must run compute.
  reset()
  sky.banks.value=0;sky.lowSun.value=0;sky.night.value=0;u.scattering.value=.2
  assert.equal(mist.update(camera),true)
  assert.equal(computes(),1)

  mist.dispose()
})

test('WebGPU lamp air glow skips Balanced night and uses a single-load shader on High night',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  let now=0
  t.mock.method(performance,'now',()=>now)
  const before=Object.getOwnPropertyDescriptor(globalThis,'matchMedia')
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:false})})
  t.after(()=>{
    if(before)Object.defineProperty(globalThis,'matchMedia',before)
    else Reflect.deleteProperty(globalThis,'matchMedia')
  })

  const {display,shaders,reset}=await makeDisplay()
  display.lamps=new Lamplight()
  display.lamps.lit.value=true

  const city:LightCity={layers:{landmarks:{visible:false},objects:{visible:false},buildings:{visible:false}},square:[],active:new Map()}
  const hdr=passPicture(),range=passPicture({type:T.FloatType,format:T.RedFormat})
  const space=createSpace(hdr.texture,range.texture)
  const spill={value:0},film=number(0)
  const lights=localLights(display,new T.PerspectiveCamera(),city,{
    space,spill,high:number(1),film,skyFill:triple(),haze:number(),
    car:{carSide:four(),carAhead:four(),pane:four()},
  })

  // Balanced night on WebGPU (plain=true, film=0 => air=0): skips draw and leaves spill off.
  reset()
  display.beginFrame()
  lights.draw({night:1,hour:23,weather:'rain',dynamicLamps:[[0,4,-12,15,100,1,1,1]]},320,180)
  assert.equal(spill.value,0)
  assert.equal(shaders.length,0,'no shader compiled or drawn when air glow is zero on WebGPU')

  // High night rain on WebGPU (plain=true, film=1 => air>0): compiles airDepth + lean airMaterial.
  film.value=1
  reset()
  display.beginFrame()
  lights.draw({night:1,hour:23,weather:'rain',dynamicLamps:[[0,4,-12,15,100,1,1,1]]},320,180)
  assert.equal(spill.value,1)
  // The noise of the rain in the glow makes its mipmaps with a small shader of its own.
  const drawn=shaders.filter(code=>code.includes('textureLoad'))
  assert.equal(drawn.length,3,'compiles the farthest metres, airDepth and dedicated airMaterial')
  const [farFrag,depthFrag,glowFrag]=drawn
  for(const code of [farFrag,depthFrag])assert.equal((code.match(/textureLoad/g)??[]).length,9,'nine looks past thin things in each of two steps, once per half-res pixel')
  assert.equal((glowFrag.match(/textureLoad/g)??[]).length,1,'airMaterial does a single half-res depth load per overlapping lamp quad')
  assert.ok(!glowFrag.includes('16383'),'airMaterial omits surface octahedral unpack')

  lights.dispose()
})

test('sightline and localLights.light produce identical Lamplight data while skipping unmirrored raymarches',()=>{
  // Build a 3x3 grid of tiles with a tall wall occluding the -x side.
  const active=new Map<string,{tile:{x:number;z:number};lights:Lamp[];house:{userData:{skyline:Float32Array;shops:[Lamp,number][]}}}>()
  const wallRoof=new Float32Array(48*48).fill(-99)
  // Wall at x in [-16, -8], z in [0, 192] inside tile -1_0 (tile.x=-192, tile.z=0): local x in [176, 184] => cell 44..45.
  for(let k=0;k<48;k++)for(const i of [44,45])wallRoof[k*48+i]=25
  for(let k=-1;k<=1;k++)for(let i=-1;i<=1;i++){
    const key=i+'_'+k
    const lights:Lamp[]=[
      [i*192+20,8,k*192+20,15,120,1,.9,.7],
      [i*192+150,8,k*192+30,15,120,1,.9,.7],
    ]
    const shops:[Lamp,number][]=i===0&&k===0?[
      [[10,3,30,6.5,20,1,.8,.6,Math.atan2(0,-1)+WINDOW],.9], // faces eye (+z towards 0)
      [[10,3,30,6.5,20,1,.8,.6,Math.atan2(0,1)+WINDOW],.9],  // faces away from eye
    ]:[]
    active.set(key,{tile:{x:i*192,z:k*192},lights,house:{userData:{skyline:i===-1&&k===0?wallRoof:new Float32Array(48*48).fill(-99),shops}}})
  }
  const city:LightCity={layers:{landmarks:{visible:true},objects:{visible:true},buildings:{visible:true}},square:[],active}
  const eye=new T.Vector3(0,2,0)
  const open=sightline(city)

  // Verify O(1) tile lookup matches exact occlusion on both sides of the wall.
  assert.equal(open(eye,-40,8,20),0,'wall blocks 3 of the 3 m steps')
  assert.equal(open(eye,40,8,20),1,'open street has full sightline')

  // Compare Lamplight data built with mirrors() pre-filter vs unconditional sightline().
  const camera=new T.PerspectiveCamera()
  camera.position.copy(eye)
  const dynamicLamps:Lamp[]=[
    [0,1,40,45,400,1,.96,.84,Math.PI], // headlight facing eye
    [0,1,40,45,400,1,.96,.84,0],       // headlight facing away
    [0,8,160,15,120,1,1,1],            // beyond 130 m mirror range
    [-40,8,20,15,120,1,1,1],           // behind wall
  ]
  const refLamps=new Lamplight()
  const refDisplay={lamps:refLamps,api:'WebGPU',hasFeature:()=>true,initTexture(){}} as unknown as Display
  const ref=localLights(refDisplay,camera,city,{
    space:createSpace(new T.Texture(),new T.Texture()),spill:{value:0},high:number(1),film:number(1),skyFill:triple(),haze:number(),
    car:{carSide:four(),carAhead:four(),pane:four()},
  })
  const ctx={time:0,night:1,hour:22,weather:'rain' as const,dynamicLamps}
  ref.light(ctx)

  // Build expected buffer using brute-force unconditional sightline for every lamp.
  const expected=new Lamplight()
  expected.wet.value=refLamps.wet.value
  expected.begin(eye)
  for(const [u,y,w,reach,watt,r,g,b,ahead] of dynamicLamps){
    const far=1-T.MathUtils.smoothstep(Math.hypot(u-eye.x,w-eye.z),120,180)
    if(watt*far>.004)expected.add(u,y,w,reach,watt*far,r,g,b,open(eye,u,y,w),ahead)
  }
  for(const row of active.values()){
    if(Math.abs(eye.x-row.tile.x-96)>276||Math.abs(eye.z-row.tile.z-96)>276)continue
    for(const [u,y,w,reach,watt,r,g,b,ahead] of row.lights){
      const far=1-T.MathUtils.smoothstep(Math.hypot(u-eye.x,w-eye.z),120,180)
      const power=watt*streetPool.power*far
      if(power>.004)expected.add(u,y,w,reach*streetPool.reach,power,r,g,b,open(eye,u,y,w),ahead)
    }
  }
  for(const row of active.values())for(const [[u,y,w,reach,watt,r,g,b,ahead],shuts] of row.house.userData.shops){
    const far=1-T.MathUtils.smoothstep(Math.hypot(u-eye.x,w-eye.z),60,95)
    if(far>0)expected.add(u,y,w,reach,watt*far*(shuts+.004>.75?1:.15),r,g,b,open(eye,u,y,w),ahead)
  }
  expected.end()

  // Cell grid + reflection direction table (`ways`) must be bit-for-bit identical!
  const gridAndWays=48*48*2*4+256*4
  assert.deepEqual(
    Array.from(refLamps.picture.image.data!.slice(0,gridAndWays)),
    Array.from(expected.picture.image.data!.slice(0,gridAndWays)),
    'cell grid and wet reflection ways are bit-for-bit identical',
  )
  // Every mirrored lamp keeps identical reach + mirrored weight; unmirrored lamps keep identical floor(reach*16).
  const first=48*48*2+1
  const ways=refLamps.picture.image.data!.slice(48*48*2*4,gridAndWays)
  const mirroredIds=new Set<number>()
  for(const packed of ways){
    const a=packed%1024,b=Math.floor(packed/1024)
    if(a<1023)mirroredIds.add(a)
    if(b<1023)mirroredIds.add(b)
  }
  assert.ok(mirroredIds.size>0)
  for(const id of mirroredIds){
    const o=(first*256+id*2)*4
    assert.deepEqual(
      Array.from(refLamps.picture.image.data!.slice(o,o+8)),
      Array.from(expected.picture.image.data!.slice(o,o+8)),
      'mirrored lamp '+id+' matches bit-for-bit',
    )
  }
  assert.equal(mirrors(0,160),false)
  assert.equal(mirrors(0,40,0),false)
  assert.equal(mirrors(0,40,Math.PI),true)
  ref.dispose()
})

test('on Ultra a street lamp throws wings along its street, and leaves the third floor and the middle between two posts dark',()=>{
  // Posts of a side street of Helsinki, 8 m high. The road is measured 4 m to the side of them.
  const high=15*.525,[reach,watt]=softPool(15*streetPool.reach,1),way=wayOf(0,1)
  /** What a lamp at x 0, z 0 gives to a surface at a place, with its street along z. */
  const at=([x,y,z]:number[],n:number[])=>{
    const d=x*x+(high-y)**2+z*z,left=1-d/(reach*reach),l=[-x,high-y,-z].map(v=>v/Math.sqrt(d)),facing=l[0]*n[0]+l[1]*n[1]+l[2]*n[2]
    return left<=0||facing<=0?0:watt*facing*valueOf(lanternLight(vec3(l[0],l[1],l[2]),float(d),float(left),float(way)))[0]
  }
  const row=(light:(z:number)=>number,apart:number)=>Array.from({length:apart+1},(_,z)=>[-3,-2,-1,0,1,2,3,4].reduce((sum,n)=>sum+light(z-n*apart),0))
  const ground=[0,1,0],below=at([.01,0,0],ground)
  for(const apart of [25,31,35]){
    const all=row(z=>at([4,0,z],ground),apart),least=Math.min(...all)/Math.max(...all)
    assert.ok(least<.45&&least>.08,`${apart} m apart: ${least} of the light by a post is left between two`)
    assert.ok(Math.max(...all)<=below*1.1,'and no place is brighter than right below')
  }
  assert.ok(at([0,0,20],ground)>2.2*at([20,0,0],ground),'the light lies along the street')
  // A house front 6 m beside the lamp.
  const wall=(y:number)=>at([6,y,0],[-1,0,0])
  assert.ok(wall(2)>.3*below,'the wall beside a lamp is bright at the height of a door')
  assert.ok(wall(6.5)<.15*wall(2),`${wall(6.5)/wall(2)} just below the lamp`)
  for(const y of [8,10,14])assert.equal(wall(y),0,`no light goes up the wall to ${y} m`)
  // The map of far streets has the same lamp, seen from no side in particular.
  for(const far of [2,6,10,15]){
    const d=high*high+far*far,up=high/Math.sqrt(d),left=1-d/(reach*reach),unsure=valueOf(lanternLight(vec3(Math.sqrt(1-up*up),up,0),float(d),float(left),float(wayOf(0,0))))[0]
    assert.ok(Math.abs(unsure-lantern(up,.5)*LEVEL/(d+NEAR)*POWER*(1-(1-left)**2)**2)<1e-4)
    const scale=softPool(15*streetPool.reach,streetPool.power*1.52*2)[1]
    assert.ok(Math.abs(road(high,far,15)/(unsure*up*scale)-1)<1e-3,`the road ${far} m away`)
  }
  assert.equal(road(high,40,15),0)
  assert.ok(softPool(12*streetPool.reach,70)[1]<70*.5,'a small lamp stays a small lamp')
})

test('the shadows under the lamps fit into one shader and leave a street without lamps alone',async()=>{
  const {display,shaders}=await makeDisplay(),raw=passPicture(),range=passPicture(),lit=passPicture()
  for(const target of [raw,range,lit])target.setSize(320,180)
  const drawn:number[]=[],eye=new T.Vector3(0,2,0),posts=Array.from({length:12},(_,k)=>[k*9-50,8,5,30,90,70,40,-1.5] as const)
  const casters={changed:0,all:()=>[],complete:()=>true,due:()=>false,draw:(_map:unknown,{position}:T.Camera)=>{drawn.push(position.x)},dispose(){}}
  const lamps=new Lamplight()
  lamps.begin(eye)
  lamps.end()
  const shade=createLampShade(display,createSpace(raw.texture,range.texture),skyUniforms(),opticsUniforms(),cinemaUniforms(),{light:(_p,_n,even)=>even},casters,lamps,pictureNode(raw.texture),()=>[],x=>x===4)
  const frame=(on=true)=>shade.update(eye,posts,.1,{people:[{id:1,x:1,y:0,z:2}],road:[{id:2,type:'car',x:5,y:0,z:0,yaw:1,d:5}]},on)
  for(let i=0;i<12;i++)frame()
  assert.equal(drawn.length,8,'each of the eight nearest is drawn once')
  assert.ok(!drawn.includes(4),'and none that hangs inside a house')
  assert.ok(shade.slots.some(slot=>slot.much.value===1&&slot.boxes.value===2),'the car and the person stand before it')
  shaders.length=0
  shade.draw(lit)
  await new Promise(done=>setTimeout(done,50))
  shade.draw(lit)
  const code=shaders.find(text=>text.includes('texture_depth_2d'))
  assert.ok(code,'the pass has a shader')
  const pictures=code.match(/var\s+\w+\s*:\s*texture_\w+/g)!
  assert.ok(pictures.length<=16,`${pictures.length} pictures, and a shader may have 16`)
  frame(false)
  assert.ok(shade.slots.every(slot=>slot.much.value===0))
  shade.dispose()
})

test('a street lamp finds the way of its street by the lamps around it',()=>{
  for(const angle of [0,.4,1.3,2.6]){
    const u=Math.sin(angle),v=Math.cos(angle),row=[-60,-30,0,30,60].map(k=>[100+u*k,8,50+v*k] as const),{turn,sure}=streetOf(100,50,row)
    assert.ok(Math.abs(Math.sin(turn-angle))<1e-6&&sure>.99,`${turn} for ${angle}`)
    const own=-wayOf(turn,sure)-1
    assert.ok(Math.abs(Math.sin(Math.floor(own)*Math.PI/64-angle))<.03&&own%1<.95,'and it fits into one number')
  }
  assert.equal(streetOf(0,0,[[0,8,0]]).sure,0,'one alone has no street')
  assert.ok(streetOf(0,0,[[30,8,0],[-30,8,0],[0,8,30],[0,8,-30]]).sure<.01,'nor has one on a square')
})

test('temporal edges read the last frame and discard it on reset or resize',async()=>{
  const {createHistory}=await import('../web/render/optics/history.js')
  const {display,shaders}=await makeDisplay()
  const raw=passPicture(),range=passPicture(),space=createSpace(raw.texture,range.texture)
  const history=createHistory(raw.texture,space,cinemaUniforms(),{depth:pictureNode(range.texture),metres:pair(),reversed:true})
  history.resize(64,64)
  const frame=()=>{
    display.beginFrame()
    history.draw(display,true)
    return space.image.value
  }
  const first=frame(),second=frame()
  assert.notEqual(first,raw.texture)
  assert.notEqual(first,second)
  assert.equal(first,frame())
  assert.ok(shaders.some(text=>text.includes('clamp(')&&text.includes('0.025')))
  history.reset()
  assert.equal(space.image.value,raw.texture)
  frame()
  history.resize(32,32)
  assert.equal(space.image.value,raw.texture)
  display.setRenderTarget(null)
  history.dispose()
  raw.dispose()
  range.dispose()
  display.dispose()
})

test('Ultra puts its picture together from smaller ones and starts anew after a reset',async()=>{
  const {createHistory}=await import('../web/render/optics/history.js')
  const {display,shaders}=await makeDisplay()
  const raw=passPicture(),range=passPicture(),space=createSpace(raw.texture,range.texture)
  const history=createHistory(raw.texture,space,cinemaUniforms(),{depth:pictureNode(range.texture),metres:pair(),reversed:true})
  history.resize(96,64,{x:64,y:43})
  const frame=()=>{
    display.beginFrame()
    history.gather(display,true,raw.texture,new T.Vector2(96,64))
    return history.picture as T.Texture&{image:{width:number}}
  }
  const first=frame(),second=frame()
  assert.notEqual(first,second)
  assert.equal(first,frame())
  assert.equal(first.image.width,96)
  // The four samples of a point and of the four at its corners.
  assert.ok(shaders.some(text=>text.split('textureLoad(').length===21))
  history.reset()
  assert.equal(history.picture,raw.texture)
  display.setRenderTarget(null)
  history.dispose()
  raw.dispose()
  range.dispose()
  display.dispose()
})

test('the shaken lens shows each point the place that the rebuilt picture expects',async()=>{
  const {createHistory}=await import('../web/render/optics/history.js')
  const {besideAt,STEPS}=await import('../web/render/optics/rebuild.js')
  const raw=passPicture(),space=createSpace(raw.texture,raw.texture)
  const history=createHistory(raw.texture,space,cinemaUniforms(),{depth:pictureNode(raw.texture),metres:pair(),reversed:true})
  const camera=new T.PerspectiveCamera(60,1.5,.1,100),w=60,h=40,plain=camera.projectionMatrix.clone(),back=camera.projectionMatrixInverse.clone()
  const at=(v:T.Vector3)=>{const q=v.clone().applyMatrix4(camera.projectionMatrix);return [(q.x+1)/2*w,(1-q.y)/2*h]}
  const point=new T.Vector3(1.3,-.7,-6),[x,y]=at(point),sum=[0,0]
  for(let i=0;i<STEPS;i++){
    const [dx,dy]=besideAt(i)
    history.shake(camera,w,h)
    const [u,v]=at(point)
    // What lies `beside` the middle of a point is drawn in its middle.
    assert.ok(Math.abs(u-(x-dx))<1e-9&&Math.abs(v-(y-dy))<1e-9)
    history.straight(camera)
    assert.ok(camera.projectionMatrix.equals(plain))
    assert.ok(Math.max(...camera.projectionMatrixInverse.elements.map((e,k)=>Math.abs(e-back.elements[k])))<1e-9)
    assert.ok(Math.abs(dx)<=.5&&Math.abs(dy)<=.5)
    sum[0]+=dx
    sum[1]+=dy
  }
  assert.ok(Math.abs(sum[0]/STEPS)<.04&&Math.abs(sum[1]/STEPS)<.04)
  history.dispose()
  raw.dispose()
})

test('ordinary finishes read one roughness level of the sky and keep the street light for diffuse shade',async()=>{
  const {display,shaders}=await makeDisplay()
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(),target=passPicture()
  const {sky,grains}=fakeSky(),panorama=skyLight(display,sky,grains)
  scene.environmentNode=panorama.environment
  scene.add(new T.HemisphereLight(),new T.Mesh(new T.BoxGeometry(),new MeshStandardNodeMaterial()))
  eye.position.z=4
  display.beginFrame()
  display.setRenderTarget(target)
  panorama.update()
  assert.equal(display.getRenderTarget(),target)
  display.render(scene,eye)
  const surface=shaders.find(text=>text.includes('Roughness'))
  assert.ok(surface)
  // Three also reads the two-channel DFG lookup at level zero.
  const reads=surface.split('\n').filter(line=>line.includes('textureSampleLevel('))
  assert.equal(reads.length,2)
  assert.ok(reads.some(line=>/,\s*0\.0\s*\)\.xy/.test(line)))
  assert.ok(reads.some(line=>line.includes('Roughness')))
  display.setRenderTarget(null)
  panorama.dispose()
  target.dispose()
  display.dispose()
})

test('each passing section contributes its own displacement only across consecutive frames',async()=>{
  const {carMotion}=await import('../web/render/optics/velocity.js')
  const {update,count,rows}=carMotion(),camera=new T.PerspectiveCamera()
  const group=new T.Group(),entry={uid:'a'},train={sections:[{group,length:8}],halfWidth:1.22}
  const cars=[{train,entry,dist:25}]
  group.position.z=-5
  for(const hz of [15,60]){
    update(camera,cars,0)
    assert.equal(count.value,0)
    group.position.x+=12/hz
    update(camera,cars,1/hz)
    assert.equal(count.value,1)
    assert.ok(Math.abs(rows[3].x*hz+12)<1e-6)
    entry.uid+='a'
    group.position.x+=.1
    update(camera,cars,1/hz)
    assert.equal(count.value,0)
    update(camera,[],1/hz)
    group.position.x+=.1
    update(camera,cars,1/hz)
    assert.equal(count.value,0)
  }
})

test('the far end of a body that turns is found where it was',async()=>{
  const {carMotion}=await import('../web/render/optics/velocity.js')
  const {update,count,rows}=carMotion(),camera=new T.PerspectiveCamera()
  camera.position.set(3,2,4)
  camera.rotation.set(-.1,.7,0,'YXZ')
  camera.updateMatrixWorld()
  const group=new T.Group(),train={sections:[{group,length:14}],halfWidth:1.22},tail=new T.Vector3(.9,1.5,6.5)
  group.position.set(1,0,-3)
  group.updateMatrixWorld()
  update(camera,[],1/60,[],train)
  assert.equal(count.value,0)
  const before=group.localToWorld(tail.clone()).applyMatrix4(camera.matrixWorldInverse)
  group.position.x+=.12
  group.rotation.set(.0008,.006,0)
  group.updateMatrixWorld()
  update(camera,[],1/60,[],train)
  assert.equal(count.value,1)
  const now=group.localToWorld(tail.clone()).applyMatrix4(camera.matrixWorldInverse)
  const [at,,,moved,turned]=rows.map(({x,y,z})=>new T.Vector3(x,y,z)),q=now.clone().sub(at)
  assert.ok(now.clone().add(moved).distanceTo(before)>.03)
  assert.ok(now.clone().add(moved).add(turned.cross(q)).distanceTo(before)<2e-4)
})

test('road motion tracks each passing body across changes of order and drops stale poses',async()=>{
  const {carMotion}=await import('../web/render/optics/velocity.js')
  const {update,count,rows}=carMotion(),camera=new T.PerspectiveCamera()
  const car={id:1,type:'car' as const,x:0,y:0,z:-5,yaw:Math.PI/2,d:25}
  const parked={...car,id:2,x:3},cycle={...car,id:3,type:undefined}
  for(const hz of [15,60]){
    update(camera,[],0,[car,parked,cycle])
    assert.equal(count.value,0)
    const next={...car,x:12/hz}
    update(camera,[],1/hz,[parked,next,{...cycle,x:1/hz}])
    assert.equal(count.value,1)
    assert.ok(Math.abs(rows[3].x*hz+12)<1e-6)
    assert.ok(Math.abs(rows[1].x-1)<1e-6)
    update(camera,[],1/hz,[])
    update(camera,[],1/hz,[car])
    assert.equal(count.value,0)
    update(camera,[],1/hz,[{...car,x:10}])
    assert.equal(count.value,0)
  }
})

test('the street in the coat of a vehicle has a past of its own, and people and bicycles have none',async()=>{
  const {carMotion,WIDE}=await import('../web/render/optics/velocity.js')
  const {update,count,rows,passed}=carMotion(),camera=new T.PerspectiveCamera(),group=new T.Group()
  const tram=[{train:{sections:[{group,length:8}],halfWidth:1.2},entry:{uid:'a'},dist:25}],place={y:0,z:-8,yaw:0,d:64}
  const widths=(cars:typeof tram,users:RoadBody[],people:Passer[])=>{
    const at=(x:number)=>{group.position.set(x,0,-8);return [users.map(a=>({...a,x})),people.map(a=>({...a,x}))] as const}
    for(const [i,x] of [0,.1].entries()){const [u,p]=at(x);update(camera,cars,i/60,u,undefined,p)}
    return Array.from({length:count.value},(_,i)=>rows[i*5+1].w)
  }
  const kinds=['car','van','bus','lorry','artic'] as const
  const wide=[...widths(tram,[],[]),...kinds.flatMap(type=>widths([],[{...place,id:1,type,x:0}],[]))]
  const slight=widths([],[],[{id:1,x:0,y:0,z:-8},{id:2,x:0,y:0,z:-8,pose:'cycle'}])
  assert.equal(wide.length,7)
  assert.equal(slight.length,2)
  assert.ok(wide.every(w=>w>=WIDE),`${wide}`)
  assert.ok(slight.every(w=>w<WIDE),`${slight}`)
  // The shader tells them apart by the same width.
  const material=new MeshBasicNodeMaterial()
  material.outputNode=Fn(()=>vec4(passed(positionWorld).w))()
  assert.match(fragmentOf(new T.Mesh(new T.BoxGeometry(),material)),new RegExp(`step\\( ${WIDE}`))
})

test('cars of the real traffic have a past, though their rows are filled again for each picture',async()=>{
  const [{carMotion},{Flow},{build},{createFleet}]=await Promise.all([import('../web/render/optics/velocity.js'),
    import('../web/life/traffic/flow/index.js'),import('../web/life/traffic/flow/net.js'),import('../web/life/traffic/flow/fleet.js')])
  const road=(p:number[])=>({p,rank:4,speed:13,daily:9000,oneway:false,forward:1,back:1,bridge:false,ring:false})
  const flow=new Flow(build([road([-1500,0,0,0,1500,0]),road([0,-1500,0,0,0,1500])],[-1500,-1500,1500,1500]),
    {surface:()=>({y:10}),deck:()=>undefined,relief:()=>10,paving:()=>7})
  const {update,count,rows}=carMotion(),camera=new T.PerspectiveCamera(70,1.6,.1,2000),at=17.5*3600,fleet=createFleet()
  camera.position.set(80,60,1)
  camera.lookAt(80,0,0)
  camera.updateMatrixWorld()
  const was=new Map<number,number[]>()
  let met=0
  for(let i=0;i<1200;i++){
    flow.advance(at+i/60,80,1)
    const cars=flow.visible(at+i/60,80,1)
    fleet.reset(at+i/60)
    for(const a of cars)fleet.add(a,camera.position,0)
    update(camera,[],i?1/60:0,cars)
    const moves=cars.filter(a=>was.has(a.id)&&Math.abs(a.x-80)<35&&Math.abs(a.z)<20&&Math.hypot(a.x-was.get(a.id)![0],a.z-was.get(a.id)![1])>.01)
    // Not one of them may be missing, and each goes back to where it was drawn.
    assert.ok(count.value>=moves.length,`${count.value} of ${moves.length} in picture ${i}`)
    for(const a of moves){
      const [x,z]=was.get(a.id)!,step=Math.hypot(a.x-x,a.z-z)
      assert.ok(Array.from({length:count.value},(_,n)=>Math.hypot(rows[n*5+3].x,rows[n*5+3].y,rows[n*5+3].z)).some(l=>Math.abs(l-step)<.02))
    }
    met+=moves.length
    was.clear()
    for(const a of cars)was.set(a.id,[a.x,a.z])
  }
  assert.ok(met>300,`${met}`)
})

test('mirrors, roofs, wheels and a bent tractor lie inside the box that moves them',async()=>{
  const [{parts,PIN},{coachworks,coachwork},heavy,hitch]=await Promise.all([import('../web/render/optics/velocity.js'),
    import('../web/vehicles/cars/coachwork.js'),import('../web/vehicles/cars/heavy.js'),import('../web/life/traffic/hitch.js')])
  assert.equal(PIN,hitch.PIN)
  const bodies=[...coachworks.map(s=>[coachwork(s,true),parts.car[0]] as const),[heavy.van(),parts.van[0]],[heavy.bus(),parts.bus[0]],
    [heavy.lorry(),parts.lorry[0]],[heavy.trailer(),parts.artic[0]],[heavy.tractor(PIN),parts.artic[1]]] as const
  for(const [shape,[half,width,top,ahead]] of bodies){
    shape.computeBoundingBox()
    const {min,max}=shape.boundingBox!
    assert.ok(max.x<width&&-min.x<width&&max.y<top&&max.z<half-ahead&&-min.z<half+ahead,JSON.stringify([min,max,half,width,top,ahead]))
  }
})

test('what lies beside the picture takes no place, and traffic leaves room for people',async()=>{
  const {carMotion}=await import('../web/render/optics/velocity.js')
  const {update,count}=carMotion(),camera=new T.PerspectiveCamera(50,1.6,.1,1000)
  const car=(id:number,x:number,z:number)=>({id,type:'car' as const,x,y:0,z,yaw:0,d:x*x+z*z})
  const seen=(cars:ReturnType<typeof car>[],people:{id:number;x:number;y:number;z:number}[]=[])=>{
    update(camera,[],1/60,cars,undefined,people)
    update(camera,[],1/60,cars.map(a=>({...a,z:a.z-.1})),undefined,people.map(a=>({...a,x:a.x+.02})))
    return count.value
  }
  assert.equal(seen([car(1,30,-10),car(2,0,10),car(3,0,-10)]),1)
  // Its middle is outside, but not all of it.
  assert.equal(seen([car(4,8.2,-10)]),1)
  assert.equal(seen(Array.from({length:40},(_,i)=>car(10+i,0,-10-i)),[{id:1,x:0,y:0,z:-5}]),25)
})

test('whoever walks close by keeps their past, but not those far off, standing or on board',async()=>{
  const {carMotion}=await import('../web/render/optics/velocity.js')
  const {update,count,rows}=carMotion(),camera=new T.PerspectiveCamera()
  const people=(step:number)=>[{id:1,x:9,y:0,z:-9},{id:2,x:step,y:0,z:-6,pose:'cycle'},{id:3,x:0,y:0,z:-3-step},{id:4,x:step,y:0,z:-30},{id:5,x:step,y:0,z:-4,aboard:true}]
  const see=(step:number,dt=1/60)=>{update(camera,[],dt,[],undefined,people(step));return count.value}
  assert.equal(see(0),0)
  assert.equal(see(.05),2)
  // The nearest comes first, and each looks where they go.
  assert.deepEqual([rows[3].z,rows[8].x].map(v=>Math.round(v*1000)/1000),[.05,-.05])
  assert.ok(Math.abs(Math.abs(rows[1].z)-1)<1e-6&&Math.abs(Math.abs(rows[6].x)-1)<1e-6&&rows[5].w>rows[0].w)
  update(camera,[],1/60,[],undefined,[])
  assert.equal(see(.1),0)
})
