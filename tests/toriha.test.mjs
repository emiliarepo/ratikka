import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {hydrate,localSurface} from '../web/core/spatial.js'
import {group,Batch,paint} from '../web/view/mesh.js'
import {addToriha,corners,furnitureHit,pavilionId,seats} from '../web/landmarks/toriha/index.js'
import {occupied} from '../web/landmarks/halli/market.js'

test('market aisle and east bypass pass at both walking step sizes',()=>{
  for(const [x,,z] of seats)assert.ok(furnitureHit(x,z))
  for(const [x,z] of [[284,-1058],[270.15,-1054.58],[278.92,-1055.04]])assert.ok(furnitureHit(x,z))
  for(const hz of [15,60])for(const x of [285.5,286,286.5,296]){
    for(let z=-1100;z< -1035;z+=2/hz)assert.ok(!furnitureHit(x,z)&&!occupied(x,z))
  }
})

test('one shared atlas, finite buffers and price signs owned by trading group',t=>{
  const noop=()=>{}
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]??noop})
  const previous=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous})
  const root=group('test'),b=new Batch()
  b.quad([0,0,0],[1,0,0],[1,1,0],[0,1,0],0xffffff)
  const market=b.add(root,paint(),'test stall')
  const square=addToriha(root,market)
  const signs=market.children[0]
  assert.equal(signs.material.map,root.getObjectByName('Hakaniemi – Hagnäs C').material.map)
  let triangles=0
  root.traverse(o=>{
    if(!o.geometry)return
    const {position,uv}=o.geometry.attributes
    for(const n of position.array)assert.ok(Number.isFinite(n))
    if(uv){
      assert.equal(uv.count,position.count)
      for(const n of uv.array)assert.ok(n>=0&&n<=1)
    }
    triangles+=o.geometry.index.count/3
  })
  assert.ok(triangles<4000)
  square.update(1)
  assert.ok(signs.material.emissiveIntensity>0)
  let disposed=0
  for(const resource of [signs.geometry,signs.material.map])resource.addEventListener('dispose',()=>disposed++)
  square.dispose()
  root.userData.dispose()
  assert.equal(disposed,2)
})

const path=new URL('../web/city/tiles/1_-6.rc',import.meta.url)
const data=existsSync(path)&&readFileSync(path)
const tile=data&&hydrate(JSON.parse(gunzipSync(data)))
test('RATU 2063 corners match the RC shell',{skip:!tile},()=>{
  const b=tile.buildings.find(o=>o.id===pavilionId)
  assert.equal(b.ratu,2063)
  assert.deepEqual(b.rings[0][0].slice().reverse(),corners)
})
// Older local bundles retain the excavated worksite under the court.
const pit=data&&createHash('sha256').update(data).digest('hex')===
  '269d1ce03c7c60e39b850736d3220fc0a4be7b3ef02b247ab189ecce843e4631'
test('seats remain on restored public setts',{skip:!tile||(pit&&'requires the market grade rebuild')},()=>{
  for(const [x,y,z] of seats){
    for(let dx=-1.67;dx<=1.68;dx+=.1)for(const dz of [-.32,.32]){
      const p=localSurface(tile,x+dx,z+dz)
      assert.ok(!p.blocked&&p.id===11&&Math.abs(p.y-y)<.15,JSON.stringify(p))
    }
  }
})
