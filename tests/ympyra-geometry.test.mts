import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute,BufferGeometry,Group,Mesh,MeshBasicMaterial,MeshStandardMaterial} from 'three'
const bytes=(array:ArrayBufferView)=>Buffer.from(array.buffer,array.byteOffset,array.byteLength)

test('Ympyrätalo keeps its graded arcades, glass panels and original cylindrical signs',async()=>{
  const module:unknown=await import(new URL('../web/town/landmarks/ympyra/index.js',import.meta.url).href)
  assert.ok(module && typeof module==='object' && 'createYmpyra' in module && typeof module.createYmpyra==='function')
  const words:string[]=[]
  const doc=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement(){return {getContext(){return {setTransform(){},fillText(text:string){words.push(text)}}}}},
  }})
  let model:unknown
  try{model=module.createYmpyra()}
  finally{
    if(doc)Object.defineProperty(globalThis,'document',doc)
    else Reflect.deleteProperty(globalThis,'document')
  }
  assert.deepEqual(words,['YMPYRÄTALO','APTEEKKI','KAHVILA','18'])
  assert.ok(model && typeof model==='object' && 'group' in model && model.group instanceof Group)
  assert.ok('update' in model && typeof model.update==='function')
  assert.ok('dispose' in model && typeof model.dispose==='function')
  model.update({night:.42})

  const actual=model.group.children.map(mesh=>{
    assert.ok(mesh instanceof Mesh)
    const geometry:unknown=mesh.geometry,material:unknown=mesh.material
    assert.ok(geometry instanceof BufferGeometry)
    assert.ok(material instanceof MeshStandardMaterial || material instanceof MeshBasicMaterial)
    const hash=createHash('sha256')
    for(const [name,attr] of Object.entries(geometry.attributes).sort(([a],[b])=>a.localeCompare(b))){
      assert.ok(attr instanceof BufferAttribute)
      hash.update(JSON.stringify([name,attr.itemSize,attr.count])).update(bytes(attr.array))
    }
    assert.ok(geometry.index)
    hash.update(bytes(geometry.index.array))
    return [hash.digest('hex'),mesh.castShadow,mesh.receiveShadow,material.type,material.color.toArray()]
  })
  // Original geometry buffers and light colors at a matching dusk sample.
  assert.deepEqual(actual,[
    ['551df4ae8d231f8b48a2d2c903cea51e779d37ed69ad894d88e4ab1b44a4a4a2',true,true,'MeshStandardMaterial',[1,1,1]],
    ['cbc90a574837da6ea25818a42778bcdee87303b942563521b011a58e89824d27',false,false,'MeshBasicMaterial',[1.038,1.038,1.038]],
  ])
  model.dispose()
})
