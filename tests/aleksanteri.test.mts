import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Box3,Vector3} from 'three'
import {anchor,blocks,createAleksanteri} from '../web/town/landmarks/aleksanteri/index.js'

test('Alexander II stands on his base in Senate Square and nobody walks through it',()=>{
  for(const quality of [0,1]){
    const statue=createAleksanteri(quality),box=new Box3().setFromObject(statue.group),size=box.getSize(new Vector3())
    assert.ok(Number.isFinite(size.y)&&box.max.y-anchor.y>9.5&&box.max.y-anchor.y<10.5,'height '+(box.max.y-anchor.y))
    assert.ok(Math.max(size.x,size.z)<7.4,'the base fits its paving')
    statue.dispose()
  }
  assert.ok(blocks(anchor.x,anchor.z)&&blocks(anchor.x+3,anchor.z))
  assert.ok(!blocks(anchor.x+5,anchor.z)&&!blocks(anchor.x,anchor.z+5))
})
