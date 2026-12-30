import assert from 'node:assert/strict'
import test from 'node:test'
import {Vector3} from 'three'
import {fingers,lean} from '../web/vehicles/desk/arm.js'
import {around,tipOf} from '../web/vehicles/desk/reach.js'
import {Quaternion} from 'three'

test('fingers close around a handle over its far side, every joint towards the palm, and none goes through it',()=>{
  for(const girth of [.0205,.0216,.0275,.0315]){
    const {hold,middle}=around(girth),far=(at:Vector3)=>Math.hypot(at.y-middle.y,at.z-middle.z)-girth
    for(let f=0;f<4;f++){
      const bends=[0,1,2].map(i=>hold[f*4+i]),at=new Vector3(...fingers[f][0]),q=new Quaternion()
      let down=0
      for(const [i,bend] of bends.entries()){
        assert.ok(bend>=0&&bend<1.9,`finger ${f} bends by ${bend} at joint ${i}`)
        at.add(new Vector3(0,fingers[f][2][i],0).applyQuaternion(lean(q,down+=bend,hold[f*4+3])))
        assert.ok(far(at)>.005&&far(at)<.028,`joint ${i} of finger ${f} is ${far(at)} m from a handle of ${girth} m`)
      }
      assert.ok(down>1.4,`finger ${f} closes by ${down} only`)
      assert.ok(tipOf(hold,f).z<middle.z,`finger ${f} ends above the handle`)
    }
    const thumb=tipOf(hold,4)
    assert.ok(thumb.z<middle.z&&far(thumb)>.004&&far(thumb)<.02,'the thumb is '+far(thumb))
  }
})
