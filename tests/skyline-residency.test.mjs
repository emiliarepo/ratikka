import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh} from 'three'
import {distantCity} from '../web/view/distant.js'

const block=id=>[0,20,'office',[0,0,10,0,10,10,0,10],id,5]
const build=(data,flora,stream)=>distantCity(data,{u:{}},flora,()=>0x847378,()=>0x3c8475,stream)

test('distant neighbourhoods retain the same tree and building draw boundary across jumps',()=>{
  let canopies=0,disposed=0
  const flora={makeTile(items,lod){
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
  function shift(dx){h.update(96+dx,96,active,1450,true)}
  shift(1470)
  const first=h.root.children[0]
  assert.equal(first.visible,false)
  first.geometry.addEventListener('dispose',()=>disposed++)
  shift(1449)
  assert.equal(first.visible,true)
  assert.equal(h.trees.children[0].children[0].renderOrder,2)
  h.hide('0_0')
  assert.equal(first.visible,false)
  assert.equal(h.trees.children[0].visible,false)
  shift(1530)
  assert.equal(h.root.children[0],first)
  shift(20*192)
  assert.equal(disposed,1)
  assert.equal(canopies,1)
  assert.equal(h.root.children.length,1)
  shift(0)
  assert.equal(canopies,1)
  assert.notEqual(h.root.children[0],first)
  assert.deepEqual(h.root.children[0].geometry.attributes.position.array,first.geometry.attributes.position.array)
})

test('landmark fallbacks follow the active model after repeated releases',()=>{
  const data={skyline:{'0_0':[block('b881279'),block('b831889'),block('home')]}}
  const h=build(data,{},true),city={active:new Map()}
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
