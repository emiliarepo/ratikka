import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BufferAttribute,BufferGeometry,InstancedMesh,Mesh} from 'three'
import {createRata} from '../web/rata/index.js'

assert.equal(createRata({}),null)
const data:unknown=process.argv.includes('--live')?JSON.parse(readFileSync(0,'utf8')):{
  lines:[{id:'w1',points:[[-420,6,-1300],[-425,6.12,-1350]]}],
  footbridge:[[-457,14.86,-1320],[-385,15.57,-1318]],
  points:[],islands:[],spans:[],portals:[]
}
const m=createRata({rata:data})
assert.ok(m)
assert.equal(m.surface(-422,-1319,6),null)
assert.equal(m.surface(-422,-1319,15)?.kind,'bridge')
assert.equal(m.surface(-422,-1300,15),null)
const ties=m.group.children.filter(o=>o instanceof InstancedMesh)
assert.ok(ties.length)
for(const obj of m.group.children){
  assert.ok(obj instanceof Mesh)
  const geometry:unknown=obj.geometry
  assert.ok(geometry instanceof BufferGeometry)
  const position:unknown=geometry.attributes.position
  assert.ok(position instanceof BufferAttribute&&position.array.every(Number.isFinite))
  geometry.computeBoundingSphere()
  assert.ok(geometry.boundingSphere&&geometry.boundingSphere.radius<400)
  if(obj instanceof InstancedMesh)assert.ok(obj.instanceMatrix.array.every(Number.isFinite))
}
for(const hz of [15,60])for(const direction of [-1,1]){
  for(let i=0;i<hz;i++){
    m.update({}, {x:-422,z:-1319+direction*i*12/hz})
    assert.ok(ties.some(o=>o.visible))
  }
}
m.update({}, {x:4000,z:100})
assert.ok(ties.every(o=>!o.visible))
let disposed=0
for(const mesh of ties)mesh.addEventListener('dispose',()=>disposed++)
m.dispose()
assert.equal(disposed,ties.length)
assert.equal(m.group.children.length,0)

// The memory-constrained path should reuse the same geometry after leaving
// Pasila, crossing the bay and returning from the opposite direction.
const model=createRata({rata:data},true)
assert.ok(model)
const compact=model
function trainView(){
  compact.update({}, {x:-422,z:-1319})
  const instances=compact.group.children.filter(o=>o instanceof InstancedMesh)
  assert.ok(instances.some(o=>o.visible))
  const matrices=instances.map(mesh=>mesh.instanceMatrix.array)
  let releases=0
  for(const mesh of instances)mesh.addEventListener('dispose',()=>releases++)
  compact.update({},{x:4400,z:100})
  assert.equal(releases,instances.length)
  assert.ok(!compact.group.children.some(o=>o instanceof InstancedMesh))
  return matrices
}
assert.deepEqual(trainView(),trainView())
compact.dispose()
assert.equal(compact.group.children.length,0)
