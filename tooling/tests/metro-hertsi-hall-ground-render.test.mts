import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Mesh,MeshLambertMaterial,PerspectiveCamera,Raycaster,Vector2,Vector3,type Intersection} from 'three'
import {Ground,hydrate,localSurface,SIZE} from '../web/core/spatial.js'
import {easternAccessScene} from '../web/metro/east-access/scene.js'
import {eastMeshProbe} from '../web/metro/east-access/mesh-probe.js'
import {terrainKit} from '../web/view/terrain.js'
import {hertsiArtworkVisible,hertsiCHallGroundPrism as cPrism,hertsiCStairGroundPrism as aperture,hertsiHallGroundPrism as prism,hertsiHallTerrainFragment as fragment,
  hertsiHallTerrainHidden as hidden} from '../web/metro/hertsi/hall-ground-render.js'
import {HERTSI_BANKS,HERTSI_HALLS,HERTSI_LEVELS,HERTSI_PORTALS,hertsiLocal,hertsiWorld} from '../web/metro/hertsi/survey.js'
import type {Point} from '../web/metro/stations/frame.js'

const city=process.env.HERTSI_HALL_CITY
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
const bytes=(a:NodeJS.ArrayBufferView)=>sha(Buffer.from(a.buffer,a.byteOffset,a.byteLength))
const position=(u:number,v:number,y:number=HERTSI_LEVELS.hall):Point=>hertsiWorld([u,y,v])
const Aeye={x:4725.938118076294,z:-2783.159885475313}
const farEye={x:4690+275,z:-2760}
const cell=[24*SIZE,-15*SIZE,SIZE] as const

function stubCanvas(){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
  const fallback=()=>({addColorStop(){}})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({
    getContext:()=>new Proxy({}, {get:(_t,k)=>k==='createLinearGradient'||k==='createRadialGradient'?
      fallback:k==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):()=>{}})
  })}})
  return ()=>{if(previous)Object.defineProperty(globalThis,'document',previous)
    else Reflect.deleteProperty(globalThis,'document')}
}
function program(mat:MeshLambertMaterial){
  const s={uniforms:{},vertexShader:'#include <begin_vertex>',
    fragmentShader:'#include <color_fragment>\n#include <opaque_fragment>'}
  mat.onBeforeCompile(s as Parameters<MeshLambertMaterial['onBeforeCompile']>[0],undefined as never)
  return s.fragmentShader
}

