import assert from 'node:assert/strict'
import {test} from 'node:test'
import {checkedCrossings,packedEntrances} from '../qa/metro-matinkyla-entrances.mjs'

test('offline records pair each mapped door with its own outward street handoff',()=>{
  const data=packedEntrances()
  assert.deepEqual(JSON.parse(JSON.stringify(data)),data)
  assert.equal(data.notDeployable,true)
  assert.deepEqual(data.stations.map(s=>[s.id,...s.entrances.map(e=>e.label+e.id)]),[
    ['2000106','Dn7896284964','En7883434396'],
    ['2000105','An4104677175','Cn5922413734'],
    ['2000104','Bn4104506147','An3995242872'],
  ])
  assert.equal(data.points.length,6)
  for(const s of data.stations)for(const e of s.entrances){
    const p=data.points.find(p=>p.station===s.id&&p.entrance===e.id)
    assert.ok(p)
    assert.equal(p.label,e.label)
    assert.equal(p.key,'15-0')
    assert.equal(p.bearing,Math.atan2(p.x-e.x,e.z-p.z))
  }
})

test('street handoffs tolerate reordering and reject lost, duplicated or shifted points',()=>{
  const data=packedEntrances()
  data.points.reverse()
  data.stations.reverse()
  assert.deepEqual(checkedCrossings(data),checkedCrossings(packedEntrances()))
  const removed=data.points.pop()!
  assert.throws(()=>checkedCrossings(data),assert.AssertionError)
  data.points.push(data.points[0])
  assert.throws(()=>checkedCrossings(data),assert.AssertionError)
  data.points.pop()
  data.points.push({...removed,x:removed.x+.1})
  assert.throws(()=>checkedCrossings(data),assert.AssertionError)
})
