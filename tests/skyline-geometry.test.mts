import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute, BufferGeometry, Group, Mesh, MeshLambertMaterial} from 'three'

test('the Uspenski skyline model keeps its original masonry and night windows', async () => {
  const module: unknown = await import(new URL('../web/town/landmarks/skyline/index.js',import.meta.url).href)
  assert.ok(module && typeof module==='object' && 'createSkyline' in module)
  assert.deepEqual('replacedIds' in module && module.replacedIds,['b743682'])
  assert.ok(typeof module.createSkyline==='function')
  const skyline: unknown = module.createSkyline()
  assert.ok(skyline && typeof skyline==='object' && 'group' in skyline && skyline.group instanceof Group)
  assert.ok('update' in skyline && typeof skyline.update==='function')
  assert.ok('dispose' in skyline && typeof skyline.dispose==='function')
  skyline.update({night:.63})

  let geometryDisposals=0,materialDisposals=0
  const root=new Group().add(skyline.group)
  const actual = skyline.group.children.map(mesh => {
    assert.ok(mesh instanceof Mesh)
    const geometry:unknown=mesh.geometry,material:unknown=mesh.material
    assert.ok(geometry instanceof BufferGeometry && material instanceof MeshLambertMaterial)
    geometry.addEventListener('dispose',()=>geometryDisposals++)
    material.addEventListener('dispose',()=>materialDisposals++)
    const hash=createHash('sha256')
    const attrs=Object.entries(geometry.attributes).sort(([a],[b])=>a.localeCompare(b))
    for(const [name,attr] of attrs){
      assert.ok(attr instanceof BufferAttribute)
      hash.update(JSON.stringify([name,attr.itemSize,attr.count,Array.from(attr.array)]))
    }
    assert.ok(geometry.index)
    hash.update(JSON.stringify(Array.from(geometry.index.array)))
    return [mesh.name,hash.digest('hex'),mesh.castShadow,mesh.receiveShadow,material.emissive.toArray()]
  })
  // Native Three.js buffers captured from the pre-migration skyline module.
  assert.deepEqual(actual,[
    ['uspenski','b0817f5354d02291be2277cdecba7e65efb91f0f6277a76301d0fc6a007a6466',false,true,[0,0,0]],
    ['uspenski windows','69e9f8329163bc4da5d188a605e52acb5dc6ba73870c36db0c82afdcefc0745a',false,true,[.3402,.14584050694464393,.030904350141666672]],
  ])
  skyline.dispose()
  assert.equal(geometryDisposals,2)
  assert.equal(materialDisposals,2)
  assert.equal(root.children.length,0)
  assert.equal(skyline.group.children.length,0)
})
