import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute, BufferGeometry, Group, Material, Mesh} from 'three'

test('Eliel shelter keeps the original faces, lighting flags and working clock', () => testGeometry())

async function testGeometry() {
  const module: unknown = await import(new URL('../web/town/landmarks/bussikatos/index.js',import.meta.url).href)
  assert.ok(module && typeof module==='object' && 'createBussikatos' in module)
  assert.ok(typeof module.createBussikatos==='function')
  const shelter: unknown = module.createBussikatos()
  assert.ok(shelter && typeof shelter==='object' && 'group' in shelter && shelter.group instanceof Group)
  assert.ok('update' in shelter && typeof shelter.update==='function')
  assert.ok('dispose' in shelter && typeof shelter.dispose==='function')
  shelter.update({night:.75,time:7284})

  // Captured from the existing JavaScript model for the same scene time.
  const actual = shelter.group.children.map(mesh => {
    assert.ok(mesh instanceof Mesh)
    const geometry: unknown = mesh.geometry, material: unknown = mesh.material
    assert.ok(geometry instanceof BufferGeometry && material instanceof Material)
    const hash=createHash('sha256')
    const attrs=Object.entries(geometry.attributes).sort(([a],[b])=>a.localeCompare(b))
    for(const [name,attr] of attrs){
      assert.ok(attr instanceof BufferAttribute)
      hash.update(JSON.stringify([name,attr.itemSize,attr.count,Array.from(attr.array)]))
    }
    hash.update(JSON.stringify(geometry.index ? Array.from(geometry.index.array) : null))
    return [mesh.name,hash.digest('hex'),mesh.castShadow,mesh.receiveShadow,material.type]
  })
  assert.deepEqual(actual,[
    ['Eliel · viisarit','527deb61d96cc05257088bc92084ca9b5af6aa1ce5337f874862e2a097158f8f',false,false,'MeshBasicMaterial'],
    ['Eliel · runko','e065ac7f3a71656e04206948d20fde9f2cf90bd670f99488c92fc2898fec54e4',true,true,'MeshStandardMaterial'],
    ['Eliel · lasi','8fd46c6a0db887d51b981ea522ab0ec501fd7963628b4b3719c0f66f2b08a716',false,false,'MeshPhongMaterial'],
    ['Eliel · opasteet','e914a503fbf40ff877c30db4ca83c14a4ba686f2f393ad7e70dc9213cfd31c2c',false,false,'MeshBasicMaterial']
  ])
  shelter.dispose()
}
