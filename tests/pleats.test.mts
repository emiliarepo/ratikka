import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Group,Mesh,MeshBasicMaterial} from 'three'
import {joint} from '../web/vehicles/artic/joint.js'

test('bellows keep the exact normals Three computes through curves and grades',()=>{
  for(const low of [true,false]){
    const front={length:8,group:new Group()},back={length:10,group:new Group()}
    const flex=joint(front,back,new MeshBasicMaterial(),low)
    const mesh=front.group.children[0]
    assert.ok(mesh instanceof Mesh&&mesh.geometry instanceof BufferGeometry)
    back.group.position.z=-9
    for(const [yaw,pitch] of [[0,0],[.3,.02],[-.41,-.05],[-.41,-.05]]){
      back.group.rotation.set(pitch,yaw,0,'YXZ')
      flex()
      const expected:BufferGeometry=mesh.geometry.clone()
      expected.computeVertexNormals()
      assert.deepEqual(mesh.geometry.getAttribute('normal').array,expected.getAttribute('normal').array)
    }
  }
})
