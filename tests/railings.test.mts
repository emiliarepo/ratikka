import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,InstancedMesh,MeshLambertMaterial,Vector3,Matrix4,Color} from 'three'
import {Ground,levelPaths} from '../web/town/ground/spatial.js'
import {otherBridges} from '../web/town/bridges/raised/index.js'
import {railings} from '../web/town/bridges/raised/railings.js'
import type {Vertex} from '../web/render/mesh.js'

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

test('secondary bridges retire railings separately and rebuild the same deck after a return',()=>{
  const deck={way:'fixture',axis:[0,0,1,0,10,5,5,0],outline:[[0,0],[10,0],[10,4]],
    faces:[[7,0,[0,5,0,10,5,0,10,5,4]]],rim:[[0,5,0,1],[10,5,0,1]]}
  const {root,update}=otherBridges({crossings:[deck]})
  const move=(z:number)=>update({x:5,z})
  assert.equal(root.children.length,0)
  update({x:5,z:301},true)
  move(299)
  assert.ok(root.getObjectByName('railings fixture')?.visible)
  move(0)
  const slab=root.getObjectByName('deck fixture'),rail=root.getObjectByName('railings fixture')
  assert.ok(slab instanceof Mesh&&rail instanceof InstancedMesh)
  const positions=slab.geometry.getAttribute('position').array.slice()
  const matrices=rail.instanceMatrix.array.slice()
  let released=0
  for(const geo of [slab.geometry,rail.geometry])geo.addEventListener('dispose',()=>released++)
  rail.addEventListener('dispose',()=>released++)
  move(530)
  assert.equal(rail.visible,false)
  assert.equal(slab.visible,true)
  assert.equal(slab.castShadow,false)
  assert.equal(released,0)
  move(850)
  assert.equal(rail.parent,null)
  assert.equal(slab.parent,root)
  assert.equal(released,2)
  move(2600)
  assert.equal(root.children.length,0)
  assert.equal(released,3)
  move(0)
  const next=root.getObjectByName(slab.name),fine=root.getObjectByName(rail.name)
  assert.ok(next instanceof Mesh&&fine instanceof InstancedMesh)
  assert.notEqual(next.geometry,slab.geometry)
  assert.notEqual(fine.instanceMatrix,rail.instanceMatrix)
  assert.deepEqual(next.geometry.getAttribute('position').array,positions)
  assert.deepEqual(fine.instanceMatrix.array,matrices)
  assert.equal(next.castShadow,true)
})

test('bridges are looked at again only after some metres',()=>{
  const deck={way:'fixture',axis:[0,0,1,0,10,5,5,0],outline:[[0,0],[10,0],[10,4]],
    faces:[[7,0,[0,5,0,10,5,0,10,5,4]]],rim:[[0,5,0,1],[10,5,0,1]]}
  const {root,update}=otherBridges({crossings:[deck]})
  const seen=(z:number)=>{update({x:5,z});return root.getObjectByName('railings fixture')?.visible}
  assert.equal(seen(304),true)
  assert.equal(seen(308),true)
  assert.equal(seen(313),false)
})

test('a closed island flight supports the slab without adding a public way or a post on the tracks',()=>{
  const deck={way:'span',axis:[0,0,1,0,12,18,18,0],outline:[[-1,-1],[13,-1],[13,1],[-1,1]],
    faces:[[6,'span',[0,18,0,12,18,0,12,18,1]]],rim:[[0,18,1,1],[12,18,1,1]]}
  for(const closed of [false,true]){
    const paths={bridges:[],platforms:[],crossings:[closed?{...deck,serviceStair:[0,12,5],serviceHouse:{id:'hut',bounds:[-1.5,1.5,-.4,6]}}:deck]}
    assert.ok(levelPaths(paths))
    const ground=new Ground({cells:[]},paths)
    assert.equal(ground.levels.secondary(5,0,18)?.blocked,closed)
    assert.equal(ground.levels.secondary(0,3,15),null)
    const {root,update}=otherBridges(paths)
    update({x:1,z:0})
    const slab=root.getObjectByName('deck span')
    assert.ok(slab instanceof Mesh)
    const points=slab.geometry.attributes.position
    let roof=false,foot=false,support=false
    for(let i=0;i<points.count;i++){
      const x=points.getX(i),y=points.getY(i),z=points.getZ(i)
      if(y>20&&x>10)roof=true
      if(z>4.9&&Math.abs(y-12)<.2)foot=true
      if(y<10&&Math.abs(x)<1)support=true
      if(x>2&&x<6)assert.ok(y>17)
    }
    assert.deepEqual([roof,foot,support],[closed,closed,closed])
    update({x:5000,z:0})
  }
})

test('only infill beside a tram deck carries drifting snow up to the railing',()=>{
  const points=[0,5,0,10,5,0,10,5,4]
  for(const tram of [false,true]){
    const deck={way:'verge',axis:[0,0,1,0,10,5,5,0],outline:[[0,0],[10,0],[10,4]],
      faces:[[7,'infill',points],[tram?13:7,0,points]],rim:[[0,5,0,1],[10,5,0,1]]}
    const {root,update}=otherBridges({crossings:[deck]})
    update({x:5,z:0},true)
    const mesh=root.getObjectByName('deck verge')
    assert.ok(mesh instanceof Mesh)
    const lane=mesh.geometry.getAttribute('lane')
    assert.equal(lane.getZ(0),tram?32:7)
    assert.equal(lane.getX(0),0)
    assert.equal(lane.getX(2),tram?2:4)
    assert.equal(lane.getZ(3),-1)
    update({x:5,z:2000},true)
  }
})
