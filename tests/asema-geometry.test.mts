import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute, BufferGeometry, Group, Material, Mesh, MeshLambertMaterial} from 'three'

test('the station retains its lettering strokes, masonry, clock and glazing layers', async () => {
  const module: unknown = await import(new URL('../web/town/landmarks/asema/index.js',import.meta.url).href)
  assert.ok(module && typeof module==='object' && 'createAsema' in module)
  assert.ok(typeof module.createAsema==='function')
  const station: unknown = module.createAsema()
  assert.ok(station && typeof station==='object' && 'group' in station && station.group instanceof Group)
  assert.ok('update' in station && typeof station.update==='function')
  assert.ok('dispose' in station && typeof station.dispose==='function')
  station.update({hour:7.5,night:.42})

  let geometriesDisposed=0,materialsDisposed=0
  const emissive: [string,number[]][]=[]
  const actual=station.group.children.map(mesh=>{
    assert.ok(mesh instanceof Mesh)
    const geometry:unknown=mesh.geometry,material:unknown=mesh.material
    assert.ok(geometry instanceof BufferGeometry && material instanceof Material)
    geometry.addEventListener('dispose',()=>geometriesDisposed++)
    material.addEventListener('dispose',()=>materialsDisposed++)
    if(material instanceof MeshLambertMaterial)emissive.push([mesh.name,stableLight(material.emissive.toArray())])
    const hash=createHash('sha256')
    for(const [name,attr] of Object.entries(geometry.attributes).sort(([a],[b])=>a.localeCompare(b))){
      assert.ok(attr instanceof BufferAttribute)
      hash.update(JSON.stringify([name,attr.itemSize,attr.count,Array.from(attr.array)]))
    }
    hash.update(JSON.stringify(geometry.index?Array.from(geometry.index.array):null))
    return [mesh.name,hash.digest('hex'),mesh.castShadow,mesh.receiveShadow,material.type]
  })
  // Each hash covers the browser mesh with single-owner tower and portal faces at the same clock time.
  assert.deepEqual(actual,[
    ['Asema · viisarit','789f0c9904366876ac1a02c8ea96bae08f85b1f02ad7366e3ef1b3de102ca8d3',false,false,'MeshBasicMaterial'],
    ['Asema · stone','67d41f67f3a39da71072b31d9b0049e330846ac728f0a8ad6afd9bb8c8f10e77',true,true,'MeshLambertMaterial'],
    ['Asema · warm','e0090492404896a9fdc266d4e32a31164cdfd2b62f4773bbfebc05563f6abf6f',false,false,'MeshLambertMaterial'],
    ['Asema · opal','5c9bc82303db41546af1f9e1e8cfa4e3dbde4399d206869d5ceb773b315156e4',false,false,'MeshLambertMaterial'],
    ['Asema · dim','2f86189e7738faf29c34ba624c0de6588e370e180aa83bfd88639086ba361b7b',false,false,'MeshLambertMaterial'],
    ['Asema · cold','dbd2ef40bdc06704307b0f36f1279735ed49b9503a17956ad6900f2650e493b0',false,false,'MeshLambertMaterial'],
  ])
  assert.deepEqual(emissive,[
    ['Asema · stone',stableLight([.01026,.007267935501626725,.005599132973569396])],
    ['Asema · warm',stableLight([.3024,.13973208469256598,.03935327054825779])],
    ['Asema · opal',stableLight([.8413999999999999,.6990097743150954,.4281727433596577])],
    ['Asema · dim',stableLight([.07026404146374907,.04011074791007315,.021445142760794924])],
    ['Asema · cold',stableLight([.003564056893547382,.0062431267998550545,.009486522818879541])],
  ])
  station.dispose()
  assert.equal(geometriesDisposed,6)
  assert.equal(materialsDisposed,6)
})

// The same decoded sRGB value can differ by one double-precision ULP
// between supported Node versions. The geometry buffers stay exact.
function stableLight(channels:readonly number[]):number[]{
  return channels.map(channel=>Number(channel.toFixed(12)))
}
