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
    ['Asema · viisarit','95f484125454c6ef359ebb7db20e26be2e1cc255d3a45affc023d7b81c0bfbdd',false,false,'MeshBasicMaterial'],
    ['Asema · stone','c07e9f2cbdea005137372baea71793a86cc4f685f094a2797a49941e91d2212a',true,true,'MeshLambertMaterial'],
    ['Asema · warm','9e9d194381af1afa7b47b87c44eb27f75983a08d35043cb35142fcd50cd1aec9',false,false,'MeshLambertMaterial'],
    ['Asema · opal','d9280faea34f9994162dc7657fec8b142438cf048ef90731d1b61d995f86d610',false,false,'MeshLambertMaterial'],
    ['Asema · dim','eef908a1934fc3054ef90d695ad637a9db2f12f2b73a4813d3f939678a4d2f31',false,false,'MeshLambertMaterial'],
    ['Asema · cold','f6ecfb26c9e2ee8396e0a418e7b768bde925816e0218066f1dc088e15ab70f66',false,false,'MeshLambertMaterial'],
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
