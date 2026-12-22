import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute,BufferGeometry,CanvasTexture,Group,Mesh,MeshBasicMaterial,MeshPhongMaterial} from 'three'

const bytes=(array:ArrayBufferView)=>Buffer.from(array.buffer,array.byteOffset,array.byteLength)

test('Eliel keeps its office façades, rail supports, window tint and sign atlas', async()=>{
  const module:unknown=await import(new URL('../web/town/landmarks/eliel/index.js',import.meta.url).href)
  assert.ok(module && typeof module==='object' && 'createEliel' in module && typeof module.createEliel==='function')
  const words:string[]=[]
  const context={measureText(text:string){return {width:text.length*58}},save(){},restore(){},scale(){},fillText(text:string){words.push(text)}}
  const doc=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement(){return {width:0,height:0,getContext(){return context}}},
  }})
  let model:unknown
  try{
    model=module.createEliel([[-103.7,-202,.51],[-118.2,-205,.42]])
  }finally{
    if(doc)Object.defineProperty(globalThis,'document',doc)
    else Reflect.deleteProperty(globalThis,'document')
  }
  assert.deepEqual(words,['AUKIO 5','ELIELIN','CAFÉ','Elielinaukio 5 B','5'])
  assert.ok(model && typeof model==='object' && 'group' in model && model.group instanceof Group)
  assert.ok('update' in model && typeof model.update==='function')
  assert.ok('dispose' in model && typeof model.dispose==='function')
  model.update({night:.42})

  let geometriesDisposed=0,materialsDisposed=0,texturesDisposed=0
  const actual=model.group.children.map(mesh=>{
    assert.ok(mesh instanceof Mesh)
    const geometry:unknown=mesh.geometry,material:unknown=mesh.material
    assert.ok(geometry instanceof BufferGeometry)
    assert.ok(material instanceof MeshPhongMaterial || material instanceof MeshBasicMaterial)
    geometry.addEventListener('dispose',()=>geometriesDisposed++)
    material.addEventListener('dispose',()=>materialsDisposed++)
    if(material.map){
      assert.ok(material.map instanceof CanvasTexture)
      material.map.addEventListener('dispose',()=>texturesDisposed++)
    }
    const hash=createHash('sha256')
    for(const [name,attr] of Object.entries(geometry.attributes).sort(([a],[b])=>a.localeCompare(b))){
      assert.ok(attr instanceof BufferAttribute)
      hash.update(JSON.stringify([name,attr.itemSize,attr.count])).update(bytes(attr.array))
    }
    assert.ok(geometry.index)
    hash.update(bytes(geometry.index.array))
    return [mesh.name,hash.digest('hex'),mesh.castShadow,mesh.receiveShadow,material.type,material.color.toArray()]
  })
  // Geometry buffers after panel clipping and light colors at a matching dusk sample.
  assert.deepEqual(actual,[
    ['Kiviverhous ja runko','6e5ee13d8220517d80183c5dffba806768e6830d80a1b245c2d4acc974156fde',true,true,'MeshPhongMaterial',[1,1,1]],
    ['Lasiseinät ja ikkunat','2a206113bc1a94dab4b713a7862f243b8472fc0e5d3d4c1ccd17f005a9293461',false,true,'MeshPhongMaterial',[1,1,1]],
    ['Sisäänkäynnin valot','9c1042b04645db3bdca80b24dd6fb1e4c5c93c7dd1603ffd218c93d262b427ad',false,true,'MeshBasicMaterial',[.8648,.8648,.8648]],
    ['Elielinaukio 5 • opasteet','48719fca2dfa638b5fc37935b1aa15c1703a22bedea07326be727f07d7f268a4',false,true,'MeshBasicMaterial',[1.0166,1.0166,1.0166]],
  ])
  model.dispose()
  assert.equal(geometriesDisposed,4)
  assert.equal(materialsDisposed,4)
  assert.equal(texturesDisposed,1)
  assert.equal(model.group.children.length,0)
})
