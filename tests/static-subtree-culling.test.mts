import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BoxGeometry,
  DirectionalLight,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  PointLight,
  RenderTarget,
  Scene,
  Vector3,
  VSMShadowMap,
  type Object3D,
} from 'three'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {Display} from '../web/render/gpu/display.js'
import {lightMap} from '../web/render/gpu/passes.js'
import {createCasters} from '../web/render/optics/distance.js'
import {createShadows} from '../web/render/shadows.js'
import {spreadOut} from '../web/render/gpu/spread.js'
import {
  freezeStaticSubtree,
  isNoShadowSubtree,
  markNoShadowSubtree,
  markStaticLayer,
  staticBoundsOf,
  staticLayerOf,
  updateVisibleOnly,
} from '../web/render/gpu/still.js'

bePage()

async function makeDisplay(){
  const card=createCard()
  card.plug()
  const device=await (await navigator.gpu.requestAdapter())?.requestDevice()
  const display=new Display(card.canvas,device)
  await display.init()
  display.adjust(false)
  display.setSize(320,180,false)
  display.shadowMap.enabled=true
  return display
}

function recordDraws(display:Display){
  const main:string[]=[],shadow:string[]=[]
  const orig=display.renderObject.bind(display)
  display.renderObject=((object:Object3D,scene:Scene,...rest:unknown[])=>{
    if(object.name&&object.name!=='Output Color Transform')(scene.overrideMaterial?shadow:main).push(object.name)
    return (orig as (...args:unknown[])=>unknown)(object,scene,...rest)
  }) as typeof display.renderObject
  return {
    main,
    shadow,
    clear(){main.length=0;shadow.length=0},
    restore(){display.renderObject=orig},
  }
}

function buildCityScene(freeze:boolean){
  const scene=new Scene()
  const mat=new MeshLambertMaterial()
  const box=new BoxGeometry(2,2,2)

  // Four frozen static blocks placed in the four cardinal directions.
  const blocks:Group[]=[]
  const offsets:readonly [string,number,number,boolean][]=[
    ['north',0,-40,true],
    ['south',0,40,false],
    ['east',40,0,true],
    ['west',-40,0,false],
  ]
  for(const [label,x,z,casts] of offsets){
    const block=new Group()
    block.name='block-'+label
    block.position.set(x,0,z)
    const nested=new Group()
    nested.position.set(0,1,0)
    const a=new Mesh(box,mat)
    a.name=label+'-a'
    a.position.set(-2,0,0)
    a.castShadow=casts
    a.receiveShadow=true
    const b=new Mesh(box,mat)
    b.name=label+'-b'
    b.position.set(2,2,1)
    b.castShadow=false
    b.receiveShadow=true
    const inst=new InstancedMesh(box,mat,2)
    inst.name=label+'-inst'
    inst.setMatrixAt(0,new Matrix4().makeTranslation(0,0,-3))
    inst.setMatrixAt(1,new Matrix4().makeTranslation(0,3,3))
    inst.instanceMatrix.needsUpdate=true
    inst.castShadow=casts
    inst.receiveShadow=true
    nested.add(a,b)
    block.add(nested,inst)
    scene.add(block)
    if(freeze)freezeStaticSubtree(block)
    blocks.push(block)
  }

  // Frozen group with a frustumCulled=false descendant must never be culled as a unit.
  const unculledGroup=new Group()
  unculledGroup.name='unculled-group'
  unculledGroup.position.set(0,0,120)
  const alwaysDrawn=new Mesh(box,mat)
  alwaysDrawn.name='always-drawn'
  alwaysDrawn.frustumCulled=false
  const companion=new Mesh(box,mat)
  companion.name='unculled-companion'
  unculledGroup.add(alwaysDrawn,companion)
  scene.add(unculledGroup)
  if(freeze)freezeStaticSubtree(unculledGroup)

  // Frozen group containing a light must not get a culling sphere or no-shadow mark.
  const lampGroup=new Group()
  lampGroup.name='lamp-group'
  lampGroup.position.set(0,0,90)
  const lampMesh=new Mesh(box,mat)
  lampMesh.name='lamp-mesh'
  const light=new PointLight(0xffffff,1,20)
  lampGroup.add(lampMesh,light)
  scene.add(lampGroup)
  if(freeze)freezeStaticSubtree(lampGroup)

  // Single leaf mesh (no children) relies on Three's own mesh culling.
  const leaf=new Mesh(box,mat)
  leaf.name='solo-leaf'
  leaf.position.set(0,0,-25)
  leaf.castShadow=true
  scene.add(leaf)
  if(freeze)freezeStaticSubtree(leaf)

  return {scene,blocks,unculledGroup,lampGroup,leaf}
}

