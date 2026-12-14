import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute, BufferGeometry, Group, Mesh, MeshLambertMaterial} from 'three'

test('Tripla keeps the original sign, mullion, canopy and façade geometry and lighting', async () => {
  const module:unknown=await import(new URL('../web/landmarks/tripla/index.js',import.meta.url).href)
  assert.ok(module && typeof module==='object' && 'createTripla' in module)
  assert.ok(typeof module.createTripla==='function')
  const station:unknown=module.createTripla()
  assert.ok(station && typeof station==='object' && 'group' in station && station.group instanceof Group)
  assert.ok('update' in station && typeof station.update==='function')
  assert.ok('dispose' in station && typeof station.dispose==='function')
  station.update({night:.42})

  const actual=station.group.children.map(mesh=>{
    assert.ok(mesh instanceof Mesh)
    const geometry:unknown=mesh.geometry,material:unknown=mesh.material
    assert.ok(geometry instanceof BufferGeometry && material instanceof MeshLambertMaterial)
    const hash=createHash('sha256')
    for(const [name,attr] of Object.entries(geometry.attributes).sort(([a],[b])=>a.localeCompare(b))){
      assert.ok(attr instanceof BufferAttribute)
      hash.update(JSON.stringify([name,attr.itemSize,attr.count,Array.from(attr.array)]))
    }
    assert.ok(geometry.index)
    hash.update(JSON.stringify(Array.from(geometry.index.array)))
    return [mesh.name,hash.digest('hex'),mesh.castShadow,mesh.receiveShadow,stableLight(material.emissive.toArray())]
  })
  // Geometry and light colors captured before the migration.
  assert.deepEqual(actual,[
    ['Tripla · stone','c77939de3bd4be149b5fda8e9ba22be7adcf197debc44f91765fc80158bf89c2',true,true,stableLight([.001248399390355571,.001891196632476881,.002442962660812847])],
    ['Tripla · lamp','1ed6776f7d5297597c794fe30b2542c5eb2f9ad9fb29ca5d4c3b05c501892652',false,false,stableLight([.9268000000000001,.7333749310961343,.48285869723747527])],
    ['Tripla · window','c84913ad5b8e619c258706edd3bec0bf39596affe92b6efb6a10aa9794e8129b',false,false,stableLight([0,0,0])],
    ['Tripla · fold','425c8e549d0aa5f8c99545d20d36472939343894ad24aabe41b9f4caa241023d',false,false,stableLight([0,0,0])],
    ['Tripla · red','9cdefb4c780db1f86ad12a4ceb2dc1cace4d73f2e1785f4bdcaeaf4172b6e1e2',false,false,stableLight([.69,.020394215758331,.04471425401285433])],
  ])
  station.dispose()
})

// The same decoded sRGB value can differ by one double-precision ULP
// between supported Node versions. The geometry buffers stay exact.
function stableLight(channels:readonly number[]):number[]{
  return channels.map(channel=>Number(channel.toFixed(12)))
}
