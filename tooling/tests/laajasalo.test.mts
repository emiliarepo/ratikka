import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Group,Mesh,MeshLambertMaterial} from 'three'
import {createLaajasalo,replacedIds} from '../web/landmarks/laajasalo/index.js'

test('Laajasalo retains the civic shell and lights its glazing at dusk',()=>{
  assert.deepEqual(replacedIds,[])
  for(const quality of [0,1]){
    const church=createLaajasalo(quality),scene=new Group()
    scene.add(church.group)
    const bounds=new Box3().setFromObject(church.group)
    assert.ok(bounds.min.x>5938.8 && bounds.max.x<5977.1)
    assert.ok(bounds.min.z> -973.6 && bounds.max.z< -938.4)
    assert.ok(bounds.min.y>7 && Math.abs(bounds.max.y-26.82)<.01)
    assert.equal(church.group.children.length,2)
    for(const mesh of church.group.children){
      assert.ok(mesh instanceof Mesh && mesh.material instanceof MeshLambertMaterial)
      assert.ok(mesh.geometry.index.count<1200)
      church.update(1)
      assert.ok(mesh.material.emissive.r>0)
      church.update(0)
      assert.equal(mesh.material.emissive.r,0)
    }
    church.dispose()
    assert.equal(scene.children.length,0)
  }
})
