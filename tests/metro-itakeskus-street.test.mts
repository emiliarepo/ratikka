import assert from 'node:assert/strict'
import {test} from 'node:test'
import {doors,itisMallSides,itisWorld,localWalk,platformY,streetY} from '../web/stations/metro/itakeskus/layout.js'
import {itisProofFoot,itisStreetRoute,itisVestibule} from '../web/stations/metro/itakeskus/street-proof.js'
import {advanceItisProof,streetTie} from './fixtures/itakeskus-walk.mjs'
import type {Point} from '../web/stations/parts/platforms/frame.js'

const tie:Point=[streetTie.at[0],streetTie.packedY,streetTie.at[1]]
test('source doorway coordinates distinguish street, corner and hall in the D vestibule',()=>{
  const keys=['outer','join','hall'] as const
  assert.deepEqual(keys.map(k=>itisVestibule[k].id),['n663817614','n664811223','n11947656005'])
  const expected=[[7406.17434,-4528.36775],[7408.50271,-4524.03647],[7403.14457,-4521.20005]]
  for(const [i,k] of keys.entries()){
    const [x,z]=itisVestibule[k].p,[u,,v]=itisWorld([x,0,z])
    assert.ok(Math.hypot(u-expected[i][0],v-expected[i][1])<.009)
  }
  assert.ok(Math.abs(itisVestibule.outer.p[0]-itisVestibule.join.p[0])<.025)
  assert.ok(Math.abs(itisVestibule.join.p[1]-itisVestibule.hall.p[1])<.062)
})

test("D turns right from the street, then keeps the mall side on the left looking down",()=>{
  const {outer,join,hall,mall}=itisVestibule
  const dx=join.p[0]-outer.p[0],dz=join.p[1]-outer.p[1]
  assert.equal(mall.id,'w52087497')
  // Counterclockwise in local x,z means camera-right in this y-up system.
  const right=(x:number,z:number)=>dx*z-dz*x
  assert.ok(right(hall.p[0]-join.p[0],hall.p[1]-join.p[1])>25)
  assert.ok(Math.abs(right(mall.toward[0]-join.p[0],mall.toward[1]-join.p[1]))<2.2)
  assert.equal(itisMallSides.mallZ,23.55)
  assert.equal(itisMallSides.glassZ,16.42)
  assert.ok(itisMallSides.mallZ>hall.p[1]&&hall.p[1]>itisMallSides.glassZ)
})

test('C follows the actual Tallinnanaukio link before joining its westbound platform walk',()=>{
  const junction=[112.15,1.06]
  const street=itisStreetRoute('C'),inner=localWalk('C','westbound')!.path
  const fork=street.findIndex(p=>Math.hypot(p[0]-junction[0],p[2]-junction[1])<.001)
  assert.ok(fork>1)
  assert.deepEqual(street.slice(0,fork+1),itisStreetRoute('D').slice(0,fork+1))
  assert.ok(Math.abs(street[fork][1]-11.073)<.035)
  const pin=street[fork+1]
  assert.deepEqual([pin[0],pin[2]],doors.C.at)
  assert.ok(Math.abs(street.at(-1)![1]-streetY)<.01)
  assert.ok(street.at(-1)![0]<inner[1][0])
  assert.equal(inner.at(-1)![1],platformY)
  assert.equal(localWalk('C','eastbound'),undefined)
})

test('covered lower pavement is not lifted into a station doorway or treated as a deck',()=>{
  assert.equal(itisProofFoot([-34.64,5.08,-2.75]),undefined)
  assert.equal(itisProofFoot([112.15,5.1,1.06]),undefined)
  assert.equal(itisProofFoot([itisVestibule.join.p[0],5.245,itisVestibule.join.p[1]]),undefined)
  assert.equal(itisProofFoot([115.96,11,15.2]),undefined)
  assert.equal(itisProofFoot([113.15,11,25.9]),undefined)
  assert.equal(itisProofFoot([NaN,11,25.9]),undefined)
  assert.ok(itisProofFoot(tie))
})

for(const door of ['A','B','C','D'] as const)for(const hz of [15,60])test(`${door} returns to its source-side public tie at ${hz}Hz`,()=>{
  const route=itisStreetRoute(door)
  const speed=2.28
  let p=tie,max=0
  for(const path of [route,route.toReversed()])for(let i=1;i<path.length;i++){
    const [x,,z]=path[i-1],[u,,v]=path[i],l=Math.hypot(u-x,v-z)
    const n=Math.ceil(l*hz/speed)
    for(let k=1;k<=n;k++){
      const t=k/n,q=advanceItisProof(p,x+t*(u-x),z+t*(v-z))
      assert.ok(q,JSON.stringify({door,hz,i,k,p,x,z,u,v}))
      max=Math.max(max,Math.abs(q[1]-p[1]))
      p=q
    }
    assert.ok(Math.abs(p[1]-path[i][1])<.001)
  }
  assert.ok(Math.hypot(p[0]-tie[0],p[2]-tie[2])<.001)
  assert.ok(Math.abs(p[1]-tie[1])<.015)
  assert.ok(Math.abs(route.at(-1)![1]-10.9)<.016)
  assert.ok(max<.035)
})
