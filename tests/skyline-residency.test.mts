import {colour,number,pair} from '../web/render/gpu/nodes.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,Group,Mesh,type BufferGeometry} from 'three'
import {makeHorizon} from '../web/town/buildings/index.js'
import {packSurface} from '../web/render/packed.js'
import {openingData} from '../web/town/buildings/solid/openings.js'
import {CityView} from '../web/scene/city.js'
import {distantCity,type HorizonData} from '../web/town/ground/distant.js'

const block=(id:string):HorizonData['skyline'][string][number]=>[0,20,'office',[0,0,10,0,10,10,0,10],id,5]
const build=(data:HorizonData,flora:Parameters<typeof distantCity>[2],stream:boolean)=>distantCity(data,{u:{skyMid:colour(),horizon:colour(),unaided:number(),night:number(),snow:number(),awake:pair(1,1),shutter:number(1)}},flora,()=>0x847378,()=>0x3c8475,stream)

test('distant neighbourhoods retain the same tree and building draw boundary across jumps',()=>{
  let canopies=0,disposed=0
  const flora={makeTile(items:Parameters<Parameters<typeof distantCity>[2]['makeTile']>[0],lod:number){
    assert.equal(items.length,1)
    assert.equal(lod,2)
    const group=new Group()
    group.add(new Mesh())
    canopies++
    group.userData.dispose=()=>{canopies--}
    return group
  }}
  const tree=Buffer.from(new Int16Array([500,310,400,687,2]).buffer).toString('base64')
  const data={skyline:{'0_0':[block('town')],'20_0':[block('park')]},crowns:{'0_0':tree,'20_0':tree}}
  const h=build(data,flora,true),active=new Map()
  assert.equal(h.root.children.length,0)
  function shift(dx:number){h.update(96+dx,96,active,1450,true)}
  shift(1470)
  const first=h.root.children[0]
  assert.ok(first instanceof Mesh)
  assert.equal(first.visible,false)
  first.geometry.addEventListener('dispose',()=>disposed++)
  shift(1449)
  assert.equal(first.visible,true)
  assert.equal(h.trees.children[0].children[0].renderOrder,2)
  h.hide('0_0')
  assert.equal(first.visible,false)
  h.flush(true)
  assert.equal(h.trees.children.length,0)
  assert.equal(canopies,0)
  shift(1530)
  assert.equal(h.root.children[0],first)
  shift(20*192)
  assert.equal(disposed,1)
  assert.equal(canopies,1)
  assert.equal(h.root.children.length,1)
  shift(0)
  assert.equal(canopies,1)
  assert.notEqual(h.root.children[0],first)
  const reloaded=h.root.children[0]
  assert.ok(reloaded instanceof Mesh)
  assert.deepEqual(reloaded.geometry.attributes.position.array,first.geometry.attributes.position.array)
})

test('far houses are built a house at a time, before their place comes into view',()=>{
  const flora={makeTile:()=>new Group()},houses=Array.from({length:6},(_,i)=>block('home'+i))
  const data={skyline:{'0_0':houses,'0_-1':houses,'40_0':houses}},active=new Map()
  // The first two places come into view at 1450 m and are built from 1514 m.
  const early=96-1480,seen=96-1400
  const city=(x:number,limit?:number,whole?:boolean)=>{
    const h=build(data,flora,true)
    h.update(x,0,active,1450,true,limit,whole)
    return h
  }
  const shape=(h:ReturnType<typeof build>)=>{
    h.update(seen,0,active,1450)
    return h.root.children.map(mesh=>{
      assert.ok(mesh instanceof Mesh&&mesh.visible)
      return mesh.geometry.attributes.position.array
    })
  }
  const all=city(early)
  assert.equal(all.root.children.length,2,'without a limit everything in reach stands at once')
  const h=city(early,0)
  assert.equal(h.begun,true)
  let looks=0
  for(;!h.root.children.length&&looks<100;looks++)assert.equal(h.pump(0,1),h.root.children.length>0)
  assert.ok(looks>=houses.length,'one step never holds more than a house')
  while(h.root.children.length<2&&looks++<200)h.pump(0,1)
  assert.equal(h.begun,false)
  assert.deepEqual(shape(h),shape(all))
  // Whoever turns away in the middle of a place never sees it, and it starts again on the way back.
  const back=city(early,0)
  back.update(40*192,0,active,1450,true,0)
  assert.equal(back.root.children.length,1)
  assert.deepEqual(shape(back),shape(all))
  // A place that should be in view already does not wait.
  const late=city(early,0)
  late.update(seen,0,active,1450,true,0)
  assert.equal(late.root.children.length,1)
  assert.equal(late.pump(0,1),true)
  assert.equal(late.root.children.length,2)
  // A fast train gets a whole place at a time.
  const fast=city(early,0,true)
  assert.equal(fast.root.children.length,1)
  assert.equal(fast.begun,false)
})

