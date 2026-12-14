import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {createMeilahti} from '../web/meilahti/index.js'
import {Ground,hydrate} from '../web/core/spatial.js'
import {Route} from '../web/core/route.js'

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
  assert.ok(near.geometry.index.count>mid.geometry.index.count)
  assert.equal(kit.makeTile({meilahti},2),null)
  for(const mesh of [near,mid]){
    let disposed=false
    mesh.geometry.addEventListener('dispose',()=>disposed=true)
    mesh.userData.dispose()
    assert.ok(disposed)
  }
  kit.dispose()
})

const root=new URL('../web/city/',import.meta.url)
const read=id=>JSON.parse(gunzipSync(readFileSync(new URL(id+'.rc',root))))
const built=existsSync(new URL('tiles/-13_-15.rc',root))&&read('tiles/-13_-15').meilahti
test('Kuusitie terrain, both grass strips, guard collisions and all six platforms',{skip:!built},()=>{
  const paths=read('paths')
  const ground=new Ground(JSON.parse(readFileSync(new URL('city.json',root))),paths)
  const kit=createMeilahti(),ids=new Set(),counts=[0,0]
  for(const key of ['-13_-16','-13_-15','-12_-15','-12_-14','-11_-14','-11_-13','-10_-13','-10_-12','-9_-12']){
    const tile=hydrate(read('tiles/'+key))
    ground.tiles.set(key,tile)
    for(const level of [0,1]){
      const mesh=kit.makeTile(tile,level)
      if(!mesh)continue
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite),key)
      counts[level]+=mesh.geometry.index.count/3
      mesh.userData.dispose()
    }
  }
  for(const tile of ground.tiles.values()){
    for(const [kind,id,pts] of tile.meilahti??[]){
      assert.ok(!ids.has(id),id)
      ids.add(id)
      if(kind!=='guard')continue
      for(const [x,,z] of pts)assert.ok(ground.surface(x,z).blocked,id)
    }
  }
  kit.dispose()
  assert.ok(counts[0]>counts[1]&&counts[1]>0&&counts[0]<65000,counts)
  const outbound=new Route('3-1',paths.routes['3-1'])
  const inbound=new Route('3-0',paths.routes['3-0'])
  for(const [route,distances] of [[outbound,[207,249,418,510]],[inbound,[8115,8200,8400]]]){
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
    assert.ok(ground.move(p,u-x,v-z),[x,z])
    assert.ok(ground.move(p,x-u,z-v),[u,v])
  }
  for(const code of ['H0132','H0133','H0134','H0135','H0136','H0137']){
    const p=paths.platforms.find(v=>v.code===code)
    const route=new Route(p.track,paths.routes[p.track])
    let previous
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