test('frozen static subtree frustum culling draws the exact same meshes as an unfrozen scene while skipping off-screen children',async()=>{
  const display=await makeDisplay()
  const frozen=buildCityScene(true)
  const stock=buildCityScene(false)

  assert.ok(staticBoundsOf(frozen.blocks[0]),'multi-child frozen group caches a world bounding sphere')
  assert.equal(staticBoundsOf(frozen.unculledGroup),undefined,'group with frustumCulled=false child is not sphere-culled')
  assert.equal(staticBoundsOf(frozen.lampGroup),undefined,'group containing a Light is not sphere-culled')
  assert.equal(isNoShadowSubtree(frozen.lampGroup),false,'group containing a Light is not marked no-shadow')
  assert.equal(staticBoundsOf(frozen.leaf),undefined,'single leaf mesh skips container sphere cache')
  assert.equal(isNoShadowSubtree(frozen.blocks[0]),false,'block with casting child is not marked no-shadow')
  assert.equal(isNoShadowSubtree(frozen.blocks[1]),true,'block with no casting children is marked no-shadow')

  // Spy on frustum checks for children of the south block (+z = 40, behind camera when looking -z).
  let southChildTests=0
  frozen.blocks[1].traverse(o=>{
    if(o instanceof Mesh){
      const check=o.intersectsFrustum.bind(o)
      o.intersectsFrustum=frustum=>{
        southChildTests++
        return check(frustum)
      }
    }
  })

  const cam=new PerspectiveCamera(55,16/9,.5,200)
  const draws=recordDraws(display)
  const targets:readonly [number,number,number][]=[
    [0,0,-40],
    [40,0,0],
    [0,0,40],
    [-40,0,0],
    [25,5,-25],
    [-25,-3,25],
  ]

  try{
    for(const [tx,ty,tz] of targets){
      cam.position.set(0,2,0)
      cam.lookAt(tx,ty,tz)
      cam.updateMatrixWorld(true)

      draws.clear()
      display.beginFrame()
      display.render(frozen.scene,cam)
      const frozenMain=[...draws.main]

      draws.clear()
      display.beginFrame()
      display.render(stock.scene,cam)
      const stockMain=[...draws.main]

      assert.deepEqual(frozenMain,stockMain,`identical draw list looking at (${tx},${ty},${tz})`)
    }

    // Looking strictly north (-z): the south block at +z=40 is fully behind the camera and must not test its children.
    southChildTests=0
    cam.position.set(0,2,0)
    cam.lookAt(0,0,-40)
    cam.updateMatrixWorld(true)
    display.beginFrame()
    display.render(frozen.scene,cam)
    assert.equal(southChildTests,0,'off-screen frozen block skips child frustum tests completely')

    // Setting frustumCulled=false on the container itself (as shader precompile does) bypasses container culling.
    frozen.blocks[1].frustumCulled=false
    display.beginFrame()
    display.render(frozen.scene,cam)
    frozen.blocks[1].frustumCulled=true
    assert.ok(southChildTests>0,'container with frustumCulled=false descends into its children')
  }finally{
    draws.restore()
  }
})