test('the nearest far houses that show are built first, and hidden ones last',()=>{
  const places=['9_0','2_0','-6_0','0_0','4_0'],skyline=Object.fromEntries(places.map(key=>[key,[block(key)]]))
  const h=build({skyline},{makeTile:()=>new Group()},true),active=new Map([['0_0',{}]]) as unknown as Parameters<typeof h.update>[2]
  h.update(96,96,active,2600,true,0)
  const order:string[]=[]
  for(let i=0;i<100&&order.length<places.length;i++){
    for(const [key,row] of h.byKey)if(row.resident&&!order.includes(key))order.push(key)
    h.pump(0,1)
  }
  assert.deepEqual(order,['2_0','4_0','-6_0','9_0','0_0'])
})

test('a skyline behind a loaded street keeps its budget until the street leaves',()=>{
  const h=build({skyline:{'0_0':[block('home')]}},{makeTile:()=>new Group()},true)
  h.update(96,96,new Set(['0_0']),1450,false,0)
  assert.equal(h.root.children.length,0)
  assert.equal(h.pump(0,1),false)
  h.update(96,96,new Set(),1450,false,0)
  assert.equal(h.root.children.length,1)
  assert.equal(h.root.children[0].visible,true)
})

test('landmark fallbacks follow the active model after repeated releases',()=>{
  const data={skyline:{'0_0':[block('b881279'),block('b831889'),block('home')]}}
  const h=build(data,{makeTile(){throw Error('No canopy is expected in this fixture')}},true),city={active:new Map()}
  for(let i=0;i<3;i++){
    h.update(0,0,city.active,1450)
    h.syncModels(city)
    assert.deepEqual(h.root.children.map(m=>m.visible),[true,true,true])
    h.syncModels({...city,zoo:{group:{visible:true}},piers:{}})
    assert.deepEqual(h.root.children.map(m=>m.visible),[false,false,true])
    h.update(3600,0,city.active,1450)
    h.syncModels(city)
    assert.equal(h.root.children.length,0)
  }
})

test('Light preserves every triangle corner, crease and opening in a mixed skyline batch',()=>{
  const items:HorizonData['skyline'][string][number][]=[]
  const raw=Buffer.from(new Int16Array([
    0,0,0,1100,0,0,1100,1200,0, 0,0,0,1100,1200,0,0,1200,0,
  ]).buffer).toString('base64')
  for(let i=0;i<40;i++){
    const x=12*i
    items.push([-1.8,12,'office',[x,0,x+10,0,x+10,10,x,10],'ring'+i,i])
    items.push([-1.8,12,'office',[],'wall'+i,i,null,3,raw])
  }
  function geometry(stream:boolean):BufferGeometry{
    const h=makeHorizon({skyline:{'0_0':items}},
      {u:{skyMid:colour(),horizon:colour(),unaided:number(),night:number(),snow:number(),awake:pair(1,1),shutter:number(1)}},{makeTile:()=>new Group()},stream)
    h.update(96,96,new Set(),1000)
    assert.equal(h.root.children.length,1)
    const mesh=h.root.children[0]
    assert.ok(mesh instanceof Mesh)
    return mesh.geometry
  }
  const original=geometry(false),light=geometry(true)
  packSurface(original)
  const indices=light.index
  assert.ok(indices)
  assert.equal(indices.count,original.attributes.position.count)
  assert.ok(light.attributes.position.count<indices.count)
  for(const [name,attr] of Object.entries(original.attributes)){
    const packed=light.attributes[name]
    for(let i=0;i<indices.count;i++){
      const j=indices.getX(i)
      assert.ok(j<packed.count)
      for(let k=0;k<attr.itemSize;k++)assert.equal(packed.getComponent(j,k),attr.getComponent(i,k))
    }
  }
  const direct=openingData(original),packed=openingData(light)
  assert.ok(direct&&packed&&packed.length<direct.length)
  for(let i=0;i<direct.length/4;i++){
    const offset:number=4*packed[1024+i]
    assert.deepEqual(packed.subarray(offset,offset+4),direct.subarray(i*4,i*4+4))
  }
  original.dispose()
  light.dispose()
})

