import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Mesh,MeshLambertMaterial,Raycaster,Vector3,type Intersection} from 'three'
import {Ground,hydrate,localSurface} from '../web/core/spatial.js'
import {terrainKit} from '../web/view/terrain.js'
import {siiliAReviewed} from '../web/metro/siilitie/a-dispatch.js'
import {privateSiiliBCabinTerrain,siiliBCabinFloorPrism as q,siiliBCabinHidesTerrain as hidden,
  siiliBCabinTerrainFragment as fragment} from '../web/metro/siilitie/b-floor-cut.js'
import {createSiiliLiftView,siiliLiftViewFootprint} from '../web/metro/siilitie/lift-view.js'
import {siiliLiftCar} from '../web/metro/siilitie/lift.js'
import {siiliMainBank,siiliStudyLevels as levels,siiliThresholds,siiliWorld} from '../web/metro/siilitie/survey.js'
import {siiliTerrainTile} from '../web/metro/siilitie/surface.js'
import type {Point} from '../web/metro/stations/frame.js'

const dir=process.env.SIILI_CITY,sha=(a:Buffer)=>createHash('sha256').update(a).digest('hex'),pool=siiliAReviewed
const query='?qa&siilitie-b-same-world'
const locate=(x:number,z:number,y:number=levels.b):Point=>siiliWorld([x,y,z])
const c=siiliLiftCar
const bounds={start:q.start,end:q.end,left:q.left,right:q.right}

test('A strict private B-only fragment follows the physical shaft on one near tile, outside no terrain changes',()=>{
  assert.deepEqual(bounds,{start:siiliLiftViewFootprint.start,end:siiliLiftViewFootprint.end,
    left:siiliLiftViewFootprint.left,right:siiliLiftViewFootprint.right})
  assert.equal(privateSiiliBCabinTerrain(pool.release,pool.metro,'127.0.0.1',query),fragment)
  assert.equal(privateSiiliBCabinTerrain(pool.release,pool.metro,'localhost','?qa&siilitie-a-same-world'),undefined)
  assert.equal(privateSiiliBCabinTerrain(pool.release,pool.metro,'localhost',query+'&siilitie-a-same-world'),undefined)
  assert.equal(privateSiiliBCabinTerrain(pool.release,pool.metro,'ratikka.emiliarepo.dev',query),undefined)
  assert.equal(privateSiiliBCabinTerrain(pool.metro,pool.metro,'localhost',query),undefined)
  assert.equal(privateSiiliBCabinTerrain(pool.release,pool.release,'localhost',query),undefined)
  assert.ok(hidden(locate(c.x,c.z,6.18)))
  assert.match(fragment(28*192,-21*192,192),/if\(worldPos\.y>5\.970000000&&worldPos\.y<6\.240000000.*\)discard/)
  for(const [x,z] of [[28,-22],[28,-20],[27,-21],[29,-21]])assert.equal(fragment(x*192,z*192,192),'')
  assert.equal(fragment(NaN,0,192),'');assert.equal(fragment(28*192,-21*192,0),'')
  for(const [x,z,y] of [[q.start-.012,c.z,6.10],[q.end+.012,c.z,6.10],[c.x,q.left-.012,6.10],
    [c.x,q.right+.012,6.10],[c.x,c.z,q.bottom-.012],[c.x,c.z,q.top+.012],
    [siiliThresholds.b.walkFrom,siiliThresholds.b.z,levels.b],
    [siiliThresholds.b.walkFrom+2,4.1,6.15],[15,9,6.2],
    [siiliThresholds.a.glazedPlane,siiliMainBank.centre,levels.a],
    [c.x,c.z,levels.platform],[c.x,-5.4,12.05],[c.x,6.33,12.01]])assert.equal(hidden(locate(x,z,y)),false)
})