test('PCF shadow pass skips no-shadow static branches with zero child visits while keeping mixed casters and VSM receivers',async()=>{
  const display=await makeDisplay()
  const cam=new PerspectiveCamera(55,16/9,.5,200)
  cam.position.set(0,6,20)
  cam.lookAt(0,0,0)

  const makeShadowScene=(freeze:boolean)=>{
    const scene=new Scene()
    const sun=new DirectionalLight(0xffffff,2)
    sun.position.set(10,20,10)
    sun.castShadow=true
    sun.shadow.mapSize.set(256,256)
    const mat=new MeshLambertMaterial()
    const box=new BoxGeometry(2,2,2)

    // Marked no-shadow container (like terrain, railLayer, horizon.root).
    const terrain=new Group()
    terrain.name='terrain'
    const fieldA=new Mesh(box,mat)
    fieldA.name='field-a'
    fieldA.receiveShadow=true
    const fieldB=new Mesh(box,mat)
    fieldB.name='field-b'
    fieldB.position.x=3
    fieldB.receiveShadow=true
    terrain.add(fieldA,fieldB)
    if(freeze){
      freezeStaticSubtree(terrain)
      markNoShadowSubtree(terrain)
    }

    // Frozen non-casting static group (like level-1 flora tile).
    const flora=new Group()
    flora.name='flora-mid'
    const canopyA=new Mesh(box,mat)
    canopyA.name='canopy-a'
    canopyA.position.x=-3
    const canopyB=new Mesh(box,mat)
    canopyB.name='canopy-b'
    canopyB.position.x=-6
    flora.add(canopyA,canopyB)
    if(freeze)freezeStaticSubtree(flora)

    // Mixed container (like wireLayer: non-casting wires + shadow-casting traction poles).
    const overhead=new Group()
    overhead.name='overhead'
    const wire=new Mesh(box,mat)
    wire.name='contact-wire'
    wire.castShadow=false
    wire.position.set(0,4,0)
    const pole=new Mesh(box,mat)
    pole.name='traction-pole'
    pole.castShadow=true
    pole.receiveShadow=true
    pole.position.set(2,2,0)
    overhead.add(wire,pole)
    if(freeze)freezeStaticSubtree(overhead)

    scene.add(sun,terrain,flora,overhead)
    return {scene,sun,terrain,flora,overhead,fieldA,fieldB,canopyA,canopyB,wire,pole}
  }

  const frozen=makeShadowScene(true)
  const stock=makeShadowScene(false)
  const shadowsFrozen=createShadows(display,frozen.sun)
  const shadowsStock=createShadows(display,stock.sun)

  let skippedBranchTests=0
  for(const mesh of [frozen.fieldA,frozen.fieldB,frozen.canopyA,frozen.canopyB]){
    const check=mesh.intersectsFrustum.bind(mesh)
    mesh.intersectsFrustum=frustum=>{
      skippedBranchTests++
      return check(frustum)
    }
  }

  const draws=recordDraws(display)
  try{
    draws.clear()
    display.beginFrame()
    display.render(frozen.scene,cam)
    const frozenMain=[...draws.main],frozenShadow=[...draws.shadow]

    // Each of the 4 non-casting meshes should be frustum-tested once (main pass), never in the PCF shadow pass.
    assert.equal(skippedBranchTests,4,'PCF shadow pass skips terrain and non-casting frozen branches before testing children')

    draws.clear()
    display.beginFrame()
    display.render(stock.scene,cam)
    assert.deepEqual(frozenMain,draws.main,'main pass draw list matches unfrozen baseline')
    assert.deepEqual(frozenShadow,draws.shadow,'PCF shadow pass draw list matches unfrozen baseline (poles still cast)')
    assert.ok(frozenShadow.includes('traction-pole'),'traction pole inside mixed container still casts shadow')
    assert.ok(!frozenShadow.includes('contact-wire'),'non-casting wire is still omitted from PCF shadow pass')

    // VSM shadow pass must still draw non-casting receiveShadow meshes even inside markNoShadowSubtree containers.
    display.shadowMap.type=VSMShadowMap
    shadowsFrozen.refresh()
    shadowsStock.refresh()
    draws.clear()
    display.beginFrame()
    display.render(frozen.scene,cam)
    const frozenVsm=[...draws.shadow]

    draws.clear()
    display.beginFrame()
    display.render(stock.scene,cam)
    assert.deepEqual(frozenVsm,draws.shadow,'VSM shadow pass matches unfrozen baseline')
    assert.ok(frozenVsm.includes('field-a'),'VSM shadow pass keeps receiveShadow mesh inside marked no-shadow terrain')
  }finally{
    draws.restore()
  }
})

