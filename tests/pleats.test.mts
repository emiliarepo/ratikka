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

test('bellows have the format and the shadows of the paint they wear, so that it is built once',()=>{
  for(const low of [true,false]){
    const front={length:8,group:new Group()}
    joint(front,{length:10,group:new Group()},new MeshBasicMaterial(),low)
    const mesh=front.group.children[0] as Mesh<BufferGeometry>
    assert.ok(mesh.receiveShadow)
    assert.deepEqual(Object.keys(mesh.geometry.attributes).sort(),['color','normal','position','surfaceId'])
  }
})

test('bellows are shaped again before any point is a millimetre out of place',()=>{
  const make=()=>{
    const front={length:8,group:new Group()},back={length:10,group:new Group()}
    const flex=joint(front,back,new MeshBasicMaterial(),true)
    back.group.position.z=-9
    flex()
    const mesh=front.group.children[0] as Mesh<BufferGeometry>
    return {flex,back,position:mesh.geometry.getAttribute('position')}
  }
  const slow=make()
  let shaped=0,worst=0,version=slow.position.array.slice()
  for(let i=1;i<=400;i++){
    const place=(m:ReturnType<typeof make>)=>{m.back.group.rotation.set(i*1e-6,i*2e-5,0,'YXZ');m.back.group.position.x=i*3e-5}
    place(slow)
    slow.flex()
    if(slow.position.array.some((n,j)=>n!==version[j])){shaped++;version=slow.position.array.slice()}
    const exact=make()
    place(exact)
    exact.back.group.position.y=1
    exact.flex()
    exact.back.group.position.y=0
    exact.flex()
    for(let j=0;j<exact.position.count;j++)
      worst=Math.max(worst,Math.hypot(...[0,1,2].map(k=>exact.position.getComponent(j,k)-slow.position.getComponent(j,k))))
  }
  assert.ok(worst<.0018&&worst>0,`${worst} m`)
  assert.ok(shaped>10&&shaped<200,`${shaped} times`)
})
