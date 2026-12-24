import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createFleet} from '../web/life/traffic/flow/fleet.js'
import {halves} from '../web/life/traffic/hitch.js'

test('the lamps of a bent lorry stay on its two bodies, wherever it is seen from',()=>{
  const fleet=createFleet(),place=new T.Matrix4()
  let seen=0
  for(const bend of [-1.3,-.7,-.36,0,.36,.7,1.3])for(let turn=0;turn<64;turn++){
    const angle=turn*Math.PI/32,lorry={id:7,type:'artic',x:40,y:3,z:-20,yaw:.8,speed:4,bend,braking:true,d:400}
    fleet.reset()
    fleet.add(lorry,{x:40+20*Math.sin(angle),y:5,z:-20+20*Math.cos(angle)},.6)
    const lamps=fleet.group.children.find(m=>m.name==='lamps')
    assert.ok(lamps instanceof T.InstancedMesh)
    for(let i=0;i<lamps.count;i++){
      lamps.getMatrixAt(i,place)
      const [x,,z]=new T.Vector3().setFromMatrixPosition(place)
      const off=Math.min(...halves(lorry).map(b=>{
        const dx=x-b.x,dz=z-b.z
        return Math.max(Math.abs(dx*b.tx+dz*b.tz)-b.h,Math.abs(dz*b.tx-dx*b.tz)-1.28)
      }))
      assert.ok(off<.1,`a lamp ${off.toFixed(1)} m beside a lorry bent by ${bend}`)
      seen++
    }
  }
  assert.ok(seen>=2*7*64)
  fleet.dispose()
})