test('createCasters keeps non-casting houses and roofs inside frozen subtrees',async()=>{
  const display=await makeDisplay()
  const eye=new OrthographicCamera(-20,20,20,-20,1,100)
  eye.position.set(0,30,0)
  eye.lookAt(0,0,0)
  eye.updateMatrixWorld(true)

  const buildings=new Group(),bridges=new Group(),landmarks=new Group()
  const mat=new MeshLambertMaterial(),box=new BoxGeometry()
  const house=new Mesh(box,mat)
  house.name='tile-house'
  house.castShadow=false
  const roofGroup=new Group()
  const roof=new Mesh(box,mat)
  roof.name='station-roof'
  roof.castShadow=false
  roof.userData.roof=true
  roof.position.x=3
  const trim=new Mesh(box,mat)
  trim.name='station-trim'
  trim.castShadow=false
  trim.position.x=5
  roofGroup.add(roof,trim)
  buildings.add(house)
  landmarks.add(roofGroup)
  freezeStaticSubtree(roofGroup)
  assert.equal(isNoShadowSubtree(roofGroup),true,'non-casting roof group is marked no-shadow for PCF sun pass')

  const casters=createCasters(display,{
    layers:{buildings,bridges,landmarks},
    active:new Map([['0_0',{house}]]),
    palette:[],
  })
  const map=lightMap(display)
  map.setSize(64,64)
  const draws=recordDraws(display)
  try{
    display.beginFrame()
    casters.draw(map,eye,casters.all(),[])
    assert.ok(draws.shadow.includes('tile-house'),'non-casting tile house draws in rain cover pass')
    assert.ok(draws.shadow.includes('station-roof'),'userData.roof inside frozen no-shadow group draws in cover pass')
    assert.ok(!draws.shadow.includes('station-trim'),'unrelated non-caster stays excluded')
  }finally{
    draws.restore()
    casters.dispose()
    map.dispose()
  }
})

test('moving an ancestor of a frozen static subtree invalidates its cached bounds so it is never culled at its old place',async()=>{
  const display=await makeDisplay()
  const scene=new Scene(),carrier=new Group(),block=new Group()
  const mat=new MeshLambertMaterial(),box=new BoxGeometry(2,2,2)
  const a=new Mesh(box,mat),b=new Mesh(box,mat)
  a.name='moved-a';b.name='moved-b'
  b.position.x=2
  block.add(a,b)
  carrier.position.set(0,0,40)
  carrier.add(block)
  scene.matrixAutoUpdate=false
  updateVisibleOnly(scene)
  scene.add(carrier)
  freezeStaticSubtree(block)
  assert.ok(staticBoundsOf(block),'bounds are cached at initial position')

  const cam=new PerspectiveCamera(55,16/9,.5,200)
  cam.position.set(0,2,0)
  cam.lookAt(0,0,-40)
  cam.updateMatrixWorld(true)

  const draws=recordDraws(display)
  try{
    display.beginFrame()
    display.render(scene,cam)
    assert.deepEqual(draws.main,[],'block behind camera at +z=40 is culled')

    // Move ancestor into view at -z=20 without re-calling freezeStaticSubtree.
    carrier.position.set(0,0,-20)
    scene.updateMatrixWorld()
    assert.equal(staticBoundsOf(block),undefined,'moving an ancestor clears stale cached bounds')

    draws.clear()
    display.beginFrame()
    display.render(scene,cam)
    assert.deepEqual(draws.main,['moved-a','moved-b'],'moved block draws in its new position')
  }finally{
    draws.restore()
  }
})

