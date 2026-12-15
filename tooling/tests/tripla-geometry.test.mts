import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute, BufferGeometry, Group, Mesh, MeshLambertMaterial} from 'three'

test('Tripla keeps the screened east street wall, lighting and clear west returns', async () => {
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
  assert.deepEqual(actual,[
    ['Tripla · stone','53da13aa6b41588c45b74cc72b9c7bef6248506bdb02f25af33f961fcd883eeb',true,true,stableLight([.001248399390355571,.001891196632476881,.002442962660812847])],
    ['Tripla · lamp','0eeaabc834014f856a5c114fc0749fe03d77e92e89ddb57fee218409bdab69ab',false,false,stableLight([.9268000000000001,.7333749310961343,.48285869723747527])],
    ['Tripla · window','6441466d44fe7a4dcdbfef798c3218e2a25f9de27a38a078400d73034137e2f8',false,false,stableLight([0,0,0])],
    ['Tripla · fold','10224b4520fe3c4a9c6b1559e460d53305c68019fdf44c405b96d2cf9160a4f9',false,false,stableLight([0,0,0])],
    ['Tripla · red','650e7309135e65f23f7e1abf23409e84983eb3e9e59835219e543b12d0783521',false,false,stableLight([.69,.020394215758331,.04471425401285433])],
  ])
  station.dispose()
})

// The same decoded sRGB value can differ by one double-precision ULP
// between supported Node versions. The geometry buffers stay exact.
function stableLight(channels:readonly number[]):number[]{
  return channels.map(channel=>Number(channel.toFixed(12)))
}
