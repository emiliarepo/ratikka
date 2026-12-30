import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute,BufferGeometry,DataTexture,Group,InstancedMesh,Material,Mesh} from 'three'

const fixture={
  tracks:[{track:1,side:-1,points:[[6,-264],[6,-500]],stop:[6,-287],end:-500}],
  spans:[['deck',1,-264,-500,-3,-3,4.2,4.2],['bed',1,-264,-500,4.2,4.2,8,8]],
  branches:[],supports:[[0,-299,.56]],
  pads:[{x:6,z:-340,platformX:2.1,bufferZ:-287}],
}
const bytes=(array:ArrayBufferView)=>Buffer.from(array.buffer,array.byteOffset,array.byteLength)

test('yard keeps rail, platform, sleeper and catenary geometry with original textures', async()=>{
  const models:unknown=await import(new URL('../web/town/landmarks/yard/index.js',import.meta.url).href)
  const wires:unknown=await import(new URL('../web/town/landmarks/yard/line.js',import.meta.url).href)
  assert.ok(models && typeof models==='object' && 'createYard' in models && typeof models.createYard==='function')
  assert.ok(wires && typeof wires==='object' && 'traction' in wires && typeof wires.traction==='function')
  const yard:unknown=models.createYard(fixture)
  const overhead:unknown=wires.traction(new Group(),fixture)
  assert.ok(yard && typeof yard==='object' && 'group' in yard && yard.group instanceof Group)
  assert.ok('dispose' in yard && typeof yard.dispose==='function')
  assert.ok(overhead && typeof overhead==='object' && 'mesh' in overhead && 'bases' in overhead)
  // The sleepers come in rows, so that only those in view are drawn. All together they lie where they always did.
  const rows=yard.group.children.filter(o=>o instanceof InstancedMesh),places=rows.flatMap(({count,instanceMatrix:{array}})=>
    Array.from({length:count},(_,i)=>[...array.slice(i*16,i*16+16)].join())).sort()
  assert.equal(places.length,387)
  assert.equal(createHash('sha256').update(places.join('|')).digest('hex'),'fbbf411d84a08c41305e12474752aa27e5a1b887880466c8c3b2801272a7f4da')
  assert.ok(rows.length>1&&rows.every(({userData})=>userData.still===true))
  const actual=[...yard.group.children.filter(o=>!(o instanceof InstancedMesh)),overhead.mesh].map(mesh=>{
    assert.ok(mesh instanceof Mesh)
    const geometry:unknown=mesh.geometry,material:unknown=mesh.material
    assert.ok(geometry instanceof BufferGeometry && material instanceof Material)
    const hash=createHash('sha256')
    for(const [name,attr] of Object.entries(geometry.attributes).sort(([a],[b])=>a.localeCompare(b))){
      assert.ok(attr instanceof BufferAttribute)
      hash.update(JSON.stringify([name,attr.itemSize,attr.count])).update(bytes(attr.array))
    }
    if(geometry.index)hash.update(bytes(geometry.index.array))
    if('map' in material && material.map instanceof DataTexture){
      const image:unknown=material.map.image
      assert.ok(image && typeof image==='object' && 'data' in image && ArrayBuffer.isView(image.data))
      hash.update(bytes(image.data))
    }
    return [hash.digest('hex'),mesh.castShadow,mesh.receiveShadow,material.type]
  })
  // Yard buffers including the new rail profile and texture pixels.
  assert.deepEqual(actual,[
    ['b6a976108ed45245d92478dd9f1eb4996482c3c889c418d29376b1cd40277ed7',false,true,'MeshPhongMaterial'],
    ['bc692cf4c7c5b0aedbcd2edacc507c5b31f616d2f90d2049e71656c3f52cea26',false,true,'MeshPhongMaterial'],
    ['991b95518e856ad958a54d24332e1780afd776a6a49ce07f4a1e9d8b7824611f',false,true,'MeshPhongMaterial'],
    ['7a536d8d9195a265dc89551ac5cf3f6697d294e7fcd71d3b771ab5032b921282',false,true,'MeshPhongMaterial'],
    ['3f9e4d3f3c1c504bd8d2a381f4a9bb9e7b47cd9a6854c872a7be3f99ad66c28a',false,true,'MeshLambertMaterial'],
  ])
  assert.equal(createHash('sha256').update(JSON.stringify(overhead.bases)).digest('hex'),
    '35b27bbb08086f6da3a837bf01b48117f23ce33ab04a722e086674a8b262f98b')
  yard.dispose()
})
