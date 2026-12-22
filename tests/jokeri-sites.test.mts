import assert from 'node:assert/strict'
import test from 'node:test'
import {Mesh,MeshLambertMaterial} from 'three'
import {createJokeriSites,replacedIds} from '../web/town/landmarks/jokeri/index.js'
import {sites} from '../web/town/landmarks/jokeri/sites.js'

test('the smaller network gets no Jokeri geometry',()=>{
  const kit=createJokeriSites(false)
  assert.equal(kit.group.children.length,0)
  kit.update({night:1})
  kit.dispose()
})

test('each replaced site has a finite shell and independently lit glazing',()=>{
  const kit=createJokeriSites(true)
  assert.equal(new Set(replacedIds).size,4)
  assert.equal(kit.group.children.length,2*replacedIds.length)
  kit.update({night:1})
  for(const site of Object.values(sites)){
    assert.ok(replacedIds.includes(site.id))
    for(const suffix of ['',' windows']){
      const mesh=kit.group.getObjectByName(site.id+suffix)
      assert.ok(mesh instanceof Mesh)
      assert.ok(mesh.material instanceof MeshLambertMaterial)
      assert.equal(mesh.material.emissive.getHex()!==0,!!suffix)
      const position=mesh.geometry.getAttribute('position')
      assert.ok(position.count>0)
      for(const value of position.array)assert.ok(Number.isFinite(value))
      if(!suffix){
        mesh.geometry.computeBoundingBox()
        const bounds=mesh.geometry.boundingBox
        assert.ok(Math.abs(bounds.min.y-(site.base-1.6))<.001)
        assert.ok(bounds.max.y>=site.top-.001)
      }
    }
  }
  kit.update({night:0})
  kit.dispose()
  assert.equal(kit.group.children.length,0)
})
