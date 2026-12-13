import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Box3,Vector3} from 'three'
import {createYard,replacedIds} from '../web/landmarks/yard/index.js'

const fixture={
  tracks:[{track:1,side:-1,points:[[6,-264],[6,-500]],stop:[6,-287],end:-500}],
  spans:[['deck',1,-264,-500,-3,-3,4.2,4.2],['bed',1,-264,-500,4.2,4.2,8,8]],
  branches:[],supports:[[0,-299,.56]],
  pads:[{x:6,z:-340,platformX:2.1,bufferZ:-287}]
}
const data=process.env.YARD_JSON?JSON.parse(readFileSync(process.env.YARD_JSON)):fixture

test('station transform, opaque track troughs, supports and disposal',()=>{
  const yard=createYard(data)
  assert.deepEqual(replacedIds,['b739969'])
  const at=(u,v)=>{
    const {x,z}=yard.group.localToWorld(new Vector3(u,0,v))
    return yard.surface(x,z,4.1)
  }
  assert.equal(at(-60,-501),null)
  assert.equal(at(-75,-55),null)
  assert.equal(at(-130,-120),null)
  assert.equal(at(20,-220),null)
  for(const pad of data.pads){
    assert.equal(at(pad.x,pad.z).blocked,true)
    assert.equal(at(pad.x,pad.bufferZ).blocked,true)
    assert.equal(at(pad.platformX,pad.z).blocked,false)
    assert.equal(at(pad.platformX,pad.z).y,4.1)
  }
  for(const [x,z] of data.supports)assert.equal(at(x,z).kind,'support')
  const box=new Box3().setFromObject(yard.group)
  assert.ok(box.max.x<0&&box.max.z<0&&box.min.z< -590)
  for(const mesh of yard.group.children){
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
    assert.ok(mesh.geometry.index.array.every(i=>i<mesh.geometry.attributes.position.count))
  }
  yard.update({night:1})
  yard.dispose()
  assert.equal(yard.group.children.length,0)
})
