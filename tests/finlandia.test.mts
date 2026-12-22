import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,BufferAttribute,BufferGeometry,Group,Material,Mesh,MeshLambertMaterial,Raycaster,Vector3} from 'three'
import {hydrate,localSurface} from '../web/town/ground/spatial.js'
import {occupied} from '../web/town/buildings/walls.js'
import {createFinlandia,replacedIds} from '../web/town/landmarks/finlandia/index.js'

for(const quality of [0,1])test('Finlandia Hall, preset '+quality+' has one roof, two batches and reversible lighting',()=>{
  const {group,update,dispose}=createFinlandia(quality)
  const scene=new Group()
  scene.add(group)
  assert.deepEqual(replacedIds,['b739694'])
  assert.equal(group.children.length,2)
  const bounds=new Box3().setFromObject(group)
  assert.ok(Math.abs(bounds.max.y-35.6)<.001)
  const seen=new Set<string>()
  let released=0
  for(const mesh of group.children){
    assert.ok(mesh instanceof Mesh)
    const geometry:unknown=mesh.geometry,material:unknown=mesh.material
    assert.ok(geometry instanceof BufferGeometry && material instanceof Material)
    for(const obj of [geometry,material])obj.addEventListener('dispose',()=>released++)
    for(const attr of Object.values(geometry.attributes))assert.ok(attr instanceof BufferAttribute && attr.array.every(Number.isFinite))
    const p=geometry.attributes.position,id=geometry.index
    assert.ok(p instanceof BufferAttribute && id)
    for(let i=0;i<id.count;i+=3){
      const [a,b,c]=[0,1,2].map(j=>new Vector3().fromBufferAttribute(p,id.getX(i+j)))
      const key=[a.toArray(),b.toArray(),c.toArray()].sort().join('|')
      assert.ok(!seen.has(key),'duplicate '+key)
      seen.add(key)
      assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-14,'collapsed '+key)
    }
  }
  assert.ok(seen.size<(quality?5000:2500))
  // Cross the rake from street to bay, then sample the low and raised roofs.
  for(const [x,z,y] of [[-721,-706,22.5],[-713,-721,27.8],[-703,-737,34.5],
      [-711,-738,18.85],[-719,-686,16.86],[-696,-660,20.05],[-656,-604,20.54]]){
    const hits=new Raycaster(new Vector3(x,50,z),new Vector3(0,-1,0)).intersectObject(group)
    assert.equal(hits.length,1)
    assert.ok(Math.abs(hits[0].point.y-y)<.3)
  }
  const glass=group.children[1]
  assert.ok(glass instanceof Mesh && glass.material instanceof MeshLambertMaterial)
  const lamp=glass.material.emissive
  update(1)
  assert.ok(lamp.r>.4&&lamp.r>lamp.b)
  update(0)
  assert.equal(lamp.r,0)
  dispose()
  assert.equal(released,4)
  assert.equal(scene.children.length,0)
})

const files=['-4_-4','-4_-3'].map(k=>new URL('../web/city/tiles/'+k+'.rc',import.meta.url))
test('street walls meet both compiled cells and the bay overhang clears the footway',
    {skip:!files.every(f=>existsSync(f))},()=>{
  const tiles=files.map(f=>hydrate(JSON.parse(gunzipSync(readFileSync(f)).toString())))
  const records=tiles.flatMap(t=>t.buildings.filter(b=>b.id==='b739694'))
  assert.deepEqual(records.map(b=>b.ratu),[3034])
  const left=tiles[0].walls?.find(([id])=>id==='b739694')
  const right=tiles[1].walls?.find(([id])=>id==='b739694')
  assert.ok(left&&right)
  const [ring]=left[1]
  assert.deepEqual(right[1][0],ring)
  const {group,dispose}=createFinlandia()
  group.updateMatrixWorld()
  for(const [i,[x,z]] of ring.entries()){
    const [u,v]=ring[(i+1)%ring.length],dx=u-x,dz=v-z
    const outward=new Vector3(dz,0,-dx).normalize()
    for(const t of [.2,.5,.8]){
      const p=new Vector3(x+t*dx,0,z+t*dz)
      const tile=tiles.find(a=>a.k===Math.floor(p.z/192))
      assert.ok(tile)
      assert.ok(occupied(tile,p.x,p.z))
      p.y=localSurface(tile,p.x,p.z).y+1.65
      const ray=new Raycaster(p.clone().addScaledVector(outward,.45),outward.clone().negate())
      const hit=ray.intersectObject(group)[0]
      assert.ok(hit&&Math.abs(hit.distance-.45)<.001,'wall '+i)
    }
  }
  dispose()
})