test('marked static layer flat margin-cached visibility matches stock Three across camera moves, layer masks, dynamic shadows and structural edits',async()=>{
  const display=await makeDisplay()
  const mat=new MeshLambertMaterial(),box=new BoxGeometry(3,3,3)

  function build(indexed:boolean){
    const scene=new Scene(),layer=new Group()
    layer.name='buildings'
    scene.matrixAutoUpdate=false
    updateVisibleOnly(scene)
    scene.add(layer)
    if(indexed)markStaticLayer(layer)
    const meshes:Mesh[]=[],groups:Group[]=[]
    for(let gx=-2;gx<=2;gx++)for(let gz=-2;gz<=2;gz++){
      const tile=new Group()
      tile.name=`tile_${gx}_${gz}`
      tile.position.set(gx*140,0,gz*140)
      const m=new Mesh(box,mat)
      m.name=`house_${gx}_${gz}`
      m.position.set(5,1.5,-4)
      m.castShadow=(gx+gz)%2===0
      tile.add(m)
      layer.add(tile)
      if(indexed)freezeStaticSubtree(tile,{dynamicShadow:true})
      meshes.push(m)
      groups.push(tile)
    }
    // Dynamic child inside the same layer still updates and draws.
    const mover=new Mesh(box,mat)
    mover.name='dynamic-mover'
    mover.position.set(0,1.5,-30)
    layer.add(mover)
    // Unbounded mesh inside a frozen tile always stays visible.
    const sky=new Mesh(box,mat)
    sky.name='unbounded-tile'
    sky.position.set(0,1.5,400)
    sky.frustumCulled=false
    layer.add(sky)
    if(indexed)freezeStaticSubtree(sky)
    return {scene,layer,meshes,groups,mover}
  }

  const fast=build(true),stock=build(false)
  const cam=new PerspectiveCamera(55,16/9,.5,600)
  const draws=recordDraws(display)

  const poses:readonly [number,number,number,number,number,number][]=[
    [0,3,0,0,3,-100],
    // Small moves inside the 8 m / 0.06 rad camera margin (must reuse cache and stay identical).
    [2,3,-2,2,3,-102],
    [4,3,-4,4.5,3,-104],
    [-3,3,2,-2,3,-98],
    // Large jump and rotation outside the margin.
    [120,4,90,-100,4,-200],
    [-150,10,-80,150,0,150],
    [0,3,0,0,3,100],
  ]

  try{
    for(const [px,py,pz,tx,ty,tz] of poses){
      cam.position.set(px,py,pz)
      cam.lookAt(tx,ty,tz)
      cam.updateMatrixWorld(true)

      draws.clear()
      display.beginFrame()
      display.render(fast.scene,cam)
      const got=[...draws.main].sort()

      draws.clear()
      display.beginFrame()
      display.render(stock.scene,cam)
      const want=[...draws.main].sort()

      assert.deepEqual(got,want,`flat visibility matches stock at (${px},${pz})->(${tx},${tz})`)
    }

    // Hiding a mesh via layers.mask (as screen.ts does) or visible flag takes effect immediately inside a cached margin.
    cam.position.set(0,3,0)
    cam.lookAt(0,3,-100)
    cam.updateMatrixWorld(true)
    const targetIdx=fast.meshes.findIndex(m=>m.name==='house_0_-1')
    fast.meshes[targetIdx].layers.mask=0
    stock.meshes[targetIdx].layers.mask=0
    draws.clear()
    display.beginFrame()
    display.render(fast.scene,cam)
    const hiddenGot=[...draws.main].sort()
    draws.clear()
    display.beginFrame()
    display.render(stock.scene,cam)
    assert.deepEqual(hiddenGot,[...draws.main].sort(),'layers.mask=0 hides mesh immediately even on cache hit')
    assert.ok(!hiddenGot.includes('house_0_-1'))
    fast.meshes[targetIdx].layers.mask=1
    stock.meshes[targetIdx].layers.mask=1

    // Dynamic add/remove invalidates the static layer automatically.
    const addedFast=new Mesh(box,mat),addedStock=new Mesh(box,mat)
    addedFast.name=addedStock.name='fresh-tile'
    addedFast.position.set(0,1.5,-50)
    addedStock.position.set(0,1.5,-50)
    fast.layer.add(addedFast)
    freezeStaticSubtree(addedFast)
    stock.layer.add(addedStock)
    draws.clear()
    display.beginFrame()
    display.render(fast.scene,cam)
    const addedGot=[...draws.main].sort()
    draws.clear()
    display.beginFrame()
    display.render(stock.scene,cam)
    assert.deepEqual(addedGot,[...draws.main].sort(),'newly added frozen mesh appears immediately')
    assert.ok(addedGot.includes('fresh-tile'))

    // Dynamic shadow toggling works under withKeep.
    const shadowIdx=fast.meshes.findIndex(m=>m.name==='house_0_-1')
    fast.meshes[shadowIdx].castShadow=true
    stock.meshes[shadowIdx].castShadow=true
    const keep=(o:Object3D)=>o.castShadow
    draws.clear()
    display.beginFrame()
    display.withKeep(keep,()=>display.render(fast.scene,cam))
    const shadowGot=[...draws.main].sort()
    draws.clear()
    display.beginFrame()
    display.withKeep(keep,()=>display.render(stock.scene,cam))
    assert.deepEqual(shadowGot,[...draws.main].sort(),'withKeep shadow pass matches stock with dynamic castShadow')
    assert.ok(shadowGot.includes('house_0_-1'))

    // Moving dynamic child updates without walking frozen children.
    assert.equal(staticLayerOf(fast.layer)?.dynamic.length,1,'only the non-frozen child remains dynamic')
    fast.mover.position.set(10,1.5,-30)
    fast.scene.updateMatrixWorld()
    assert.equal(fast.mover.matrixWorld.elements[12],10,'dynamic child inside static layer updates its world matrix')

    // Adding a child asynchronously inside an already-frozen subtree (such as stop shelter adverts)
    // invalidates its frozen snapshot and draws the new child on the next frame.
    const tileIdx=fast.groups.findIndex(g=>g.name==='tile_0_-1')
    const lateFast=new Mesh(box,mat),lateStock=new Mesh(box,mat)
    lateFast.name=lateStock.name='late-advert'
    lateFast.position.set(2,1.5,-2)
    lateStock.position.set(2,1.5,-2)
    fast.groups[tileIdx].add(lateFast)
    stock.groups[tileIdx].add(lateStock)
    draws.clear()
    display.beginFrame()
    display.render(fast.scene,cam)
    const lateGot=[...draws.main].sort()
    draws.clear()
    display.beginFrame()
    display.render(stock.scene,cam)
    assert.deepEqual(lateGot,[...draws.main].sort(),'late child added inside frozen subtree draws identically to stock')
    assert.ok(lateGot.includes('late-advert'),'late child is drawn immediately')
  }finally{
    draws.restore()
  }
})

