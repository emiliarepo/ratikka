import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,DoubleSide,Float32BufferAttribute,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial} from 'three'
import {audit,auditSite} from '../qa/overlaps.mjs'
import {createLaajasalo} from '../web/landmarks/laajasalo/index.js'
import {createArabiaCentre,createArabiaFactory} from '../web/landmarks/arabianranta/index.js'

test('church and Arabia panels meet without competing faces at every detail level',()=>{
  for(const make of [createLaajasalo,createArabiaCentre,createArabiaFactory]){
    for(const quality of [0,1,2]){
      const model=make(quality)
      try{
        const result=audit(model.group)
        assert.ok(result.triangles>0)
        assert.deepEqual(Object.keys(result.overlaps).filter(key=>key.startsWith('coincident/')),[],model.group.name)
      }finally{model.dispose()}
    }
  }
})

test('Tripla and Ateneum lamp faces have exclusive ownership across draws',()=>{
  for(const name of ['tripla','ateneum']){
    const data=auditSite(name)
    assert.ok(data.draws.length>1&&data.triangles>1000,name)
    assert.equal(data.overlaps['coincident/cross/same'],undefined,name)
  }
})

function triangle(){
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute([0,0,0,2,0,0,0,2,0],3))
  return new Mesh(g,new MeshBasicMaterial({side:DoubleSide}))
}

test('world-space clipped area survives hierarchy, opposite winding and an indexed draw',()=>{
  const root=new Group(),child=new Group(),a=triangle(),b=triangle()
  root.rotation.set(.5,.2,.3)
  root.scale.set(2,3,1)
  root.position.set(5500,8,-1300)
  child.position.x=2
  b.position.x=-1
  b.geometry.setIndex([2,1,0])
  child.add(b)
  root.add(a,child)
  const result=audit(root)
  const bucket=result.overlaps['coincident/cross/opposite']
  assert.equal(bucket.pairs,1)
  assert.ok(Math.abs(bucket.pairAreaM2-3)<1e-9)
  assert.equal(bucket.largest[0].openNormals.length,2)
  assert.deepEqual(result,audit(root))
  b.position.x=0
  assert.deepEqual(audit(root).overlaps,{})
})

test('separate a one-float step from a coincidence and respect draw ranges and visibility',()=>{
  const root=new Group(),a=triangle(),b=triangle()
  root.add(a,b)
  a.position.z=1
  b.position.z=1+2**-23
  assert.deepEqual(Object.keys(audit(root).overlaps),['near/cross/same'])
  b.position.z=1.002
  assert.deepEqual(audit(root).overlaps,{})
  b.position.z=1
  b.geometry.setDrawRange(0,0)
  assert.deepEqual(audit(root).overlaps,{})
  b.geometry.setDrawRange(0,3)
  root.visible=false
  assert.equal(audit(root).triangles,0)
})

test('grouped materials and instances keep distinct owners, with blocked normal rays',()=>{
  const root=new Group(),a=triangle(),g=a.geometry
  g.setIndex([0,1,2,0,1,2])
  g.addGroup(0,3,0)
  g.addGroup(3,3,1)
  root.add(new Mesh(g,[a.material,a.material.clone()]))
  const b=triangle(),caps=new InstancedMesh(b.geometry,b.material,2)
  caps.setMatrixAt(0,new Matrix4().makeTranslation(0,0,1))
  caps.setMatrixAt(1,new Matrix4().makeTranslation(0,0,-1))
  root.add(caps)
  const result=audit(root)
  assert.equal(result.triangles,4)
  assert.equal(result.overlaps['coincident/cross/same'].pairAreaM2,2)
  assert.deepEqual(result.overlaps['coincident/cross/same'].largest[0].openNormals,[])
})

test('edge contacts and degenerate faces have no area',()=>{
  const a=triangle()
  a.geometry.setIndex([0,1,2,0,1,1])
  const b=triangle()
  b.rotation.z=Math.PI
  b.position.set(2,2,0)
  a.add(b)
  assert.deepEqual(audit(a).overlaps,{})
})

test('overlapping copies in one instanced draw are counted separately',()=>{
  const a=triangle(),mesh=new InstancedMesh(a.geometry,a.material,2)
  mesh.setMatrixAt(1,new Matrix4().makeTranslation(1,0,0))
  const result=audit(mesh)
  assert.equal(result.draws.length,1)
  assert.equal(result.overlaps['coincident/instances/same'].pairAreaM2,.5)
})

for(const site of ['asema','teatteri','valmet']){
  test(site+' has no coincident same-facing surfaces across draws',()=>{
    const result=auditSite(site)
    assert.ok(result.draws.length>1&&result.triangles>1000)
    assert.equal(result.overlaps['coincident/cross/same'],undefined)
  })
}