test('upper A/B terrain cut follows the authored interior and the actual room cull, never public pavements or the C thresholds',()=>{
  const AB=HERTSI_HALLS.AB
  assert.ok(prism.start>AB.x1&&prism.end<AB.x2&&prism.left>AB.z1&&prism.right<AB.z2)
  assert.ok(hertsiArtworkVisible(Aeye.x,Aeye.z)&&!hertsiArtworkVisible(farEye.x,farEye.z))
  assert.ok(hidden(position(0,5,11.87),Aeye));assert.ok(!hidden(position(0,5,11.87),farEye))
  const gl=fragment(...cell)
  assert.match(gl,/cameraPosition\.xz/)
  assert.equal((gl.match(/discard;/g)??[]).length,3,'AB, C glazing, and the exact C stair only')
  assert.match(gl,/worldPos\.y>11\.750000000&&worldPos\.y<11\.910000000/)
  assert.match(gl,/if\(dot\(hertsiEye,hertsiEye\)<75625\.000000000&&worldPos\.y>11\.650000000&&worldPos\.y<11\.980000000/)
  for(const [x,z] of [[23,-15],[25,-15],[24,-16],[24,-14],[38,-25]])assert.equal(fragment(x*SIZE,z*SIZE,SIZE),'')
  assert.equal(fragment(NaN,cell[1],SIZE),'')
  assert.equal(fragment(cell[0],cell[1],SIZE/2),'')
  for(const p of [...Object.values(HERTSI_PORTALS).map(v=>v.position),
      [Aeye.x,11.85,Aeye.z] as Point,position(0,-10,11.72),position(12,9.43,11.91),
      position(0,10,11.90),position(21.15,0,11.88),position(-23,0,11.80),
      position(2,0,10.53),position(2,0,6.9),position(2,0,12.02)])
    assert.equal(hidden(p,Aeye),false,p.join(','))
})

test('the exact mounted Herttoniemi artwork owns the cut; a different atlas does not',()=>{
  const restore=stubCanvas()
  let withHertsi:ReturnType<typeof easternAccessScene>|undefined,without:ReturnType<typeof easternAccessScene>|undefined
  try{
    withHertsi=easternAccessScene('light',undefined,true,true)
    without=easternAccessScene('light')
    assert.equal(withHertsi.hertsiTerrainFragment,fragment)
    assert.equal(without.hertsiTerrainFragment,undefined)
    const owner=withHertsi.group.getObjectByName('Herttoniemi · architecture study')
    assert.ok(owner)
    withHertsi.visible({x:farEye.x,y:13.5,z:farEye.z})
    assert.equal(owner.visible,false)
    withHertsi.visible({x:Aeye.x,y:13.5,z:Aeye.z})
    assert.equal(owner.visible,true)
    assert.ok(withHertsi.walker('1000109'))
  }finally{withHertsi?.dispose();without?.dispose();restore()}
})

test('exact archived A/B grass and upper bank overlap are removed in the draw only; exterior, LOD and contacts are identical',
  {skip:!city},t=>{
  assert.ok(city)
  const f=(p:string)=>readFileSync(join(city,p)),j=(p:string)=>JSON.parse((p.endsWith('.rc')?gunzipSync(f(p)):f(p)).toString())
  const index=JSON.parse(f('../release.json').toString())
  assert.equal(sha(f('../release.json')),'94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7')
  for(const p of ['city.json','paths.rc','horizon.rc','tiles/24_-15.rc','tiles/24_-14.rc']){
    assert.equal(sha(f(p)),index[p],p)
  }
  assert.equal(index['tiles/24_-15.rc'],'fe618f568839479b8b34b690fa8551ed8136bf0d4e2a6b0f6ac407ffc477bd4f')
  const meta=j('city.json'),paths=j('paths.rc'),horizon=j('horizon.rc')
  const tile=hydrate(j('tiles/24_-15.rc')),neighbour=hydrate(j('tiles/24_-14.rc'))
  const ground=new Ground(meta,paths)
  ground.tiles.set(tile.key,tile);ground.tiles.set(neighbour.key,neighbour)
  const controls=[...Object.values(HERTSI_PORTALS).map(v=>v.position),
    [Aeye.x,11.85,Aeye.z] as Point,position(0,10,11.85),position(12,9.53,11.91)]
  const groundState=()=>({h:bytes(tile.h),ground:bytes(tile.ground),blocked:bytes(tile.blocked),
    probes:controls.map(([x,y,z])=>ground.surface(x,z,y))})
  const beforeState=groundState()
  assert.equal(beforeState.probes[4].y,11.85)

  let count=0,proud=0,range=[Infinity,-Infinity]
  for(let u=prism.start+.03;u<prism.end-.03;u+=.20)for(let v=prism.left+.03;v<prism.right-.03;v+=.20){
    const [x,,z]=position(u,v),p=localSurface(tile,x,z)
    if(p.id===0&&p.y>HERTSI_LEVELS.hall+.01){
      proud++
      assert.equal(hidden([x,p.y,z],Aeye),true,"green terrain remaining in hall "+[u,v,p.y])
    }
    range=[Math.min(range[0],p.y),Math.max(range[1],p.y)]
    count++
  }
  assert.ok(count>19_000&&proud>10_500,JSON.stringify({count,proud,range}))
  t.diagnostic(count+' exact 20cm terrain checks, '+proud+' grass samples >1cm above original art, all of those clipped; '+range.join(' to '))

  const defaultKit=terrainKit(meta,horizon,{u:{}}),finished=terrainKit(meta,horizon,{u:{}},undefined,'',fragment)
  const getFar=(kit:typeof finished)=>{
    kit.cull(Aeye.x,Aeye.z,950)
    const mesh=kit.distant.children.find(o=>o instanceof Mesh)
    assert.ok(mesh instanceof Mesh);return mesh.material.customProgramCacheKey()
  }
  assert.equal(getFar(finished),getFar(defaultKit))
  const draw=fragment(...cell)
  for(const lod of [0,1,2] as const){
    const stock=defaultKit.create(tile,lod),fixed=finished.create(tile,lod)
    assert.ok(stock instanceof Mesh&&fixed instanceof Mesh)
    assert.equal(bytes(stock.geometry.getAttribute('position').array),bytes(fixed.geometry.getAttribute('position').array))
    assert.equal(bytes(stock.geometry.index!.array),bytes(fixed.geometry.index!.array))
    assert.equal(program(fixed.material).replace(draw,''),program(stock.material))
    assert.equal(stock.receiveShadow,fixed.receiveShadow);assert.equal(stock.castShadow,fixed.castShadow)
    const outside=new Raycaster(new Vector3(Aeye.x,14,Aeye.z),new Vector3(0,-1,0),0,4)
    const hit=outside.intersectObject(fixed)[0]
    assert.ok(hit)
    assert.deepEqual(hit.point,outside.intersectObject(stock)[0].point)
    assert.equal(hidden(hit.point.toArray(),Aeye),false)
    stock.userData.dispose();fixed.userData.dispose()
  }
  const stock=defaultKit.create(neighbour,0),outside=finished.create(neighbour,0)
  assert.ok(stock instanceof Mesh&&outside instanceof Mesh)
  assert.equal(program(stock.material),program(outside.material))
  stock.userData.dispose();outside.userData.dispose()

  const restore=stubCanvas()
  try{for(const quality of ['high','light'] as const){
    let atlas:ReturnType<typeof easternAccessScene>|undefined
    try{
      atlas=easternAccessScene(quality,undefined,true,true)
      const group=atlas.group.getObjectByName('Herttoniemi · architecture study')
      assert.ok(group)
      const walk=atlas.walker('1000109')!
      const hitFloor=(p:Point)=>new Raycaster(new Vector3(...p),new Vector3(0,-1,0),0,8).intersectObject(group,true)[0]?.point.y
      for(const uv of [[0,6],[6,6],[10,7],[-12,5],[16,6],[-8,-5]]){
        const at=position(...uv as [number,number])
        assert.ok(Math.abs((walk.floor(at,at[0],at[2])??0)-HERTSI_LEVELS.hall)<.001)
        assert.ok(Math.abs((hitFloor(position(uv[0],uv[1],12.15))??0)-HERTSI_LEVELS.hall)<.001)
      }
      for(const b of HERTSI_BANKS.filter(b=>b.id!=='C'))for(const lane of b.lanes){
        const u=(b.upper+b.lower)/2,at=position(u,lane.z,12.05)
        const step=hitFloor(at)
        assert.ok(step!==undefined&&step>9&&step<9.6,JSON.stringify({bank:b.id,quality,step}))
        const stock=localSurface(tile,at[0],at[2])
        assert.ok(stock.y>step+1.75&&hidden([at[0],stock.y,at[2]],Aeye))
        assert.equal(hidden([at[0],step,at[2]],Aeye),false)
      }
    }finally{atlas?.dispose()}
  }}finally{restore()}
  assert.deepEqual(groundState(),beforeState)
})


// Exact C1 camera from the standard no-flag 1320x820 high-render walk of
// ebd7a076/47080dbc. Source frame SHA256 356cec45e9d116f2d172ccf8ebdeecd824123cf55066438a0911201e613d1e0e.
// GPU is not used here: compare ray hits on the archived near-terrain
// mesh against the existing translucent-glass pavilion and its solid art.
test('C1/C2 pavilion clips only the terrain burying its original tile and upper stair', {skip:!city},t=>{
  assert.ok(city)
  const f=(p:string)=>readFileSync(join(city,p))
  const index=JSON.parse(String(f('../release.json')))
  const tiles=['tiles/24_-15.rc','tiles/24_-14.rc','tiles/23_-15.rc']
  for(const p of ['city.json','paths.rc','horizon.rc',...tiles])assert.equal(sha(f(p)),index[p],p)
  assert.equal(index[tiles[0]],'fe618f568839479b8b34b690fa8551ed8136bf0d4e2a6b0f6ac407ffc477bd4f')
  const read=(p:string)=>{const b=f(p);return JSON.parse(String(b[0]===31?gunzipSync(b):b))}
  const meta=read('city.json'),paths=read('paths.rc'),horizon=read('horizon.rc')
  const [tile,...adjacent]=tiles.map(p=>hydrate(read(p))),ground=new Ground(meta,paths)
  for(const entry of [tile,...adjacent])ground.tiles.set(entry.key,entry)
  const eye={x:4639.0462069347295,z:-2712.320083336529}
  const C=HERTSI_HALLS.C
  assert.ok(cPrism.start>C.x1&&cPrism.end<C.x2&&cPrism.left>C.z1&&cPrism.right<C.z2)
  const controls:Point[]=[...Object.values(HERTSI_PORTALS).map(p=>p.position),
    position(C.x1-.1,0,11.85),position(C.x2+.1,0,11.85),
    position(-112,C.z1-.05,11.85),position(-112,C.z2+.05,11.85),
    position(-106.5,0,11.85),position(-112,0,6.9),position(-112,0,14.89)]
  for(const leaf of [HERTSI_PORTALS.C1,HERTSI_PORTALS.C2]){
    const [x,,z]=hertsiLocal(leaf.position)
    for(const s of [0,.2,.67,1.1]){
      const at=position(x,z+Math.sign(z)*s)
      controls.push(position(x,z+Math.sign(z)*s,ground.surface(at[0],at[2],at[1]).y))
    }
  }
  const readGround=()=>({
    arrays:[tile,...adjacent].map(t=>[bytes(t.h),bytes(t.ground),bytes(t.blocked)]),
    surfaces:controls.map(([x,y,z])=>ground.surface(x,z,y)),
  })
  const retained=readGround()
  for(const p of controls)assert.equal(hidden(p,eye),false,p.join(','))
  assert.equal(hidden(position(-112,0,11.85),farEye),false)
  const open=HERTSI_BANKS.find(b=>b.id==='C')!
  let tested=0,coveredGrass=0,coveredStairs=0
  for(let u=cPrism.start+.025;u<cPrism.end;u+=.05)for(let v=cPrism.left+.025;v<cPrism.right;v+=.05){
    const [x,,z]=position(u,v),p=localSurface(tile,x,z)
    assert.equal(hidden([x,p.y,z],eye),true,JSON.stringify([u,p.y,v]))
    if(p.id===0&&p.y>HERTSI_LEVELS.hall+.008)coveredGrass++
    if(open.cut[0]<u&&u<open.cut[1]&&open.cut[2]<v&&v<open.cut[3])coveredStairs++
    tested++
  }
  assert(tested>18500&&coveredGrass>16500&&coveredStairs>4300)
  const unchanged=terrainKit(meta,horizon,{u:{}}),trimmed=terrainKit(meta,horizon,{u:{}},undefined,'',fragment)
  const restore=stubCanvas()
  const atlas=easternAccessScene('high',undefined,true,true)
  try{
    const art=atlas.hertsiArtwork
    assert.ok(art)
    const solid=art.children.filter(obj=>!(obj instanceof Mesh)||Array.isArray(obj.material)||!obj.material.transparent)
    const camera=new PerspectiveCamera(54,1320/820,.14,120)
    camera.position.set(eye.x,13.465222864589819,eye.z)
    camera.quaternion.set(.022120135711120887,-.4043136028220101,-.005821290249958024,-.9143343604770813)
    camera.updateMatrixWorld(true);camera.updateProjectionMatrix()
    const cast=new Raycaster()
    cast.far=26
    const proof:{retained:number;exposed:number}[]=[]
    for(const lod of [0,1,2] as const){
      const raw=unchanged.create(tile,lod),now=trimmed.create(tile,lod)
      assert(raw instanceof Mesh&&now instanceof Mesh)
      assert.equal(bytes(raw.geometry.getAttribute('position').array),bytes(now.geometry.getAttribute('position').array))
      assert.equal(bytes(raw.geometry.index!.array),bytes(now.geometry.index!.array))
      assert.equal(program(now.material).replace(fragment(...cell),''),program(raw.material))
      assert.equal(raw.castShadow,now.castShadow)
      assert.equal(raw.receiveShadow,now.receiveShadow)
      let retained=0,exposed=0
      for(let row=0;row<14;row++)for(let col=0;col<23;col++){
        cast.setFromCamera(new Vector2((col-11)*.084,-.35-row*.046),camera)
        const terrain:Intersection|undefined=cast.intersectObject(raw)[0]
        const owner:Intersection|undefined=cast.intersectObjects(solid,true)[0]
        if(!terrain)continue
        const [u,,v]=hertsiLocal(terrain.point.toArray())
        if(u<=C.x1-.023||u>=C.x2+.023||v<=C.z1-.023||v>=C.z2+.023){
          assert.equal(hidden(terrain.point.toArray(),eye),false)
          retained++
        }
        if(!owner||Math.abs(owner.point.y-HERTSI_LEVELS.hall)>.003||terrain.distance>=owner.distance-.0001)continue
        if(u>cPrism.start&&u<cPrism.end&&v>cPrism.left&&v<cPrism.right){
          assert.equal(hidden(terrain.point.toArray(),eye),true)
          exposed++
        }
      }
      // Real pairs: a floor ray behind the offending terrain and the
      // visible paving beyond the open doorway in the exact same view.
      assert(retained>25&&exposed>12,JSON.stringify({lod,retained,exposed}))
      proof.push({retained,exposed})
      raw.userData.dispose();now.userData.dispose()
    }
    t.diagnostic(JSON.stringify({tested,coveredGrass,coveredStairs,actualCameraTerrainRaysByLOD:proof}))
  }finally{atlas.dispose();restore()}
  assert.deepEqual(readGround(),retained)
})

// Matched native no-query d0355b98/7148909e hardware witness 9c4f28e6….
// The old frame looks through a false grass sheet before the real treads.
// These are CPU model rays, not a new render or changed camera path.
test('C aperture reveals the real flight while the same lawn stays intact from outdoors',{skip:!city},t=>{
  assert(city)
  const file=(name:string)=>readFileSync(join(city,name))
  const index=JSON.parse(String(file('../release.json')))
  for(const p of ['city.json','paths.rc','horizon.rc','tiles/24_-15.rc'])assert.equal(sha(file(p)),index[p],p)
  assert.equal(index['tiles/24_-15.rc'],'fe618f568839479b8b34b690fa8551ed8136bf0d4e2a6b0f6ac407ffc477bd4f')
  const read=(p:string)=>{const b=file(p);return JSON.parse(String(b[0]===31?gunzipSync(b):b))}
  const meta=read('city.json'),horizon=read('horizon.rc'),tile=hydrate(read('tiles/24_-15.rc'))
  const ground=new Ground(meta,read('paths.rc'))
  ground.tiles.set(tile.key,tile)
  const sequence=[
    // C1-03b-down-along-glazing-and-tiles.png c0be0bee…
    [[4639.058638225433,13.436670498139105,-2712.342690924731],[.20735921552151507,-.388957287443639,-.09030549410867438,-.8930617571123378]],
    // C1-04-down-actual-stair-rails-and-treads.png b09e7837…
    [[4639.442649502017,13.463218441638134,-2712.8664163279514],[.20864909456444236,.37101138245032966,.08311301544527916,-.9010595630108625]],
    // C1-04b-first-actual-treads-footfall.png 3a6ad15c…
    [[4640.173568577402,12.95424197028125,-2713.5855639031406],[.2114960014222807,.3712259100985455,.08726837791076962,-.8999138821413505]],
  ] as const
  const eye=(p:readonly [number,number,number])=>({x:p[0],y:p[1],z:p[2]})
  const bank=HERTSI_BANKS.find(b=>b.id==='C')!
  const hall=HERTSI_HALLS.C
  assert(aperture.start<=cPrism.end&&aperture.start>bank.upper&&aperture.end===bank.lower)
  assert(aperture.left>bank.cut[2]&&aperture.right<bank.cut[3])
  const groundState=()=>[bytes(tile.h),bytes(tile.ground),bytes(tile.blocked)]
  const before=groundState()
  const straightOutside=eye(position(-105,1.4,13.54)),pathOutside=eye(position(-111.69,5.233,13.468))
  const alongOutside=eye(position(-106,3.24,13.53))
  let lawn=0,aliased=0,controls=0
  for(let u=aperture.start+.025;u<aperture.end;u+=.05)for(let v=aperture.left+.025;v<aperture.right;v+=.05){
    const [x,,z]=position(u,v),p=localSurface(tile,x,z),point:Point=[x,p.y,z]
    // The planted outside from exactly above the same XY must remain
    // intact. Use the existing real grade, not a fixed synthetic eye.
    const above={x,y:p.y+1.66,z}
    // A 3 cm joining overlap is already covered by the unchanged hall
    // mask; the genuinely exterior part beyond its edge is the control.
    if(u>cPrism.end){
      assert.equal(hidden(point,above),false)
      for(const out of [straightOutside,pathOutside,alongOutside])assert.equal(hidden(point,out),false)
      controls++
    }
    for(const [loc] of sequence)assert.equal(hidden(point,eye(loc)),true)
    assert.equal(p.id,0)
    lawn++
    if(u<hall.x2)aliased++
  }
  assert(lawn>10_800&&controls>10_600&&aliased<160)
  for(const [loc] of sequence){
    const camera=eye(loc)
    for(const p of [position(aperture.end+.08,1,11.91),position(-105,aperture.right+.035,11.91),
      position(-105,aperture.left-.035,11.87),position(-106,0,10.85),
      position(-106,0,6.9),position(-103,1,9.77),position(-105,1,14.5)]){
      assert.equal(hidden(p,camera),false,JSON.stringify(p))
    }
  }
  const kit=terrainKit(meta,horizon,{u:{}},undefined,'',fragment),restore=stubCanvas()
  const atlas=easternAccessScene('high',undefined,true,true)
  try{
    const art=atlas.hertsiArtwork
    assert(art)
    const opaque=art.children.filter(o=>!(o instanceof Mesh)||Array.isArray(o.material)||!o.material.transparent)
    const tread=eastMeshProbe(art),target=position(-104.5,1.5,11.88)
    let actualEyePairs=0
    for(const lane of bank.lanes)for(let u=hall.x2+.19;u<bank.lower-.19;u+=.17){
      const y=11.78+(6.905-11.78)*(u-bank.upper)/(bank.lower-bank.upper)
      const p=position(u,lane.z,y)
      const step=tread.renderedFloor(p,p[0],p[2])
      assert(step!==undefined&&Math.abs(step-y)<.182)
      const sky=localSurface(tile,p[0],p[2]).y
      assert.equal(hidden(target,{x:p[0],y:step+1.66,z:p[2]}),true)
      assert.equal(hidden(target,{x:p[0],y:sky+1.66,z:p[2]}),false)
      actualEyePairs++
    }
    assert(actualEyePairs>65)
    const camera=new PerspectiveCamera(66,1320/820,.14,90),ray=new Raycaster()
    ray.far=35
    const results=[]
    for(const level of [0,1,2] as const){
      const terrain=kit.create(tile,level)
      assert(terrain instanceof Mesh)
      for(const [i,[loc,angle]] of sequence.entries()){
        camera.position.set(loc[0],loc[1],loc[2]);camera.quaternion.set(angle[0],angle[1],angle[2],angle[3]);camera.updateMatrixWorld(true)
        let oldSheet=0,dryStair=0,stillOutside=0,retainedSteps=0,backed=0
        for(let row=2;row<20;row++)for(let col=1;col<27;col++){
          ray.setFromCamera(new Vector2((col-13.5)*.068,.52-row*.070),camera)
          const hit:Intersection|undefined=ray.intersectObject(terrain)[0]
          const all:Intersection[]=ray.intersectObjects(opaque,true),station:Intersection|undefined=all[0]
          const oldDraw=hit&&!hidden(hit.point.toArray(),{x:camera.position.x,z:camera.position.z})
          if(i>0&&station&&station.point.y<11.77&&(!hit||!oldDraw||station.distance<hit.distance))retainedSteps++
          if(!hit)continue
          const p:Point=hit.point.toArray(),[u,h,v]=hertsiLocal(p)
          if(u>cPrism.end&&u<aperture.end&&v>aperture.left&&v<aperture.right&&(!station||station.distance>hit.distance)){
            assert(hidden(p,camera.position),JSON.stringify({i,level,u,h,v}))
            oldSheet++
            if(station)backed++
            if(all.some(reveal=>{
              const [sx,sy,sv]=hertsiLocal(reveal.point.toArray())
              return reveal.distance>hit.distance&&sx>=bank.upper-.02&&sx<=bank.lower+.12&&
                sv>bank.cut[2]&&sv<bank.cut[3]&&sy<11.77
            }))dryStair++
          }else if(!station||station.distance>hit.distance){
            if(u>aperture.end+.045||v<hall.z1-.045||v>hall.z2+.045||u>hall.x2&&(v<bank.cut[2]-.045||v>bank.cut[3]+.045)){
              assert.equal(hidden(p,camera.position),false)
              stillOutside++
            }
          }
        }
        if(i>0)assert(oldSheet>80&&dryStair>3&&backed===oldSheet&&stillOutside>10&&retainedSteps>40,
          JSON.stringify({level,i,oldSheet,dryStair,backed,stillOutside,retainedSteps}))
        else assert(stillOutside>10,JSON.stringify({level,i,oldSheet,dryStair,backed,stillOutside,retainedSteps}))
        results.push({level,i,oldSheet,dryStair,backed,stillOutside,retainedSteps})
      }
      terrain.userData.dispose()
    }
    t.diagnostic(JSON.stringify({lawn,controls,aliased,actualEyePairs,actualViewRaysByLod:results}))
  }finally{atlas.dispose();restore()}
  assert.deepEqual(groundState(),before)
})