test('nested marked static layers keep spatial culling and no-shadow skipping inside a parent static layer',async()=>{
  const display=await makeDisplay()
  const mat=new MeshLambertMaterial(),box=new BoxGeometry(2,2,2)

  function build(indexed:boolean){
    const scene=new Scene(),outer=new Group(),inner=new Group()
    outer.name='bridges';inner.name='crossings'
    scene.matrixAutoUpdate=false
    updateVisibleOnly(scene)
    outer.add(inner)
    scene.add(outer)
    if(indexed){
      markStaticLayer(outer)
      markStaticLayer(inner)
      markNoShadowSubtree(inner)
    }
    const meshes:Mesh[]=[]
    for(const [label,z] of [['front',-40],['back',40]] as const){
      const m=new Mesh(box,mat)
      m.name='nested-'+label
      m.position.set(0,1,z)
      m.castShadow=false
      inner.add(m)
      if(indexed)freezeStaticSubtree(m)
      meshes.push(m)
    }
    return {scene,outer,inner,meshes}
  }

  const fast=build(true),stock=build(false)
  const cam=new PerspectiveCamera(55,16/9,.5,200)
  cam.position.set(0,2,0)
  cam.lookAt(0,0,-40)
  cam.updateMatrixWorld(true)

  let backTests=0
  const backMesh=fast.meshes[1]
  const origIntersects=backMesh.intersectsFrustum.bind(backMesh)
  backMesh.intersectsFrustum=f=>{backTests++;return origIntersects(f)}

  const draws=recordDraws(display)
  try{
    draws.clear()
    display.beginFrame()
    display.render(fast.scene,cam)
    const got=[...draws.main]

    draws.clear()
    display.beginFrame()
    display.render(stock.scene,cam)
    assert.deepEqual(got,draws.main,'nested static layer draw list matches stock')
    assert.deepEqual(got,['nested-front'])
    assert.equal(backTests,0,'nested static layer culls off-screen child via its own spatial index instead of super.project')

    // Nested markNoShadowSubtree is honoured under withKeep + skipBranch.
    let frontTests=0
    const frontMesh=fast.meshes[0]
    const origFront=frontMesh.intersectsFrustum.bind(frontMesh)
    frontMesh.intersectsFrustum=f=>{frontTests++;return origFront(f)}
    draws.clear()
    display.beginFrame()
    display.withKeep(o=>o.castShadow,()=>display.render(fast.scene,cam),isNoShadowSubtree)
    assert.deepEqual(draws.main,[])
    assert.equal(frontTests,0,'nested no-shadow static layer is skipped before testing children')
  }finally{
    draws.restore()
  }
})