function shader(mat:MeshLambertMaterial){
  const s={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <opaque_fragment>'}
  mat.onBeforeCompile(s as Parameters<MeshLambertMaterial['onBeforeCompile']>[0],undefined as never)
  return s.fragmentShader
}

test('Exact paired B terrain 2,520 samples and visible rays remove cabin bleed without changing Ground, terrain LOD or neighbouring depth',{skip:!dir}, t=>{
  assert.ok(dir)
  const f=(p:string)=>readFileSync(join(dir,p)),j=(p:string)=>JSON.parse((p.endsWith('.rc')?gunzipSync(f(p)):f(p)).toString())
  const manifest=JSON.parse(f('../release.json').toString());assert.equal(sha(f('../release.json')),pool.release)
  for(const file of ['city.json','metro.rc','paths.rc','traffic.rc','horizon.rc','tiles/28_-21.rc','tiles/28_-22.rc'])
    assert.equal(sha(f(file)),manifest[file],file)
  assert.equal(manifest['metro.rc'],pool.metro)
  const world=j('city.json'), paths=j('paths.rc'),horizon=j('horizon.rc')
  const key='28_-21',tile=siiliTerrainTile(hydrate(j('tiles/'+key+'.rc'))),adjacent=siiliTerrainTile(hydrate(j('tiles/28_-22.rc')))
  const ground=new Ground(world,paths);ground.tiles.set(key,tile);ground.tiles.set(adjacent.key,adjacent)
  const fp=(a:NodeJS.ArrayBufferView)=>sha(Buffer.from(a.buffer,a.byteOffset,a.byteLength))
  const state=()=>({grid:fp(tile.h),terrain:fp(tile.ground),block:fp(tile.blocked),
    points:[[c.x,c.z,levels.b],[siiliThresholds.b.walkFrom,siiliThresholds.b.z,levels.b],
      [15,7.5,6.2],[27,6,6.2],[siiliThresholds.a.glazedPlane,siiliMainBank.centre,levels.a]].map(([x,z,y])=>{
      const [a,b,d]=locate(x,z,y),r=ground.surface(a,d,b); return {x:a,z:d,y:r.y,blocked:r.blocked,source:r.source,kind:r.kind}
    })})
  const initial=state(),dataDigest=fp(tile.h)
  let scanned=0,protrudes=0,notClipped=0,peak=-Infinity
  for(let x=q.start+.045;x<q.end-.045;x+=.03)for(let z=q.left+.045;z<q.right-.045;z+=.03){
    const at=locate(x,z),{y}=localSurface(tile,at[0],at[2]),delta=y-levels.b
    scanned++;peak=Math.max(peak,delta)
    if(delta>.008)protrudes++
    if(delta>0&&!hidden([at[0],y,at[2]]))notClipped++
  }
  assert.deepEqual([scanned,protrudes,notClipped],[2520,2040,0]);assert.ok(peak>.088&&peak<.091,String(peak))
  t.diagnostic(`${scanned} exact fit samples: ${protrudes} previously >8 mm proud, ${(peak*1000).toFixed(2)} mm maximum, zero remaining visible above the tray`)
  const ordinary=terrainKit(world,horizon,{u:{}}),withFinish=terrainKit(world,horizon,{u:{}},undefined,'',fragment)
  const withPortal=terrainKit(world,horizon,{u:{}},()=>'{/* preexisting cut */}','{/* horizon cut */}',fragment)
  const distantProgram=(kit:typeof ordinary)=>{
    const [x,,z]=locate(c.x,c.z)
    kit.cull(x,z,1000)
    const mesh=kit.distant.children.find(o=>o instanceof Mesh)
    assert.ok(mesh instanceof Mesh)
    return mesh.material.customProgramCacheKey()
  }
  assert.equal(distantProgram(withFinish),distantProgram(ordinary))
  const fixed=withFinish.create(tile,0),stock=ordinary.create(tile,0),other=withFinish.create(adjacent,0),otherStock=ordinary.create(adjacent,0)
  const composable=withPortal.create(tile,0)
  assert.ok(fixed instanceof Mesh&&stock instanceof Mesh&&other instanceof Mesh&&otherStock instanceof Mesh)
  const fs=shader(fixed.material),ss=shader(stock.material),cs=shader(composable.material)
  assert.equal(fs.replace(fragment(tile.x,tile.z,192),''),ss)
  assert.ok(cs.includes('preexisting cut')&&cs.includes('siiliB'))
  assert.equal(shader(other.material),shader(otherStock.material))
  assert.equal(fixed.geometry.getAttribute('position').count,stock.geometry.getAttribute('position').count)
  assert.equal(fixed.castShadow,stock.castShadow);assert.equal(fixed.receiveShadow,stock.receiveShadow)
  // With this fragment alone, coarse resident ground retains the original
  // density and height bytes: this is not the broad portal/L0 path.
  for(const lod of [0,1,2] as const){
    const before=ordinary.create(tile,lod),after=withFinish.create(tile,lod)
    assert.ok(before instanceof Mesh&&after instanceof Mesh)
    assert.equal(fp(before.geometry.getAttribute('position').array),fp(after.geometry.getAttribute('position').array))
    assert.equal(fp(before.geometry.index!.array),fp(after.geometry.index!.array))
    before.userData.dispose();after.userData.dispose()
  }
  const lift=createSiiliLiftView(levels)
  try{
    lift.group.updateMatrixWorld(true);fixed.updateMatrixWorld(true)
    for(const x of [q.start+.12,c.x,c.x+.11])for(const z of [q.left+.12,c.z,c.z+.38]){
      const p=locate(x,z,levels.b+1.47),ray=new Raycaster(new Vector3(...p),new Vector3(0,-1,0),0,1.8)
      const groundHit:Intersection|undefined=ray.intersectObject(fixed)[0]
      const tray:Intersection|undefined=ray.intersectObject(lift.cab,true)[0]
      assert.ok(groundHit&&tray);assert.ok(Math.abs(tray.point.y-levels.b)<.00002)
      if(groundHit.point.y>tray.point.y)assert.ok(hidden(groundHit.point.toArray()))
      const hits:readonly (readonly [number,boolean])[]=[[tray.point.y,true],[groundHit.point.y,!hidden(groundHit.point.toArray())]]
      assert.equal(Math.max(...hits.filter(([,take])=>take).map(([h])=>h)),tray.point.y)
    }
    for(const at of [locate(q.start-.11,c.z,8.0),locate(q.end+.11,c.z,8.0),locate(c.x,q.left-.11,8.0),
      locate(c.x,q.right+.11,8.0),locate(14.2,6.0,8.0)]){
      const ray=new Raycaster(new Vector3(...at),new Vector3(0,-1,0),0,3)
      const hit:Intersection|undefined=ray.intersectObject(fixed)[0]
      const prior:Intersection|undefined=ray.intersectObject(stock)[0]
      assert.ok(hit&&prior);assert.deepEqual(hit.point,prior.point);assert.equal(hidden(hit.point.toArray()),false)
    }
  }finally{
    lift.dispose();for(const mesh of [fixed,stock,other,otherStock,composable])mesh.userData.dispose()
  }
  assert.equal(fp(tile.h),dataDigest)
  assert.deepEqual(state(),initial)
})
