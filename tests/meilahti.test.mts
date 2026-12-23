import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {createMeilahti} from '../web/town/places/meilahti/index.js'
import {Ground,hydrate,type Platform,type Surface} from '../web/town/ground/spatial.js'
import {Route,assertPaths,wholeRoutes,type Point} from '../web/core/route.js'
import {finite,list,record} from '../web/core/rc.js'

type Kit=ReturnType<typeof createMeilahti>
type Mesh=NonNullable<ReturnType<Kit['makeTile']>>
function dispose(mesh:Mesh){
  const done:unknown=mesh.userData.dispose
  assert.ok(typeof done==='function')
  done()
}
const xyz=(value:unknown):value is Point=>list(value)&&value.length===3&&value.every(finite)
const lane=(value:unknown):value is [kind:string,id:string,points:Point[]]=>
  list(value)&&value.length===3&&typeof value[0]==='string'&&typeof value[1]==='string'&&list(value[2])&&value[2].every(xyz)
type PlatformExtent=Pick<Platform,'track'|'code'|'side'|'width'|'start'|'end'>
const platformExtent=(value:unknown):value is PlatformExtent=>
  record(value)&&typeof value.track==='string'&&(value.code===undefined||typeof value.code==='string')&&
  finite(value.side)&&finite(value.width)&&finite(value.start)&&finite(value.end)

test('Meilahti batches validate the optional tile field and release their geometry',()=>{
  const kit=createMeilahti()
  assert.equal(kit.makeTile({},0),null)
  for(const row of [null,[],['wall','key',[]],['guard','x',[[0,0,0],[1,NaN,0]]],
    ['line','x',[[3,0,1],[3,0,1]]],['kerb','x',[[0,0,0],[23,0,0]]]]){
    assert.throws(()=>kit.makeTile({meilahti:[row]},0),/Invalid Meilahti/)
  }
  const meilahti=['guard','kerb','line','dash'].map(kind=>[kind,kind,[[1,2,3],[2,2.1,3]]])
  meilahti.push(['grate','pit',[[0,0,0],[1,0,0],[1,0,1],[0,0,1],[0,0,0]]])
  const near=kit.makeTile({meilahti},0),mid=kit.makeTile({meilahti},1)
  assert.ok(near&&mid&&near.geometry.index&&mid.geometry.index)
  assert.ok(near.geometry.index.count>mid.geometry.index.count)
  assert.equal(kit.makeTile({meilahti},2),null)
  for(const mesh of [near,mid]){
    let disposed=false
    mesh.geometry.addEventListener('dispose',()=>disposed=true)
    dispose(mesh)
    assert.ok(disposed)
  }
  kit.dispose()
})

const root=new URL('../web/city/',import.meta.url)
const read=(id:string):unknown=>JSON.parse(gunzipSync(readFileSync(new URL(id+'.rc',root))).toString())
const first=existsSync(new URL('tiles/-13_-15.rc',root))&&read('tiles/-13_-15')
const built=record(first)&&first.meilahti
test('Kuusitie terrain, both grass strips, guard collisions and all six platforms',{skip:!built},()=>{
  const paths=wholeRoutes(read('paths'))
  assert.ok(record(paths)&&list(paths.platforms)&&paths.platforms.every(platformExtent))
  const platforms=paths.platforms
  assertPaths(paths)
  const meta:unknown=JSON.parse(readFileSync(new URL('city.json',root),'utf8'))
  const ground=new Ground(meta,paths)
  const kit=createMeilahti(),ids=new Set<string>(),counts=[0,0]
  for(const key of ['-13_-16','-13_-15','-12_-15','-12_-14','-11_-14','-11_-13','-10_-13','-10_-12','-9_-12']){
    const tile=hydrate(read('tiles/'+key))
    ground.tiles.set(key,tile)
    for(const level of [0,1]){
      const mesh=kit.makeTile(tile,level)
      if(!mesh)continue
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite),key)
      assert.ok(mesh.geometry.index)
      counts[level]+=mesh.geometry.index.count/3
      dispose(mesh)
    }
  }
  for(const tile of ground.tiles.values()){
    const details=tile.meilahti
    assert.ok(details==null||(list(details)&&details.every(lane)))
    for(const [kind,id,pts] of details??[]){
      assert.ok(!ids.has(id),id)
      ids.add(id)
      if(kind!=='guard')continue
      for(const [x,,z] of pts)assert.ok(ground.surface(x,z).blocked,id)
    }
  }
  kit.dispose()
  assert.ok(counts[0]>counts[1]&&counts[1]>0&&counts[0]<65000,String(counts))
  const outbound=new Route('3-1',paths.routes['3-1'])
  const inbound=new Route('3-0',paths.routes['3-0'])
  for(const [route,distances] of [[outbound,[207,249,418,510]],[inbound,[8115,8200,8400]]] as const){
    for(const s of distances){
      const {x,z}=route.pose(s)
      assert.equal(ground.surface(x,z).kind,'meadow')
    }
  }
  assert.equal(ground.surface(-2317.3,-2726.65).kind,'asphalt cycleway')
  assert.equal(ground.surface(-2089,-2566.5).kind,'pavement')
  // Both mapped crossing paths and the two legs of the terminal footway.
  for(const [x,z,u,v] of [[-2312.35,-2733.67,-2322.28,-2719.81],
    [-2086.93,-2569.33,-2091.08,-2563.46],[-2434.59,-2811.43,-2425.46,-2818.32],
    [-2444.76,-2818.86,-2416.18,-2798.38]]){
    const p=ground.surface(x,z)
    assert.ok(ground.move(p,u-x,v-z),String([x,z]))
    assert.ok(ground.move(p,x-u,z-v),String([u,v]))
  }
  for(const code of ['H0132','H0133','H0134','H0135','H0136','H0137']){
    const p=platforms.find(v=>v.code===code)
    assert.ok(p,code)
    const route=new Route(p.track,paths.routes[p.track])
    let previous:Surface|undefined
    for(let s=p.start+.5;s<p.end-.5;s+=.2){
      const {x,z}=route.pose(s,p.side*(1.35+p.width/2))
      const hit=ground.surface(x,z)
      assert.equal(hit.kind,'platform',code)
      assert.equal(hit.blocked,false,code)
      if(previous)assert.ok(ground.move(previous,x-previous.x,z-previous.z),code)
      previous=hit
    }
  }
})
