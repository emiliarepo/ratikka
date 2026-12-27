import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute, BufferGeometry, CanvasTexture, Group, Mesh, MeshStandardMaterial} from 'three'

const bytes=(array: ArrayBufferView)=>Buffer.from(array.buffer,array.byteOffset,array.byteLength)

test('Korkeasaari preserves all six rendered batches and its generated atlas, roof and glass textures', async () => {
  const module:unknown=await import(new URL('../web/town/landmarks/zoo/index.js',import.meta.url).href)
  assert.ok(module && typeof module==='object' && 'createZoo' in module)
  assert.ok(typeof module.createZoo==='function')
  const paint={labels:0,rectangles:0,paths:0,colors:0}
  const mockContext={
    fillText(){paint.labels++},
    fillRect(){paint.rectangles++},
    createLinearGradient(){return {addColorStop(){paint.colors++}}},
    beginPath(){},moveTo(){},lineTo(){},fill(){paint.paths++},
  }
  const doc=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement(){return {width:0,height:0,getContext(){return {...mockContext}}}},
  }})
  let model:unknown
  try{
    model=module.createZoo({ground:(x: number,z: number)=>4.8+.014*(x-2050)-.02*(z+770)})
  }finally{
    if(doc)Object.defineProperty(globalThis,'document',doc)
    else Reflect.deleteProperty(globalThis,'document')
  }
  assert.deepEqual(paint,{labels:10,rectangles:7902,paths:700,colors:6})
  assert.ok(model && typeof model==='object' && 'group' in model && model.group instanceof Group)
  assert.ok('update' in model && typeof model.update==='function')
  assert.ok('dispose' in model && typeof model.dispose==='function')
  model.update({night:.42})

  let geometriesDisposed=0,materialsDisposed=0,texturesDisposed=0
  const actual=model.group.children.map(mesh=>{
    assert.ok(mesh instanceof Mesh)
    const geometry:unknown=mesh.geometry,material:unknown=mesh.material
    assert.ok(geometry instanceof BufferGeometry && material instanceof MeshStandardMaterial)
    geometry.addEventListener('dispose',()=>geometriesDisposed++)
    material.addEventListener('dispose',()=>materialsDisposed++)
    const hash=createHash('sha256')
    for(const [name,attr] of Object.entries(geometry.attributes).sort(([a],[b])=>a.localeCompare(b))){
      assert.ok(attr instanceof BufferAttribute)
      hash.update(JSON.stringify([name,attr.itemSize,attr.count])).update(bytes(attr.array))
    }
    assert.ok(geometry.index)
    hash.update(bytes(geometry.index.array))
    const {map}=material
    if(map){
      assert.ok(map instanceof CanvasTexture)
      map.addEventListener('dispose',()=>texturesDisposed++)
    }
    const canvas:unknown=map?.image
    const width=canvas && typeof canvas==='object' && 'width' in canvas ? canvas.width : 0
    const height=canvas && typeof canvas==='object' && 'height' in canvas ? canvas.height : 0
    return [hash.digest('hex'),mesh.castShadow,mesh.receiveShadow,width,height,material.emissiveIntensity,material.opacity]
  })
  // Existing browser-path geometry and material state, with a stubbed 2D context.
  assert.deepEqual(actual,[
    ['450f5e19135f847e1c40bb256f6c0e29348db3e252a4e71fe5d94d82c8deb963',false,true,0,0,.30579999999999996,1],
    ['51533f6c427fd03877ee8a64608a8de685106392d86caed210aa8a221fdc45dd',true,true,0,0,1,1],
    ['334f8060b2548bc9037867632a45a7525a1a6713a77ce7112c3cafda02778590',false,true,1024,256,1,.47719999999999996],
    ['4695a7c3c9f5b01b913c71573b4bf8b3ee5683c804bb03737e3872dde6bc1266',false,true,0,0,2.4659999999999997,1],
    ['a9a6aa5925ed5381fd3fc80b33d595ae70518f91caba359112aba9b5e78504c5',false,true,1024,1280,1,1],
    ['7389989986b57d5670ec611f412980f7a0aabdb2ebc01e8d58077f45c8a8f272',false,true,256,256,1,1],
  ])
  model.dispose()
  assert.equal(geometriesDisposed,6)
  assert.equal(materialsDisposed,6)
  assert.equal(texturesDisposed,3)
  assert.equal(model.group.children.length,0)
})

test('the approach samples the foundation together and finishes the roof over several turns',async()=>{
  const {zooSteps,hall,security}=await import('../web/town/landmarks/zoo/index.js')
  let reads=0,steps=0
  const making=zooSteps({ground(){reads++;return 5}})
  let next=making.next()
  assert.equal(next.done,false)
  assert.equal(reads,hall.length+security.length)
  while(!next.done){
    steps++
    next=making.next()
  }
  assert.equal(reads,hall.length+security.length,'no further reads of a tile that might have left')
  assert.ok(steps>1)
  assert.equal(next.value.group.children.length,4)
  next.value.dispose()
})
