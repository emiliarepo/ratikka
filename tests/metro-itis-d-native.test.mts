import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Ray,Scene,Vector3} from 'three'
import {geometry,geometryDir,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {cellKey,Ground,hydrate} from '../web/town/ground/spatial.js'
import {cutExactItisShell} from '../web/stations/metro/admission/masks.js'
import {eastRoutes} from '../web/stations/metro/admission/routes.js'
import {easternAccessScene} from '../web/stations/metro/admission/scene.js'
import {itisAReviewed} from '../web/stations/metro/itakeskus/a-approach-study.js'
import {itisDLeaves} from '../web/stations/metro/itakeskus/d-native.js'
import {dStudyCut,fitItisMallPlatform} from '../web/stations/metro/itakeskus/d-study-cut.js'
import {itisLocal,itisWorld} from '../web/stations/metro/itakeskus/layout.js'
import {itisStreetRoute} from '../web/stations/metro/itakeskus/street-proof.js'
import {streetTie} from './fixtures/itakeskus-walk.mjs'
import type {Point} from '../web/stations/parts/platforms/frame.js'
import type {StreetThreshold} from '../web/stations/parts/access/street-portal.js'

const city=process.env.METRO_ITIS_A_CITY,route=eastRoutes().find(x=>x.key==='Itis D')!
const pair=itisDLeaves(route)!
const shift=({point:[x,y,z],outward}:StreetThreshold,s:number,d=0,h=0):Point=>
  [x+s*Math.sin(outward)+d*Math.cos(outward),y+h,z-s*Math.cos(outward)+d*Math.sin(outward)]
function fixture(quality:'light'|'high',use:(atlas: ReturnType<typeof easternAccessScene>,scene:Scene)=>void){
  const atlas=withStationCanvas(()=>easternAccessScene(quality)),scene=new Scene()
  try{scene.add(atlas.group);use(atlas,scene)}
  finally{
    atlas.dispose()
  }
}
test('exact archived Tallinnanaukio D Ground route passes the real outer sill and retains the rest of the mall',{skip:!city},()=>fixture('light',atlas=>{
  assert.ok(city)
  const read=(n:string)=>readFileSync(join(city,n))
  const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
  const manifest=read('../release.json')
  assert.equal(sha(manifest),itisAReviewed.release)
  const inventory=JSON.parse(String(manifest)) as Record<string,string>
  const decode=(n:string)=>{
    const b=read(n)
    assert.equal(sha(b),inventory[n])
    return JSON.parse((b[0]===31?gunzipSync(b):b).toString())
  }
  const g=new Ground(decode('city.json'),decode('paths.rc'))
  const way=itisStreetRoute('D').slice(0,-2).map(itisWorld)
  // Test World Ground into the verified outer leaf. Beyond it, the
  // native Stage vestibule owns the physical second threshold.
  way.push(shift(pair.outer.threshold,-.12))
  const needed=new Set<string>()
  for(let j=1;j<way.length;j++){
    const [a,b]=[way[j-1],way[j]],n=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/4)
    for(let i=0;i<=n;i++)needed.add(cellKey(a[0]+(b[0]-a[0])*i/n,a[2]+(b[2]-a[2])*i/n))
  }
  for(const k of needed){
    let tile=hydrate(decode('tiles/'+k+'.rc'))
    if(k===dStudyCut.tile){
      assert.equal(inventory['tiles/'+k+'.rc'],'809b30c59a950eb7e2f9bf1fab19b2d0f3172ce8d7722c5716c35d8d1ce0703f')
      const source=tile.buildings.find(b=>b.id===dStudyCut.owner)!
      assert.equal(sha(Buffer.from(source.tri.buffer,source.tri.byteOffset,source.tri.byteLength)),dStudyCut.originalTriangleSha)
      tile=cutExactItisShell(tile)
      const cut=tile.buildings.find(b=>b.id===dStudyCut.owner)!
      assert.equal(cut.tri,source.tri)
      assert.deepEqual([...new Set(cut.renderSource)].sort((a,b)=>a-b),Array.from({length:dStudyCut.faceCount},(_,i)=>i))
    }
    g.tiles.set(k,tile)
  }
  const tie=itisWorld([streetTie.at[0],streetTie.packedY,streetTie.at[1]]),native=g.surface(tie[0],tie[2])
  assert.ok(!native.blocked&&!native.missing&&Math.abs(native.y-tie[1])<.06)
  g.eastAccess=atlas.street
  let steps=0
  for(const hz of [15,60]){
    const p={x:native.x,y:native.y,z:native.z}
    for(const points of [way,way.toReversed()])for(let j=1;j<points.length;j++){
      const [a,b]=[points[j-1],points[j]],n=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])*hz/2.2)
      for(let i=1;i<=n;i++){
        const x=a[0]+(b[0]-a[0])*i/n,z=a[2]+(b[2]-a[2])*i/n
        assert.ok(g.move(p,x-p.x,z-p.z),JSON.stringify({j,i,hz,local:itisLocal([x,p.y,z])}))
        assert.equal(g.surface(p.x,p.z,p.y).source,'east-access')
        steps++
      }
    }
  }
  console.log(steps,'actual archived Ground movements from Turunlinnantie around Tallinnanaukio to D and back')
}))

test('the mall shell clears the eastbound train and D platform but retains the street wall around the door',{skip:!geometryDir},()=>{
  const {ground,sha}=geometry([dStudyCut.tile])
  assert.equal(sha('tiles/38_-25.rc'),'809b30c59a950eb7e2f9bf1fab19b2d0f3172ce8d7722c5716c35d8d1ce0703f')
  const tile=ground.tiles.get(dStudyCut.tile)!
  const source=tile.buildings.find(o=>o.id===dStudyCut.owner)!
  assert.equal(createHash('sha256').update(source.tri).digest('hex'),dStudyCut.originalTriangleSha)
  assert.throws(()=>fitItisMallPlatform(tile))
  const cut=fitItisMallPlatform(cutExactItisShell(tile))
  assert.throws(()=>fitItisMallPlatform(cut))
  const mall=cut.buildings.find(o=>o.id===dStudyCut.owner)!
  assert.equal(mall.tri,source.tri)
  const mesh=mall.renderTri!
  const point=(i:number)=>new Vector3(tile.x+96+mesh[i]*.01,mesh[i+1]*.01,tile.z+96+mesh[i+2]*.01)
  function wall(a:Point,b:Point){
    const from=new Vector3(...itisWorld(a)),to=new Vector3(...itisWorld(b))
    const ray=new Ray(from,to.clone().sub(from).normalize()),hit=new Vector3()
    for(let i=0;i<mesh.length;i+=9)
      if(ray.intersectTriangle(point(i),point(i+3),point(i+6),false,hit)&&hit.distanceTo(from)<from.distanceTo(to))return true
    return false
  }
  for(const h of [6.61,7.96,8.48]){
    for(const z of [16.95,18.82,20.24])assert.ok(!wall([50,h,z],[53,h,z]))
    for(const x of [52,65,88,89.3,112.55,130])assert.ok(!wall([x,h,14.4],[x,h,16.3]))
  }
  assert.ok(wall([50,7.96,21],[53,7.96,21]))
  assert.ok(wall([52,10,14],[52,10,16]))
  assert.ok(wall([133,7.96,14],[133,7.96,16]))
  for(const x of [110.9,112.55,114.3])assert.equal(wall([x,12,14],[x,12,16]),x!==112.55)
})