test('a filter with a reach finds what the plain one finds and leaves the squares beyond alone',async()=>{
  const display=await makeDisplay(),scene=new Scene(),city=new Group(),mat=new MeshLambertMaterial(),box=new BoxGeometry(2,2,2),REACH=40
  markStaticLayer(city)
  scene.add(city)
  for(let i=0;i<14;i++)for(let k=0;k<14;k++){
    const house=new Group(),wall=new Mesh(box,mat),pane=new Mesh(box,mat)
    house.position.set((i-7)*23,0,(k-7)*23)
    wall.name=`wall ${i} ${k}`
    pane.name=`pane ${i} ${k}`
    pane.position.y=3
    house.add(wall,pane)
    city.add(house)
    freezeStaticSubtree(house)
  }
  // Outside the layer, frozen and not.
  for(const z of [-30,-90])for(const frozen of [true,false]){
    const stop=new Group(),pane=new Mesh(box,mat),post=new Mesh(box,mat)
    pane.name=`pane of a stop ${z} ${frozen}`
    post.name=`post ${z} ${frozen}`
    post.position.x=3
    stop.position.set(frozen?-4:4,1,z)
    stop.add(pane,post)
    scene.add(stop)
    if(frozen)freezeStaticSubtree(stop)
  }
  const cam=new PerspectiveCamera(70,16/9,.5,400),draws=recordDraws(display)
  let asked=0
  const near=(o:Object3D)=>{
    asked++
    return o.name.startsWith('pane')&&o.getWorldPosition(new Vector3()).distanceTo(cam.position)-Math.sqrt(3)<REACH
  }
  try{
    for(let turn=0;turn<8;turn++){
      cam.position.set(turn*9-30,2,turn*7-20)
      cam.rotation.y=turn*.8
      cam.updateMatrixWorld(true)
      const listed=(reach?:number)=>{
        draws.clear()
        asked=0
        display.beginFrame()
        display.withKeep(near,()=>display.render(scene,cam),undefined,reach)
        return {names:[...draws.main],asked}
      }
      const plain=listed(),short=listed(REACH)
      assert.ok(plain.names.length>0)
      assert.deepEqual(short.names,plain.names)
      assert.ok(short.asked<plain.asked)
    }
    draws.clear()
    display.beginFrame()
    display.render(scene,cam)
    assert.ok(draws.main.some(name=>name.startsWith('wall')),'the next picture has it all')
  }finally{
    draws.restore()
    display.dispose()
  }
})

