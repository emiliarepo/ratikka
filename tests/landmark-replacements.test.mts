import test from 'node:test'
import assert from 'node:assert/strict'
import {genericParts,replacementGroups,replacements} from '../web/town/landmarks/replacements.js'
import {createSkyline} from '../web/town/landmarks/skyline/index.js'

test('each generic building replacement has one rendering owner',()=>{
  const owners=new Map<string,string>()
  for(const [name,ids] of Object.entries(replacementGroups))for(const id of ids){
    assert.ok(!owners.has(id),`${id} is claimed by ${owners.get(id)} and ${name}`)
    owners.set(id,name)
  }
  assert.deepEqual(replacements,new Set(owners.keys()))
  assert.equal(owners.get('b740432'),'south')
  assert.equal(owners.get('b740965'),'south')
  assert.deepEqual(replacementGroups.skyline,['b743682'])
  const skyline=createSkyline()
  try{
    assert.ok(skyline.group.children.length>0)
    assert.ok(skyline.group.children.every(mesh=>mesh.name.includes('uspenski')))
  }finally{skyline.dispose()}
})

test('replaced IDs are filtered on either side of a tile seam without mutating collision inputs',()=>{
  const church={id:'b740432'}
  const west={key:'0_-1',buildings:[church,{id:'west'}]}
  const east={key:'1_-1',buildings:[{id:'east'},church]}
  const sides: [typeof west,string][]=[[west,'west'],[east,'east']]
  for(const [tile,id] of sides){
    assert.deepEqual(genericParts(tile),{...tile,buildings:[{id}]})
    assert.equal(tile.buildings.length,2)
    assert.ok(tile.buildings.includes(church))
  }
  const ordinary={key:'2_-1',buildings:[{id:'ordinary'}]}
  assert.equal(genericParts(ordinary),ordinary)
})
