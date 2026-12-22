import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute,BufferGeometry,Group,Mesh,MeshBasicMaterial,MeshLambertMaterial,Raycaster,Vector3,type Intersection} from 'three'

const bytes=(array:ArrayBufferView)=>Buffer.from(array.buffer,array.byteOffset,array.byteLength)

test('National Theatre retains its masonry, statue, signs and night colors', async()=>{
  const module:unknown=await import(new URL('../web/town/landmarks/teatteri/index.js',import.meta.url).href)
  assert.ok(module && typeof module==='object' && 'createTeatteri' in module && typeof module.createTeatteri==='function')
  const words:string[]=[]
  const doc=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement(){return {getContext(){return {fillText(text:string){words.push(text)}}}}},
  }})
  let model:unknown
  try{model=module.createTeatteri()}
  finally{
    if(doc)Object.defineProperty(globalThis,'document',doc)
    else Reflect.deleteProperty(globalThis,'document')
  }
  assert.deepEqual(words,['K A N S A L L I S T E A T T E R I','A L E K S I S   K I V I'])
  assert.ok(model && typeof model==='object' && 'group' in model && model.group instanceof Group)
  assert.ok('update' in model && typeof model.update==='function')
  assert.ok('dispose' in model && typeof model.dispose==='function')
  model.update({night:.42})

  model.group.updateMatrixWorld()
  for(const sign of [-1,1]){
    const direction=new Vector3(-sign,0,0).transformDirection(model.group.matrixWorld)
    const origin:Vector3=model.group.localToWorld(new Vector3(sign*12.72,19.22,-35.96))
    const hits:Intersection[]=new Raycaster(origin,direction,0,.0101).intersectObject(model.group)
    assert.equal(hits.length,1)
    assert.ok(Math.abs(hits[0].distance-.01)<.0001)
  }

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
  // Dusk sample with the stage ribs and statue base shared only once.
  assert.deepEqual(actual,[
    ['06c79d2d9cfcaa10a8bcc195bb4c9000d758fffd0ecadd75b0963e9eca36e3d5',true,true,'MeshLambertMaterial',stableLight([.01978,.015651873259690908,.012208345804510615])],
    ['b5605c2f9cbeaed1ff49d30267d71e23a72ad5a200ee942a70b80cd1d115ddc6',false,false,'MeshLambertMaterial',stableLight([.23520000000000002,.09955255597835669,.021887468059499558])],
    ['7a2ae8471f3812b7edf9b0daaaf9146d80e3bb27338d889f50306cb1a6e9f75a',false,false,'MeshLambertMaterial',stableLight([.9359999999999999,.443225480385596,.06764645223122454])],
    ['020828403b049aaf04db690b2396538df16f1009a88e98f8c2b41a459f89272f',true,true,'MeshLambertMaterial',stableLight([.00982952606668023,.02017244173549828,.015602360572062967])],
    ['5afdc248e070783e706be4d23361f3e395f1bdd9b4ba125903c9aee2e44888e6',false,false,'MeshBasicMaterial',null],
    ['bf9074168d6645b3e2ce0f839f5597082308c79b098afa3d74e1612eb5d65223',false,false,'MeshBasicMaterial',null],
  ])
  model.dispose()
})

// The same decoded sRGB value can differ by one double-precision ULP
// between supported Node versions. The geometry buffers stay exact.
function stableLight(channels:readonly number[]):number[]{
  return channels.map(channel=>Number(channel.toFixed(12)))
}
