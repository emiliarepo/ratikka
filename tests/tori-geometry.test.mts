import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute,BufferGeometry,Group,Mesh,MeshBasicMaterial,MeshLambertMaterial} from 'three'
const bytes=(array:ArrayBufferView)=>Buffer.from(array.buffer,array.byteOffset,array.byteLength)

test('Rautatientori retains pavilion, waiting-shelter, pavement and sign buffers',async()=>{
  const module:unknown=await import(new URL('../web/town/landmarks/tori/index.js',import.meta.url).href)
  assert.ok(module && typeof module==='object' && 'createTori' in module && typeof module.createTori==='function')
  const words:string[]=[]
  const context={fillText(text: string){words.push(String(text))},beginPath(){},arc(){},fill(){},roundRect(){},fillRect(){}}
  const doc=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement(){return {getContext(){return context}}},
  }})
  // Only a page paints its pictures late.
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:false})})
  let model:unknown
  try{
    model=module.createTori()
    // The signs are painted when they are read for the graphics card.
    assert.equal(words.length,0)
    if(model&&typeof model==='object'&&'group' in model&&model.group instanceof Group)for(const {material} of model.group.children as Mesh[])
      if(material instanceof MeshBasicMaterial)assert.ok(material.map?.image)
  }
  finally{
    Reflect.deleteProperty(globalThis,'matchMedia')
    if(doc)Object.defineProperty(globalThis,'document',doc)
    else Reflect.deleteProperty(globalThis,'document')
  }
  assert.equal(words.length,41)
  assert.deepEqual(words.slice(-8),['11','Rautatientori','Järnvägstorget','61 64','12','Rautatientori','Järnvägstorget','633N 643N'])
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
    assert.ok(geometry.index)
    hash.update(bytes(geometry.index.array))
    return [mesh.name,hash.digest('hex'),mesh.castShadow,mesh.receiveShadow,material.type,material.color.toArray()]
  })
  // Original render buffers and light colors at a matching dusk sample.
  assert.deepEqual(actual,[
    ['Tori · kioski ja katokset','c996727687dec70077857f36239326930f1e3f8d978a2549e99a3ad47f10be4b',true,true,'MeshLambertMaterial',[1,1,1]],
    ['Tori · lasi','b9b4dcad184175b68f1758940341bd36a2f2b1cbf21dabfceb272b5468c2261a',false,true,'MeshLambertMaterial',[1,1,1]],
    ['Tori · opasteet','9ad60f48e9fe59e1168d9d18841a6473f5ac92a597ecb7e6823eb54d4f603743',false,true,'MeshBasicMaterial',[1.0854,1.0854,1.0854]],
  ])
  model.dispose()
})
