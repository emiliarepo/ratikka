import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Mesh,MeshLambertMaterial,PerspectiveCamera,Raycaster,Vector2,type Intersection} from 'three'
import {Ground,hydrate,localSurface,SIZE} from '../web/town/ground/spatial.js'
import {geometryDir,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {easternAccessScene} from '../web/stations/metro/admission/scene.js'
import {terrainKit} from '../web/town/ground/terrain.js'
import {hertsiArtworkVisible,hertsiCHallGroundPrism as cPrism,hertsiHallGroundPrism as prism,hertsiHallTerrainFragment as fragment,
  hertsiHallTerrainHidden as hidden} from '../web/stations/metro/hertsi/hall-ground-render.js'
import {HERTSI_BANKS,HERTSI_HALLS,HERTSI_LEVELS,HERTSI_PORTALS,hertsiLocal,hertsiWorld} from '../web/stations/metro/hertsi/survey.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
const bytes=(a:NodeJS.ArrayBufferView)=>sha(Buffer.from(a.buffer,a.byteOffset,a.byteLength))
const position=(u:number,v:number,y:number=HERTSI_LEVELS.hall):Point=>hertsiWorld([u,y,v])
const Aeye={x:4725.938118076294,z:-2783.159885475313}
const farEye={x:4690+275,z:-2760}
const cell=[24*SIZE,-15*SIZE,SIZE] as const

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
  let withHertsi:ReturnType<typeof easternAccessScene>|undefined,without:ReturnType<typeof easternAccessScene>|undefined
  try{
    withHertsi=withStationCanvas(()=>easternAccessScene('light',undefined,true,true))
    without=withStationCanvas(()=>easternAccessScene('light'))
    assert.equal(withHertsi.near,fragment)
    assert.equal(without.near,undefined)
    const owner=withHertsi.group.getObjectByName('Herttoniemi · architecture study')
    assert.ok(owner)
    withHertsi.visible({x:farEye.x,y:13.5,z:farEye.z})
    assert.equal(owner.visible,false)
    withHertsi.visible({x:Aeye.x,y:13.5,z:Aeye.z})
    assert.equal(owner.visible,true)
    assert.ok(withHertsi.walker('1000109'))
  }finally{withHertsi?.dispose();without?.dispose()}
})


// Exact C1 camera from the standard no-flag 1320x820 high-render walk of
// ebd7a076/47080dbc. Source frame SHA256 356cec45e9d116f2d172ccf8ebdeecd824123cf55066438a0911201e613d1e0e.
// GPU is not used here: compare ray hits on the archived near-terrain
// mesh against the existing translucent-glass pavilion and its solid art.
test('C1/C2 pavilion clips only the terrain burying its original tile and upper stair', {skip:!geometryDir},t=>{
  const f=(p:string)=>readFileSync(join(geometryDir!,p))
  const index=JSON.parse(String(f('release.json')))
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
  const atlas=withStationCanvas(()=>easternAccessScene('high',undefined,true,true))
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
  }finally{atlas.dispose()}
  assert.deepEqual(readGround(),retained)
})
