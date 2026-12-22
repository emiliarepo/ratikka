import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial} from 'three'

test('Kaisa retains both slopes, face winding, colors and shadows from the compiler parts', async () => {
  const module: unknown = await import(new URL('../web/town/landmarks/kaisa/index.js',import.meta.url).href)
  assert.ok(module && typeof module==='object' && 'kaisaMesh' in module)
  assert.ok(typeof module.kaisaMesh==='function')
  const mesh: unknown = module.kaisaMesh([
    [1,4,0,3,-2,-1,.3,0x34565a],
    [-5,1,1,7,.2,3,2,0xa0ecca],
  ])
  assert.ok(mesh instanceof Mesh)
  const geometry: unknown = mesh.geometry, material: unknown = mesh.material
  assert.ok(geometry instanceof BufferGeometry && material instanceof MeshStandardMaterial)
  assert.equal(geometry.index,null)
  assert.equal(material.roughness,.72)
  assert.equal(material.vertexColors,true)
  assert.equal(mesh.castShadow && mesh.receiveShadow,true)
  const hash=createHash('sha256')
  for(const [name,attr] of Object.entries(geometry.attributes).sort(([a],[b])=>a.localeCompare(b))){
    assert.ok(attr instanceof BufferAttribute)
    hash.update(JSON.stringify([name,attr.itemSize,attr.count,Array.from(attr.array)]))
  }
  // Existing JavaScript output for the same two sloped input parts.
  assert.equal(hash.digest('hex'),'f7e31ae64eacd3a9328c65ef2e54b3fbd6946f54d5616366bb572f4f402c1d1f')
})
