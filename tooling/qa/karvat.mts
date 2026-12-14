import assert from 'node:assert/strict'
import {InstancedMesh,Matrix4,Vector3} from 'three'
import {createLife,type StreetPerson} from '../web/life/index.js'
import {setCostumes,costumesEnabled} from '../web/life/costumes.js'

const life=createLife(),eye={x:1,y:1,z:0},matrix=new Matrix4(),point=new Vector3()
const actor:StreetPerson={x:0,y:0,z:0,yaw:0,speed:0,id:98231,pose:'stand'}
function draw(person:StreetPerson,view=eye,time=0){
  life.update({eye:view,people:[person],time})
  return life.group.children.filter(m=>m.visible).map(m=>{
    assert(m instanceof InstancedMesh)
    return m
  })
}
assert.equal(costumesEnabled(),false)
const ordinary=draw(actor),n=life.group.children.length
setCostumes(true)
assert.deepEqual(draw(actor,{x:0,y:50,z:0}),ordinary)
assert.equal(life.group.children.length,n)
assert.notDeepEqual(draw(actor).map(m=>m.id),ordinary.map(m=>m.id))
let seated=0,door=0,top=0
for(const pose of ['sit','walk'] as const)for(let id=0;id<512;id++){
  const group=draw({...actor,pose,id,speed:pose==='sit'?0:1,aboard:true},eye,id*.172)
  for(const mesh of group){
    mesh.computeBoundingBox()
    assert(mesh.boundingBox)
    const {min,max}=mesh.boundingBox
    const radius=Math.max(max.x,-min.x)
    if(pose==='sit')seated=Math.max(seated,radius)
    else door=Math.max(door,radius)
    top=Math.max(top,max.y)
  }
}
console.log({seated,door,top})
assert(seated<.25&&door<.452&&top<2.01)
for(const side of [-1,1])for(let i=0;i<96;i++){
  const meshes=draw({...actor,id:510000+i,x:.3*side,y:.36,yaw:-side*Math.PI/2,
    hand:side,grip:1,aboard:true},eye,i)
  const paw=meshes.find(m=>m.geometry.index?.count===5*64*3&&m.count===2)
  assert(paw)
  paw.getMatrixAt(side===1?1:0,matrix)
  point.set(0,-.051,0).applyMatrix4(matrix)
  assert(Math.abs(point.x-side*.603)<1e-6&&Math.abs(point.z-.21)<1e-6)
}
setCostumes(false)
assert.deepEqual(draw(actor),ordinary)
life.dispose()
