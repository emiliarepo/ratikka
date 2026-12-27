import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Group,Vector3} from 'three'

const fixture=new URL('../web/city/paths.rc',import.meta.url)
const facadeNames=['Helsingin päärautatieasema','Kansallisteatteri','Elielinaukio 5']

test('station map can warm and retire a terminus without a compiled railway yard',async()=>{
  const terminal=await createTerminal()
  assert.deepEqual(names(terminal.models),[])
  terminal.update({night:.42,clock:29100,hour:8},new Vector3(-270,4.1,-226))
  assert.deepEqual(names(terminal.models),[...facadeNames,'Elielinaukio · bussiterminaali','Päärautatieaseman laiturikatos'])
  assert.deepEqual(terminal.stock,[])
  assert.equal(terminal.surface(-270,-226,4.1),null)
  terminal.update({night:0,clock:29200,hour:8},new Vector3(1500,4.1,-226))
  assert.deepEqual(names(terminal.models),facadeNames)
  terminal.update({night:0,clock:29201,hour:8},new Vector3(3000,4.1,-226))
  assert.deepEqual(terminal.group.children,[])
  terminal.update({night:.42,clock:29202,hour:8},new Vector3(-270,4.1,-226))
  assert.deepEqual(names(terminal.models).slice(0,3),facadeNames)
  terminal.dispose()
  assert.equal(terminal.group.children.length,0)
})

test('compiled railway yard keeps its trains, support collision and mobile retirement',{skip:!existsSync(fixture)},async()=>{
  const decoded:unknown=JSON.parse(gunzipSync(readFileSync(fixture)).toString())
  assert.ok(decoded && typeof decoded==='object' && 'yard' in decoded)
  const data=decoded.yard
  assert.ok(data && typeof data==='object' && 'supports' in data && Array.isArray(data.supports))
  const support:unknown=data.supports[0]
  assert.ok(Array.isArray(support) && typeof support[0]==='number' && typeof support[1]==='number')
  const terminal=await createTerminal(data)
  assert.deepEqual(names(terminal.models),[])
  terminal.update({night:.42,clock:29100,hour:8},new Vector3(-270,4.1,-226))
  assert.deepEqual(names(terminal.models),[...facadeNames,'Elielinaukio · bussiterminaali',
    'Päärautatieaseman laiturikatos','Helsinki Central • Raiteet 1–19'])
  assert.ok(terminal.travellers instanceof Group)
  assert.equal(terminal.travellers.parent,terminal.group)
  assert.ok(Array.isArray(terminal.stock))
  assert.deepEqual(terminal.stock.map((entry:unknown)=>{
    assert.ok(entry && typeof entry==='object' && 'pad' in entry && 'sm5' in entry)
    const {pad,sm5}=entry
    assert.ok(pad && typeof pad==='object' && 'track' in pad)
    assert.ok(sm5 && typeof sm5==='object' && 'group' in sm5 && sm5.group instanceof Group)
    assert.equal(sm5.group.visible,true)
    return [pad.track,sm5.group.name]
  }),[
    [2,'Sm5 60 · K Kerava'],[5,'Sm5 36 · I Lentoasema'],[7,'Sm4 7 · R Riihimäki'],
    [10,'Sm5 79 · P Lentoasema'],[13,'Sm5 11 · E Kauklahti'],[15,'Sm5 51 · U Kirkkonummi'],
    [18,'Sm5 63 · A Leppävaara'],
  ])
  const rails=terminal.group.getObjectByName('Helsinki Central • Raiteet 1–19')
  assert.ok(rails)
  const p=rails.localToWorld(new Vector3(support[0],0,support[1]))
  const hit:unknown=terminal.surface(p.x,p.z,4.1)
  assert.ok(hit && typeof hit==='object' && 'kind' in hit && 'blocked' in hit)
  assert.equal(hit.kind,'support')
  assert.equal(hit.blocked,true)

  terminal.update({night:0,clock:29200,hour:8},new Vector3(1500,4.1,-226))
  assert.deepEqual(terminal.stock,[])
  assert.equal(terminal.travellers,undefined)
  assert.deepEqual(names(terminal.models),facadeNames)
  terminal.dispose()
  assert.equal(terminal.group.children.length,0)
})

function names(models: unknown){
  assert.ok(Array.isArray(models))
  return models.map((model: unknown)=>{
    assert.ok(model && typeof model==='object' && 'group' in model && model.group instanceof Group)
    assert.equal(model.group.visible,true)
    return model.group.name
  })
}

async function createTerminal(data?:unknown){
  const module:unknown=await import(new URL('../web/scene/central-station.js',import.meta.url).href)
  assert.ok(module && typeof module==='object' && 'createTerminus' in module && typeof module.createTerminus==='function')
  const gradient=()=>({addColorStop(){}})
  const context=new Proxy({measureText(text:string){return {width:text.length*58}},createLinearGradient:gradient,createRadialGradient:gradient},{
    get(target,key){return key in target?Reflect.get(target,key):()=>{}},
  })
  const doc=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement(){return {getContext(){return context}}},
  }})
  // Canvas atlases are built lazily when the mobile camera enters the area.
  try{
    const terminal:unknown=module.createTerminus(data,1,true)
    assert.ok(terminal && typeof terminal==='object' && 'group' in terminal && terminal.group instanceof Group)
    assert.ok('models' in terminal && 'stock' in terminal && 'travellers' in terminal)
    assert.ok('surface' in terminal && typeof terminal.surface==='function')
    assert.ok('update' in terminal && typeof terminal.update==='function')
    assert.ok('dispose' in terminal && typeof terminal.dispose==='function')
    const update=terminal.update
    return {group:terminal.group,surface:terminal.surface,dispose:terminal.dispose,
      get models(){return terminal.models},
      get stock(){return terminal.stock},
      get travellers(){return terminal.travellers},
      update(ctx: unknown,position: Vector3){
        const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
        Object.defineProperty(globalThis,'document',{configurable:true,value:{
          createElement(){return {getContext(){return context}}},
        }})
        try{update(ctx,position)}
        finally{restore(previous)}
      },
    }
  }finally{restore(doc)}
}

function restore(doc: PropertyDescriptor | undefined){
  if(doc)Object.defineProperty(globalThis,'document',doc)
  else Reflect.deleteProperty(globalThis,'document')
}
