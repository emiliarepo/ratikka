import test from 'node:test'
import assert from 'node:assert/strict'
import {Avatar} from '../web/life/people/index.js'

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
