import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,Group,InstancedMesh,Material} from 'three'
import {createHash} from 'node:crypto'
import {Avatar,createLife} from '../web/life/people/index.js'
import {setCostumes} from '../web/life/people/costumes.js'

// Golden frames captured with the original web/life/people JavaScript and pinned Three.js.
function digest(group:Group) {
  const sha=createHash('sha256')
  for(const item of group.children){
    assert.ok(item instanceof InstancedMesh&&item.material instanceof Material)
    assert.ok(item.geometry.index&&item.instanceColor)
    sha.update(JSON.stringify([item.count,item.visible,item.castShadow,item.receiveShadow,
      item.material.type,item.material.opacity,item.geometry.index.count]))
    const attrs=[...Object.values(item.geometry.attributes),item.geometry.index,
      item.instanceMatrix,item.instanceColor]
    for(const [index,attr] of attrs.entries()){
      assert.ok(attr instanceof BufferAttribute)
      const {array,itemSize}=attr
      const values=index>=attrs.length-2?array.subarray(0,item.count*itemSize):array
      sha.update(Buffer.from(values.buffer,values.byteOffset,values.byteLength))
    }
  }
  return sha.digest('hex')
}

test('street-life batches retain original geometry, motion, phase reset and repopulation',()=>{
  const life=createLife()
  const actor={id:21,x:4,y:3,z:-2,pose:'walk' as const,yaw:1.52,speed:1.5}
  const frame:Parameters<ReturnType<typeof createLife>['update']>[0]={time:2.5,season:'winter',night:1,eye:{x:4,y:3,z:-2},
    people:[actor,{...actor,id:23,pose:'sit',speed:0},{...actor,id:24,pose:'cycle',speed:7}],
    cars:[{...actor,id:30,type:'bus',speed:7,braking:true},
      {...actor,id:33,type:'van',speed:12,braking:false}]}
  setCostumes(true)
  try {
    life.update(frame)
    assert.equal(digest(life.group),'93ce610fd7470e24e464fe95d7475c83866277d84296e621d847cfb609afae9a')
    life.update({...frame,time:2.6,night:0,people:[{...actor,speed:.5}],cars:[]})
    assert.equal(digest(life.group),'a9f8743ad266ff6ee8c3f57218f1d56d73f46c9043258f30fdf841c85e58e42a')
    life.update({time:2.7})
    assert.ok(life.group.children.every(mesh=>mesh instanceof InstancedMesh&&!mesh.visible&&mesh.count===0))
    life.update(frame)
    assert.equal(digest(life.group),'93ce610fd7470e24e464fe95d7475c83866277d84296e621d847cfb609afae9a')
  } finally {setCostumes(false);life.dispose()}
  assert.equal(life.group.children.length,0)
})

test('player follows accepted displacement, including stairs, stops and a fresh spawn',()=>{
  for(const hz of [15,60]){
    const rig=new Avatar({surface:(_x,z)=>({blocked:false,y:z<0?.17:0})})
    const p={x:0,y:0,z:0,bearing:0}
    const initial=rig.sample(p,0)
    assert.equal(initial.footing.rise(0,-.2),.17)
    assert.equal(initial.footing.rise(0,.2),0)
    for(let i=0;i<hz;i++){
      p.x+=1.76/hz
      rig.sample(p,1/hz)
    }
    const moving=rig.sample(p,0)
    assert.ok(Math.abs(moving.yaw+Math.PI/2)<.00001)
    assert.equal(p.bearing,0)
    assert.ok(Math.abs(moving.footing.phase-1.76*4.48)<1e-10)
    for(let i=0;i<hz;i++)rig.sample(p,1/hz)
    const blocked=rig.sample(p,0)
    assert.equal(blocked.footing.phase,moving.footing.phase)
    assert.ok(blocked.footing.effort<.001)
    assert.equal(rig.sample({...p},1/hz).footing.phase,0)
  }
})
