import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Group,Raycaster,Triangle,Vector3} from 'three'
import {createEira,groundPlan,replacedIds,blocks} from '../web/landmarks/eira/index.js'
import {occupied,sweep} from '../web/core/walls.js'

test('Eira occupies one registered site and keeps the measured turret height',()=>{
  assert.deepEqual(replacedIds,['b744793'])
  const model=createEira()
  const bounds=new Box3().setFromObject(model.group)
  assert.ok(Math.abs(bounds.max.y-28.97)<.001)
  assert.ok(bounds.min.x>=-253 && bounds.max.x<=-215 && bounds.min.z>1323 && bounds.max.z<1365)
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for(const [x,z,minY] of [[-230.34,1336.19,28.8],[-221.98,1330.23,19],[-242.6,1358.83,18.6],
    [-232.5,1343,18.6],[-250.65,1335.23,24.5],[-236,1325.8,21.3]]){
    ray.ray.origin.set(x,40,z)
    assert.ok(ray.intersectObject(model.group)[0]?.point.y>minY,[x,z].join(','))
  }
  model.dispose()
})

test('Eira footprint and gate walls leave the two footways and alley clear',()=>{
  const tile={walls:[[replacedIds[0],groundPlan]]}
  for(const [a,b] of [[[-247,1322],[-216,1319.32]],[[-254.9,1327],[-246.56,1362]],[[-220.51,1322],[-216.8,1338]]]){
    for(const dir of [-1,1])for(const hz of [15,60]){
      const [x,z]=dir===1?a:b,[u,v]=dir===1?b:a
      const n=Math.ceil(Math.hypot(u-x,v-z)*hz/2.5),dx=(u-x)/n,dz=(v-z)/n
      for(let j=0;j<n;j++){
        const px=x+dx*j,pz=z+dz*j
        assert.ok(!occupied(tile,px,pz)&&!blocks(px,pz))
        assert.ok(sweep(tile,px,pz,dx,dz))
      }
    }
  }
  assert.ok(occupied(tile,-222.5,1330))
  assert.ok(!occupied(tile,-219,1330))
  assert.ok(blocks(-244.4,1325.03)&&blocks(-246.96,1349.19))
  const model=createEira()
  for(let i=0;i<12;i++){
    const ray=new Raycaster(new Vector3(-219.16+.105*i,10.5,1328+.55*i),new Vector3(0,1,0))
    const hit=ray.intersectObject(model.group)[0]
    assert.ok(hit && hit.point.y>14 && hit.point.y<14.51)
  }
  model.dispose()
})

test('Eira uses four indexed batches, independent lit panes and releases every resource',()=>{
  const model=createEira(),replay=createEira()
  new Group().add(model.group)
  const meshes=model.group.children
  assert.equal(meshes.length,4)
  let count=0,disposed=0
  for(const [i,{geometry:g,material:m}] of meshes.entries()){
    for(const [key,attr] of Object.entries(g.attributes)){
      assert.ok(attr.array.every(Number.isFinite))
      assert.deepEqual(attr.array,replay.group.children[i].geometry.attributes[key].array)
    }
    assert.ok(!m.map && g.index.array.every(v=>v<g.attributes.position.count))
    const t=new Triangle()
    for(let j=0;j<g.index.count;j+=3){
      t.setFromAttributeAndIndices(g.attributes.position,...g.index.array.subarray(j,j+3))
      assert.ok(t.getArea()>1e-7)
    }
    count+=g.index.count/3
    for(const resource of [g,m])resource.addEventListener('dispose',()=>disposed++)
  }
  assert.ok(count<18000)
  const rooms=model.group.getObjectByName('Osastot').material
  const glass=model.group.getObjectByName('Ikkunat').material
  const day=glass.emissive.clone()
  model.update(.5)
  const dusk=rooms.emissiveIntensity
  model.update(1)
  assert.ok(rooms.emissiveIntensity>dusk && dusk>0)
  assert.ok(glass.emissive.equals(day))
  model.update(0)
  assert.equal(rooms.emissiveIntensity,0)
  model.dispose()
  assert.equal(disposed,8)
  assert.equal(model.group.children.length,0)
  assert.equal(model.group.parent,null)
  replay.dispose()
})
