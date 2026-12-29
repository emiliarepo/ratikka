import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute,BufferGeometry,DataTexture,Group,Mesh,MeshBasicMaterial,MeshStandardMaterial} from 'three'

const bytes=(array:ArrayBufferView)=>Buffer.from(array.buffer,array.byteOffset,array.byteLength)

test('University station retains its original stair, campus façade, signs and night colors', async()=>{
  const module:unknown=await import(new URL('../web/town/landmarks/yliopisto/index.js',import.meta.url).href)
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
    const attrs=Object.entries(geometry.attributes).sort(([a],[b])=>a.localeCompare(b))
    if(material instanceof MeshStandardMaterial){
      // Mesh emission order can change without changing any face. Keep exact
      // positions, normals, UVs and corner order (winding) for each triangle.
      const corners=geometry.index?.count??geometry.attributes.position.count
      assert.equal(corners%3,0)
      const triangles:string[]=[]
      for(let i=0;i<corners;i+=3){
        const components:Buffer[]=[]
        for(let corner=0;corner<3;corner++){
          const vertex=geometry.index?geometry.index.getX(i+corner):i+corner
          for(const [,attr] of attrs){
            assert.ok(attr instanceof BufferAttribute)
            const size=attr.itemSize*attr.array.BYTES_PER_ELEMENT
            components.push(bytes(attr.array).subarray(vertex*size,(vertex+1)*size))
          }
        }
        triangles.push(Buffer.concat(components).toString('hex'))
      }
      hash.update(triangles.sort().join('\n'))
    }else{
      for(const [name,attr] of attrs){
        assert.ok(attr instanceof BufferAttribute)
        hash.update(JSON.stringify([name,attr.itemSize,attr.count])).update(bytes(attr.array))
      }
      if(geometry.index)hash.update(bytes(geometry.index.array))
    }
    if(material instanceof MeshStandardMaterial)assert.ok(material.map instanceof DataTexture)
    if(material.map instanceof DataTexture){
      const texture:unknown=material.map.image
      assert.ok(texture && typeof texture==='object' && 'data' in texture && ArrayBuffer.isView(texture.data))
      if(material instanceof MeshStandardMaterial){
        const texHash=createHash('sha256').update(bytes(texture.data)).digest('hex')
        assert.equal(texHash,'2c39529557458efa072f1032dea3a5fe4394fa982d3c3b074de498bc75316f91')
      }else hash.update(bytes(texture.data))
    }
    return [hash.digest('hex'),mesh.castShadow,mesh.receiveShadow,material.type,
      material.color.toArray()]
  })
  // The street is at 6.2 m here. The brick stands in it on both sides of the big arch.
  const brick=model.group.children.at(-1)
  assert.ok(brick instanceof Mesh&&brick.geometry instanceof BufferGeometry)
  const {position,masonry}=brick.geometry.attributes
  for(const [x,z] of [[95.62,-181.9],[94.22,-160.2]]){
    let low=Infinity
    for(let i=0;i<position.count;i++)if(masonry.getX(i)&&Math.hypot(position.getX(i)-x,position.getZ(i)-z)<.4)low=Math.min(low,position.getY(i))
    assert.ok(low<6.1,`the brick at ${x}, ${z} ends at ${low}`)
  }
  // Original closed façade at a matching dusk sample; measured from the prior shipped model.
  assert.deepEqual(actual,[
    ['b678cf3c16cc509ebe59e2d3fe69a30f0cbadad2a15d659e79d9dd2d99f91c40',false,false,'MeshBasicMaterial',[1.2104,1.2104,1.2104]],
    ...Array.from({length:4},()=>['505ff7d07ffe614ab4a229d584d42b620f270f0b48101b13188da83267b41e5f',false,false,'MeshBasicMaterial',[1.2104,1.2104,1.2104]]),
    ['a0f126b2287df4715d88d3780ee6edac246a6f007453d2023ff392c08781ac3e',true,true,'MeshStandardMaterial',[1,1,1]],
  ])
  model.dispose()
})