test('a scene drawn again keeps its places for that picture only',async()=>{
  const display=await makeDisplay(),{scene,leaf}=buildCityScene(true),cam=new PerspectiveCamera(55,16/9,.5,200)
  updateVisibleOnly(scene)
  let looks=0
  const look=scene.updateMatrixWorld,within:boolean[]=[]
  const counted=scene.updateMatrixWorld=(force?:boolean)=>{looks++;look.call(scene,force)}
  scene.onBeforeRender=()=>{within.push(display.same)}
  try{
    display.render(scene,cam)
    assert.equal(looks,1)
    display.again(scene,()=>{
      display.render(scene,cam)
      assert.equal(looks,1)
      // As the sun's picture does.
      display.render(scene,cam)
      assert.equal(looks,2)
    })
    assert.equal(scene.updateMatrixWorld,counted)
    assert.throws(()=>{display.again(scene,()=>{throw new Error('lost')})},/lost/)
    assert.equal(scene.updateMatrixWorld,counted)
    assert.equal(display.same,false)
    assert.ok(leaf)
    display.render(scene,cam)
    assert.equal(looks,3)
    assert.deepEqual(within,[false,true,true,false])
  }finally{
    display.dispose()
  }
})

test('a narrow view leaves out a repeated shape once none of its copies is within',async()=>{
  const display=await makeDisplay(),scene=new Scene(),mat=new MeshLambertMaterial(),target=new RenderTarget(64,64),other=new RenderTarget(64,64)
  const crowd=(name:string,places:readonly [number,number,number,number][],marked=true)=>{
    const mesh=new InstancedMesh(new BoxGeometry(1,2,1).translate(0,1,0),mat,16)
    mesh.name=name
    mesh.count=places.length
    mesh.frustumCulled=false
    places.forEach(([x,y,z,size],i)=>{mesh.setMatrixAt(i,new Matrix4().makeRotationY(i).scale(new Vector3(size,size,size)).setPosition(x,y,z))})
    if(marked)spreadOut(mesh,1)
    scene.add(mesh)
    return mesh
  }
  const ahead=crowd('ahead',[[0,0,30,1],[2,0,-30,1]]),behind=crowd('behind',[[0,0,30,1],[4,0,60,1]])
  crowd('edge',[[0,0,30,1],[-7.8,0,-30,1]])
  crowd('tall behind',[[0,0,20,1],[0,-60,-30,60]])
  crowd('plain',[[0,0,30,1]],false)
  const cam=new PerspectiveCamera(22.5,1,.1,400),draws=recordDraws(display)
  cam.position.set(0,2,0)
  cam.updateMatrixWorld(true)
  const listed=(on:RenderTarget|null=target,least=.0001)=>{
    draws.clear()
    display.beginFrame()
    display.setRenderTarget(on)
    if(least)display.withLeast(least,()=>display.render(scene,cam))
    else display.render(scene,cam)
    display.setRenderTarget(null)
    return [...draws.main].sort()
  }
  const all=['ahead','behind','edge','plain','tall behind'],some=all.filter(name=>name!=='behind')
  try{
    assert.deepEqual(listed(),all,'drawn once, so that its shader is there')
    assert.deepEqual(listed(),some)
    assert.deepEqual(listed(other),all,'another kind of picture has shaders of its own')
    assert.deepEqual(listed(target,0),all,'the picture itself has them all')
    assert.deepEqual(listed(null),all)
    behind.setMatrixAt(1,new Matrix4().makeTranslation(1,0,-50))
    assert.deepEqual(listed(),all,'it comes into view in the same picture')
    behind.count=1
    assert.deepEqual(listed(),some)
    behind.material=new MeshLambertMaterial({color:'red'})
    assert.deepEqual(listed(),all,'another material needs a shader too')
    assert.deepEqual(listed(),some)
    behind.position.z=-90
    assert.deepEqual(listed(),all,'its owner moved it')
    ahead.count=0
  }finally{
    draws.restore()
    display.dispose()
  }
})
