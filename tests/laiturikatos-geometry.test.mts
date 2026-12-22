import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute, BufferGeometry, Material, Mesh, Group, MeshBasicMaterial, MeshPhongMaterial} from 'three'
// Load the generated browser module, not a tooling-only copy of its source.
const module: unknown = await import(new URL('../web/town/landmarks/laiturikatos/index.js', import.meta.url).href)
assert.ok(module && typeof module === 'object' && 'createLaiturikatos' in module)
assert.equal(typeof module.createLaiturikatos, 'function')
const createLaiturikatos = module.createLaiturikatos
assert.ok(typeof createLaiturikatos === 'function')

test('station canopy preserves indexed geometry, color, UVs and shadows', () => {
  const canopy: unknown = createLaiturikatos()
  assert.ok(canopy && typeof canopy === 'object' && 'group' in canopy && canopy.group instanceof Group)
  const meshes = canopy.group.children
  assert.equal(meshes.length, 4)
  const signatures = meshes.map(mesh => {
    assert.ok(mesh instanceof Mesh)
    const geometry: unknown = mesh.geometry
    const material: unknown = mesh.material
    assert.ok(geometry instanceof BufferGeometry && material instanceof Material)
    const attrs = Object.entries(geometry.attributes).sort(([a],[b]) => a.localeCompare(b))
    const hash = createHash('sha256')
    for (const [name, attr] of attrs) {
      assert.ok(attr instanceof BufferAttribute)
      hash.update(JSON.stringify([name,attr.itemSize,attr.count,Array.from(attr.array)]))
    }
    const index = geometry.index
    assert.ok(index instanceof BufferAttribute)
    hash.update(JSON.stringify(Array.from(index.array)))
    return [hash.digest('hex'),mesh.castShadow,mesh.receiveShadow,material.type]
  })
  assert.deepEqual(signatures, [
    ['c72f1a023666a38aefe2dce6d0837b44937eb361124c42a498824f2f282d1e19', true, true, 'MeshPhongMaterial'],
    ['1c572adf8e52385cdd9ddf42a1fe9b78ae629f04b6d531ccfea465cb562f4b00', false, true, 'MeshPhongMaterial'],
    ['4b8acf5356b4da52d053086b40bb818dead37f2c71305c0c436615e963fd3066', false, true, 'MeshBasicMaterial'],
    ['b7922f96c69ec0592cbdb775917ffc624b7026913e86bba7ebe7a7be969be636', false, true, 'MeshBasicMaterial']
  ])
})

test('station canopy night lighting and resource lifecycle remain intact', () => {
  const canopy: unknown = createLaiturikatos()
  assert.ok(canopy && typeof canopy === 'object' && 'group' in canopy && canopy.group instanceof Group)
  assert.ok('dispose' in canopy && typeof canopy.dispose === 'function')
  assert.ok('update' in canopy && typeof canopy.update === 'function')
  const root = new Group().add(canopy.group)
  const [primary,,lamps,glass] = canopy.group.children
  assert.ok(primary instanceof Mesh && primary.material instanceof MeshPhongMaterial)
  assert.ok(lamps instanceof Mesh && lamps.material instanceof MeshBasicMaterial)
  assert.ok(glass instanceof Mesh && glass.material instanceof MeshBasicMaterial)
  assert.equal(glass.material.depthWrite, false)
  assert.equal(glass.material.forceSinglePass, true)
  canopy.update({night:0.5})
  assert.deepEqual(lamps.material.color.toArray(),[1.75,.89+.5,.925])
  assert.deepEqual(primary.material.emissive.toArray(),[.013,.0235,.0285])

  const materials = new Set<Material>()
  let geometryDisposals = 0, materialDisposals = 0
  for (const mesh of canopy.group.children) {
    assert.ok(mesh instanceof Mesh && mesh.geometry instanceof BufferGeometry && mesh.material instanceof Material)
    materials.add(mesh.material)
    mesh.geometry.addEventListener('dispose', () => geometryDisposals++)
  }
  for (const material of materials) material.addEventListener('dispose', () => materialDisposals++)
  canopy.dispose()
  assert.equal(root.children.length,0)
  assert.equal(geometryDisposals,4)
  assert.equal(materialDisposals,3)
})
