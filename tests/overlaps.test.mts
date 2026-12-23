import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,DoubleSide,Float32BufferAttribute,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial} from 'three'
import {audit,auditSite as auditNow,auditedSites} from '../qa/overlaps.mjs'
import {createLaajasalo} from '../web/town/landmarks/laajasalo/index.js'
import {createArabiaCentre,createArabiaFactory} from '../web/town/landmarks/arabianranta/index.js'

const audits=new Map<string,ReturnType<typeof auditNow>>()
/** Two tests look at the same site, and an audit takes seconds. */
function auditSite(name:string){
  const done=audits.get(name)??auditNow(name)
  audits.set(name,done)
  return done
}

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

// A pair can be hidden inside a solid. Catch new candidates by category
// before an improvement elsewhere can hide them in a citywide total.
test('registered models do not gain coplanar faces or covered area',()=>{
  const existing:Record<string,Record<string,[number,number]>>={
    'eliel':{},
    'valmet':{'coincident/cross/opposite':[128,0.339351],'coincident/within/opposite':[330,0.124048],'coincident/within/same':[92,0.00817]},
    'cathedral':{'coincident/within/opposite':[346,2144.815226],'coincident/within/same':[1980,163.412177]},
    'asema':{'coincident/within/opposite':[34,0.744034],'coincident/within/same':[1008,1.978042]},
    'laajasalo':{},
    'arabia':{},
    'arabia-centre':{},
    'redi':{'coincident/instances/opposite':[848,184.429965],'coincident/instances/same':[8157,53.443518],'coincident/within/opposite':[600,101698.403429]},
    'saari':{'coincident/within/same':[5,0.0]},
    'tripla':{'coincident/within/opposite':[80,3.043199],'coincident/within/same':[1808,39.736852]},
    'kallio':{'coincident/within/same':[484,6.856382]},
    'ateneum':{'coincident/within/opposite':[2482,692.620246],'coincident/within/same':[2400,481.494637]},
    'teatteri':{'coincident/within/opposite':[113,56.118398],'coincident/within/same':[2834,6449.289613]},
  }
  assert.deepEqual([...auditedSites].sort(),Object.keys(existing).sort())
  for(const name of auditedSites){
    const result=auditSite(name)
    assert.ok(result.triangles>0,name)
    for(const [key,hit] of Object.entries(result.overlaps)){
      if(!key.startsWith('coincident/'))continue
      const [pairs,area]=existing[name][key]??[0,0]
      assert.ok(hit.pairs<=pairs && hit.pairAreaM2<=area+1e-6,
        name+' '+key+' '+JSON.stringify(hit))
    }
  }
})
