import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {BufferAttribute,BufferGeometry,Group,Mesh,MeshBasicMaterial,MeshLambertMaterial} from 'three'
const bytes=(array:ArrayBufferView)=>Buffer.from(array.buffer,array.byteOffset,array.byteLength)

test('Hakaniemi preserves the market hall, square pavilion and scheduled stalls as rendered',async()=>{
  const module:unknown=await import(new URL('../web/landmarks/halli/index.js',import.meta.url).href)
  assert.ok(module && typeof module==='object' && 'createHalli' in module && typeof module.createHalli==='function')
  const words:string[]=[]
  const gradient=()=>({addColorStop(){}})
  const context=new Proxy({fillText(text:string){words.push(text)},createLinearGradient:gradient,createRadialGradient:gradient},{
    get(target,key){return key in target?Reflect.get(target,key):()=>{}},
  })
  const doc=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement(){return {getContext(){return context}}},
  }})
  let model:unknown
  try{model=module.createHalli()}
  finally{
    if(doc)Object.defineProperty(globalThis,'document',doc)
    else Reflect.deleteProperty(globalThis,'document')
  }
  assert.equal(words[0],'HAKANIEMEN KAUPPAHALLI')
  assert.deepEqual(words.slice(3),['M  Hakaniemi   Hagnäs','C','C   SULJETTU   /   STÄNGD','MARJOJA','4,–','OMENIA','3,50','JUUREKSIA','2,–'])
  assert.ok(model && typeof model==='object' && 'group' in model && model.group instanceof Group)
  assert.ok('update' in model && typeof model.update==='function')
  assert.ok('dispose' in model && typeof model.dispose==='function')
  assert.ok('blocks' in model && typeof model.blocks==='function')
  model.update({night:.42,clock:29100,walker:{x:281,z:-1049}})
  assert.equal(model.blocks(281,-1049),false)
  model.update({night:.42,clock:29100})
  assert.equal(model.blocks(281,-1049),true)

  const actual: unknown[]=[]
  model.group.traverse(mesh=>{
    if(!(mesh instanceof Mesh))return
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
    actual.push([mesh.name,hash.digest('hex'),mesh.castShadow,mesh.receiveShadow,material.type,
      material instanceof MeshLambertMaterial ? material.emissiveIntensity : null,material.opacity])
  })
  // Original render buffers and light colors at a matching dusk sample.
  assert.deepEqual(actual,[
    ['Valo','767aeed911f8fae5d7883d34ac7896b2112eea4830d9963ea6997ee082e5ec14',false,true,'MeshBasicMaterial',null,.10079999999999999],
    ['Graniitti ja kupari','4fd9b4752358ed1d32c9bf91c55c47609d4b09945eaf2b11fdb0f944bd8b527d',true,true,'MeshLambertMaterial',1,1],
    ['Tiilimuuraus','caa0c3c15e17c8c4839daa5199db51ac4a8ecc610d007834480bff31e71af315',true,true,'MeshLambertMaterial',1,1],
    ['Ikkunat','c973774c1fc7855120a48125c338e3905723b368b29d7a7907c42e95c49d55ae',false,true,'MeshLambertMaterial',.357,1],
    ['Valokirjaimet','f0e4696f6003dbfbb080d7edfa721b1f37775968eb147e7019a96d3779347904',false,true,'MeshLambertMaterial',.897,1],
    ['Torikojut','d8450507df1d6e412b5265451f7b0072c87b455ac5d65c23fcf445c80f694ab5',true,true,'MeshLambertMaterial',1,1],
    ['Toritaulut','9c9e35be6dc8f70df71a85a5f5fed8565f542cc84314514b752404488ce95f95',false,true,'MeshLambertMaterial',.21439999999999998,1],
    ['Hakaniementori','79871a9d43031746cdb5c60f75d1237c8f42ffa997682d47f0ddd733b9fd42f6',true,true,'MeshLambertMaterial',1,1],
    ['Hakaniemi – Hagnäs C','84e672e9e3154d52cb0c7fb185e10247e15b8751364adb917e94a88c69cc06cd',false,true,'MeshLambertMaterial',.21439999999999998,1],
  ])
  model.dispose()
})
