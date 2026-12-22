import assert from 'node:assert/strict'
import test from 'node:test'
import {Mesh,MeshLambertMaterial} from 'three'
import {createAalto,doors,replacedIds} from '../web/town/landmarks/aalto/index.js'
import {sites} from '../web/town/landmarks/aalto/sites.js'
import {cityReplacements} from '../web/town/landmarks/replacements.js'

test('campus stays out of the smaller city and preserves A Bloc ownership',()=>{
  const kit=createAalto(false)
  assert.equal(kit.group.children.length,0)
  assert.equal(new Set(replacedIds).size,7)
  for(const id of replacedIds){
    assert.equal(cityReplacements(false).has(id),false)
    assert.equal(cityReplacements(true).has(id),true)
  }
  assert.ok(!replacedIds.some(id=>String(id)==='bhsy101792024N'))
  kit.dispose()
})

test('campus has finite surfaces, daylight reset and a bounded mesh count',()=>{
  const kit=createAalto(true)
  kit.update({night:1})
  let triangles=0,lit=0
  for(const child of kit.group.children){
    assert.ok(child instanceof Mesh)
    assert.ok(child.material instanceof MeshLambertMaterial)
    const p=child.geometry.getAttribute('position')
    assert.ok(p.count>0)
    for(const n of p.array)assert.ok(Number.isFinite(n))
    triangles+=(child.geometry.index?.count??p.count)/3
    if(child.material.emissive.getHex())lit++
  }
  assert.ok(lit>=7)
  assert.ok(triangles<40000)
  assert.ok(kit.group.children.length<=28)
  for(const [key,site] of Object.entries(sites)){
    assert.ok(kit.group.getObjectByName(site.id))
    const [ring]=site.rings
    for(const [i,x] of doors[key as keyof typeof sites]){
      const [u,v]=ring[i],[a,b]=ring[(i+1)%ring.length]
      assert.ok(Math.hypot(a-u,b-v)/2-Math.abs(x)>1.65)
    }
  }
  kit.update({night:0})
  for(const child of kit.group.children){
    assert.ok(child instanceof Mesh)
    assert.equal(child.material.emissive.getHex(),0)
  }
  kit.dispose()
  assert.equal(kit.group.children.length,0)
})
