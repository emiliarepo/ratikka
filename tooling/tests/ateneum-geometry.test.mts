import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute,BufferGeometry,Group,Mesh,MeshBasicMaterial,MeshLambertMaterial} from 'three'

const bytes=(array:ArrayBufferView)=>Buffer.from(array.buffer,array.byteOffset,array.byteLength)

test('Ateneum preserves the original masonry, windows, inscription and night colors', async()=>{
  const module:unknown=await import(new URL('../web/landmarks/ateneum/index.js',import.meta.url).href)
  assert.ok(module && typeof module==='object' && 'createAteneum' in module && typeof module.createAteneum==='function')
  const words:string[]=[]
  const doc=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement(){return {getContext(){return {fillText(text:string){words.push(text)}}}}},
  }})
  let model:unknown
  try{model=module.createAteneum()}
  finally{
    if(doc)Object.defineProperty(globalThis,'document',doc)
    else Reflect.deleteProperty(globalThis,'document')
  }
  assert.deepEqual(words,['CONCORDIA RES PARVAE CRESCUNT'])
  assert.ok(model && typeof model==='object' && 'group' in model && model.group instanceof Group)
  assert.ok('update' in model && typeof model.update==='function')
  assert.ok('dispose' in model && typeof model.dispose==='function')
  model.update({night:.42})

  const actual=model.group.children.map(mesh=>{
    assert.ok(mesh instanceof Mesh)
    const geometry:unknown=mesh.geometry,material:unknown=mesh.material
    assert.ok(geometry instanceof BufferGeometry)
    assert.ok(material instanceof MeshLambertMaterial || material instanceof MeshBasicMaterial)
    const hash=createHash('sha256')
    for(const [name,attr] of Object.entries(geometry.attributes).sort(([a],[b])=>a.localeCompare(b))){
      assert.ok(attr instanceof BufferAttribute)
      hash.update(JSON.stringify([name,attr.itemSize,attr.count])).update(bytes(attr.array))
    }
    if(geometry.index)hash.update(bytes(geometry.index.array))
    return [hash.digest('hex'),mesh.castShadow,mesh.receiveShadow,material.type,
      material instanceof MeshLambertMaterial ? stableLight(material.emissive.toArray()) : null]
  })
  // Original JavaScript model at a matching dusk sample.
  assert.deepEqual(actual,[
    ['1ff3450c3edafd17b2612d1c9b3535b144aef12211655fa2a3d9639f6adcacb0',true,true,'MeshLambertMaterial',stableLight([.019100000000000002,.015715207908895565,.012441847674584346])],
    ['2eeb717192b4f04100b66f69deb87f5bac58a805656224b0c4d3fae9867318a8',false,false,'MeshLambertMaterial',stableLight([.2142,.09776324116315664,.025605131273092205])],
    ['58fd33c326873bbe533f8f51c4b2a2c152b36946ec9c265ff6f76891f1fae9f8',false,false,'MeshLambertMaterial',stableLight([.00476366364349149,.008324572968323908,.012603500600154414])],
    ['aa4a5f051e94b21fbf75b9e62feaf4fef147e4d8f3e6932a670a8b8ee30cf395',false,false,'MeshBasicMaterial',null],
  ])
  model.dispose()
})

// The same decoded sRGB value can differ by one double-precision ULP
// between supported Node versions. The geometry buffers stay exact.
function stableLight(channels:readonly number[]):number[]{
  return channels.map(channel=>Number(channel.toFixed(12)))
}