test('budgeted skyline work follows a jump across negative canopy grid boundaries',()=>{
  const skyline=Object.fromEntries([-9,-8,0,1].map(i=>[i+'_0',[block(String(i))]]))
  const h=build({skyline},{makeTile(){throw Error('Unexpected canopy')}},true)
  for(const x of [192,-8*192,192]){
    h.update(x,96,new Set(),300,false,0)
    h.pump(Infinity)
    assert.equal(h.root.children.length,2)
    assert.ok(h.root.children.every(mesh=>mesh.visible))
  }
})

test('after a jump no far tree stays around the trunk of a near one, and none is missing',()=>{
  let far:string[]=[]
  const flora={makeTile(items:Parameters<Parameters<typeof distantCity>[2]['makeTile']>[0]){
    const group=new Group(),own:string[]=items.map(([x])=>x<192?'0_0':'1_0')
    group.add(new Mesh())
    far=[...far,...own]
    group.userData.dispose=()=>{far=far.filter(key=>!own.includes(key))}
    return group
  }}
  const tree=Buffer.from(new Int16Array([500,310,400,687,2]).buffer).toString('base64')
  const horizon=build({skyline:{'0_0':[block('town')],'1_0':[block('park')]},crowns:{'0_0':tree,'1_0':tree}},flora,true)
  for(const compact of [false,true]){
    const field=new Group(),near=new Group(),house=new Group(),drawable=new Set<object>([field]),active=new Map<string,object>()
    const city=Object.assign(Object.create(CityView.prototype) as object,{active,horizon,level:{compact},origin:{x:96,z:96},preparing:false,
      unready:new Map(),terrain:{mark(){}},hold:{ready:(parts:readonly object[])=>parts.every(part=>drawable.has(part))}}) as unknown as {settle():void;unready:Map<string,object>}
    // The camera jumps from afar into a street whose tile has just been made.
    horizon.update(96+1400,96,active,1450,compact)
    assert.deepEqual([...far].sort(),['0_0','1_0'])
    active.set('0_0',{tile:{i:0,k:0},field})
    city.unready.set('0_0',{parts:[field,house,near],trees:[near],laid:false})
    city.settle()
    assert(far.includes('0_0'),'the near tree cannot be drawn yet, so the far one stays')
    drawable.add(near)
    city.settle()
    assert.deepEqual(far,['1_0'],'the far tree goes in the same picture, although the house still waits and no other tile comes')
    const houses=()=>horizon.root.children.filter(({visible})=>visible).length
    assert.equal(houses(),2,'the far house stays until the near one can be drawn')
    drawable.add(house)
    city.settle()
    assert.equal(houses(),1)
    assert.equal(city.unready.size,0)
    assert.deepEqual(far,['1_0'])
    // The tile goes again, and its far trees come back.
    active.clear()
    horizon.update(96,96,active,1450,compact)
    assert.deepEqual([...far].sort(),['0_0','1_0'])
  }
})
