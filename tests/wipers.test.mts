import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh} from 'three'
import {wipers} from '../web/vehicles/artic/cab.js'
import {wiper} from '../web/vehicles/x34/ends.js'

test('every strip of a wiper runs from one edge to the other, so that both sides can fade',()=>{
  const nose=new Group(),state={weather:'rain',time:.4}
  wipers(nose,16).refresh(state)
  wiper(nose)(state)
  assert.equal(nose.children.length,2)
  for(const blades of nose.children){
    assert.ok(blades instanceof Mesh)
    const {index,attributes:{edge,position}}=blades.geometry
    assert.ok(index&&blades.material.transparent)
    assert.equal(edge.count,position.count)
    for(let i=0;i<index.count;i+=3){
      const sides=[0,1,2].map((k):number=>edge.getX(index.getX(i+k)))
      assert.deepEqual([Math.min(...sides),Math.max(...sides)],[-1,1])
    }
  }
})
