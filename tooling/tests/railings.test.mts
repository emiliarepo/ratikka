import test from 'node:test'
import assert from 'node:assert/strict'
import {MeshLambertMaterial,Vector3,Matrix4,Color} from 'three'
import {railings} from '../web/decks/railings.js'
import type {Vertex} from '../web/view/mesh.js'

test('instanced railings keep posts plumb, follow the deck slope and release their own buffers',()=>{
  const material=new MeshLambertMaterial()
  const a:Vertex=[301,7,-390,1],b:Vertex=[305,8,-387,1],gap:Vertex=[401,7,-390,0]
  assert.equal(railings([[gap,a,a]],material,'gap'),null)
  const mesh=railings([[gap,a,b]],material,'incline')
  assert.ok(mesh)
  assert.equal(mesh.count,26)
  const color=new Color(),matrix=new Matrix4()
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix)
    assert.ok(matrix.determinant()>0)
    if(i<22){
      const up=new Vector3(0,1,0).transformDirection(matrix)
      assert.ok(up.distanceTo(new Vector3(0,1,0))<1e-6)
      const p=new Vector3().setFromMatrixPosition(matrix)
      assert.ok(Math.abs(p.x-(301+i*4/22))<.00003)
      assert.ok(Math.abs(p.z-(-390+i*3/22))<.00003)
    }
  }
  for(const [z,p] of [[.5,a],[-.5,b]] as const){
    const target=new Vector3().fromArray(p)
    target.y+=1.145
    assert.ok(target.distanceTo(new Vector3(0,0,z).applyMatrix4(matrix))<.00003)
  }
  mesh.getColorAt(0,color)
  assert.equal(color.getHex(),0x677577)
  mesh.getColorAt(25,color)
  assert.equal(color.getHex(),0x878d87)
  let disposed=0
  const released=()=>disposed++
  mesh.addEventListener('dispose',released)
  mesh.geometry.addEventListener('dispose',released)
  material.addEventListener('dispose',released)
  mesh.userData.dispose()
  assert.equal(disposed,2)
  material.dispose()
  assert.equal(disposed,3)
})
