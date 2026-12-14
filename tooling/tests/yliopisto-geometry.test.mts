import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute,BufferGeometry,DataTexture,Group,Mesh,MeshBasicMaterial,MeshStandardMaterial} from 'three'

const bytes=(array:ArrayBufferView)=>Buffer.from(array.buffer,array.byteOffset,array.byteLength)

test('University station retains its original stair, campus façade, signs and night colors', async()=>{
  const module:unknown=await import(new URL('../web/landmarks/yliopisto/index.js',import.meta.url).href)
  assert.ok(module && typeof module==='object' && 'createYliopisto' in module && typeof module.createYliopisto==='function')
  const words:string[]=[]
  const doc=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement(){return {getContext(){return {fillRect(){},fillText(text:string){words.push(text)}}}}},
  }})
  let model:unknown
  try{model=module.createYliopisto()}
  finally{
    if(doc)Object.defineProperty(globalThis,'document',doc)
    else Reflect.deleteProperty(globalThis,'document')
  }
  assert.deepEqual(words,['M  Helsingin yliopisto    Helsingfors universitet','A','↕','M'])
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
    if(geometry.index)hash.update(bytes(geometry.index.array))
    if(material.map instanceof DataTexture){
      const texture:unknown=material.map.image
      assert.ok(texture && typeof texture==='object' && 'data' in texture && ArrayBuffer.isView(texture.data))
      hash.update(bytes(texture.data))
    }
    return [hash.digest('hex'),mesh.castShadow,mesh.receiveShadow,material.type,
      material.color.toArray()]
  })
  // Original JavaScript model at a matching dusk sample.
  assert.deepEqual(actual,[
    ['b678cf3c16cc509ebe59e2d3fe69a30f0cbadad2a15d659e79d9dd2d99f91c40',false,false,'MeshBasicMaterial',[1.2104,1.2104,1.2104]],
    ...Array.from({length:4},()=>['505ff7d07ffe614ab4a229d584d42b620f270f0b48101b13188da83267b41e5f',false,false,'MeshBasicMaterial',[1.2104,1.2104,1.2104]]),
    ['a1eaab8f9c894b4628a80dac4db69b83b4e91a075111f773440e0d36a4cc756f',true,true,'MeshStandardMaterial',[1,1,1]],
  ])
  model.dispose()
})
