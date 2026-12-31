import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Group,Mesh,MeshBasicMaterial,MeshLambertMaterial} from 'three'

test('Hakaniemi preserves the market hall, square pavilion and scheduled stalls as rendered',async()=>{
  const module:unknown=await import(new URL('../web/town/landmarks/halli/index.js',import.meta.url).href)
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
    const {position}=geometry.attributes
    assert.ok(position.count>0&&geometry.index)
    assert.ok(Array.from(position.array).every(Number.isFinite))
    actual.push([mesh.name,mesh.castShadow,mesh.receiveShadow,material.type,
      material instanceof MeshLambertMaterial ? material.emissiveIntensity : null,material.opacity])
  })
  // Surfaces, shadows and light levels at a matching dusk sample.
  assert.deepEqual(actual,[
    ['Valo',false,true,'MeshBasicMaterial',null,.10079999999999999],
    ['Graniitti ja kupari',true,true,'MeshLambertMaterial',1,1],
    ['Tiilimuuraus',true,true,'MeshLambertMaterial',1,1],
    ['Ikkunat',false,true,'MeshLambertMaterial',.357,1],
    ['Valokirjaimet',false,true,'MeshLambertMaterial',.897,1],
    ['Torikojut',true,true,'MeshLambertMaterial',1,1],
    ['Toritaulut',false,true,'MeshLambertMaterial',.21439999999999998,1],
    ['Hakaniementori',true,true,'MeshLambertMaterial',1,1],
    ['Hakaniemi – Hagnäs C',false,true,'MeshLambertMaterial',.21439999999999998,1],
    ['Hakaniemen metron lasit',true,true,'MeshLambertMaterial',1,1],
  ])
  model.dispose()
})
