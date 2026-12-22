import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,BufferGeometry,Mesh,Raycaster,Vector3} from 'three'
import {hydrate} from '../web/town/ground/spatial.js'
import {occupied} from '../web/town/buildings/walls.js'
import {createKansallinen} from '../web/town/landmarks/kansallinen/index.js'
import {plan} from '../web/town/landmarks/kansallinen/plan.js'
import {genericParts,replacementGroups} from '../web/town/landmarks/replacements.js'

const id='b740067'
for(const quality of [0,2])test('Museum survey and single indexed mesh, quality '+quality,()=>{
  const {group,dispose}=createKansallinen(quality)
  assert.equal(group.children.length,1)
  const mesh=group.children[0]
  assert.ok(mesh instanceof Mesh&&mesh.geometry instanceof BufferGeometry)
  const g:BufferGeometry=mesh.geometry
  const bounds=new Box3().setFromObject(group)
  assert.ok(Math.abs(bounds.max.y-68.22)<.001&&Math.abs(bounds.min.y-9.96)<.001)
  const index=g.index
  assert.ok(index&&index.count/3<(quality?10000:6000))
  const seen=new Set<string>()
  for(let i=0;i<index.count;i+=3){
    const vertices=[0,1,2].map(j=>new Vector3().fromBufferAttribute(g.attributes.position,index.getX(i+j)))
    const key=vertices.map(v=>v.toArray().join()).sort().join('|')
    assert.ok(!seen.has(key),key)
    seen.add(key)
    const [a,b,c]=vertices
    assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-14,key)
  }
  for(const [x,z] of [[-25,5],[-8,-34]]){
    const origin=group.localToWorld(new Vector3(x,80,z))
    assert.equal(new Raycaster(origin,new Vector3(0,-1,0)).intersectObject(group).length,0)
  }
  dispose()
})

const files=['-5_-3','-5_-4','-4_-3','-4_-4'].map(k=>new URL('../web/city/tiles/'+k+'.rc',import.meta.url))
test('One visual owner, unchanged register rings and collision tiles',{skip:!files.every(f=>existsSync(f))},()=>{
  assert.equal(Object.values(replacementGroups).flat().filter(b=>b===id).length,1)
  const tiles=files.map(f=>hydrate(JSON.parse(gunzipSync(readFileSync(f)).toString())))
  const records=tiles.flatMap(t=>t.buildings.filter(b=>b.id===id))
  assert.deepEqual(records.map(b=>b.ratu),[2861])
  const {group,dispose}=createKansallinen(0)
  for(const tile of tiles){
    const filtered=genericParts(tile)
    assert.equal(filtered.walls,tile.walls)
    assert.ok(!filtered.buildings.some(b=>b.id===id))
  }
  for(const [i,ring] of plan.entries()){
    const source=records[0].rings[0][i]
    assert.equal(ring.length,source.length)
    for(const [j,[x,z]] of ring.entries()){
      const p=group.localToWorld(new Vector3(x,0,z))
      assert.ok(Math.hypot(p.x-source[j][0],p.z-source[j][1])<.025)
    }
  }
  for(const [x,z,blocked] of [[0,0,true],[0,7,false],[-8,-34,false],[-25,5,false],[7,-30,true]] as const){
    const p=group.localToWorld(new Vector3(x,0,z))
    const tile=tiles.find(t=>t.i===Math.floor(p.x/192)&&t.k===Math.floor(p.z/192))
    assert.ok(tile)
    assert.equal(occupied(tile,p.x,p.z),blocked)
  }
  dispose()
})
