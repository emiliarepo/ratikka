import assert from 'node:assert/strict'
import {test} from 'node:test'
import {doors,footprints,itisWorld,localWalk,banks,railY,surveyPlatformY,platformY,streetY} from '../web/metro/itakeskus/layout.js'

test('survey levels stay independent of the M300 boarding approximation',()=>{
  assert.equal(railY,5.205)
  assert.equal(surveyPlatformY,6.255)
  assert.equal(streetY,10.9)
  assert.ok(Math.abs(platformY-surveyPlatformY-.05)<1e-10)
  assert.ok(Math.abs(platformY-railY-1.10)<1e-10)
})

test('retain exact HSL door IDs with two opposite faces on the western hall and a separate C roof',()=>{
  assert.deepEqual(Object.values(doors).map(d=>d.id),['n663817612','n663817610','n664811218','n11947656005'])
  assert.deepEqual(Object.values(doors).map(d=>d.zone),['west','west','east','mall'])
  assert.ok(doors.A.at[1]-doors.A.outside[1]>3)
  assert.ok(doors.B.outside[1]-doors.B.at[1]>3)
  const [a,b,c,d]=Object.values(doors)
  const expected=[
    [7272.15752,-4466.82983],[7276.80267,-4458.40107],[7392.78471,-4537.28721],[7403.14457,-4521.20005],
  ]
  for(const [i,p] of [a,b,c,d].entries()){
    const [x,y,z]=itisWorld([p.at[0],streetY,p.at[1]])
    assert.ok(Math.hypot(x-expected[i][0],z-expected[i][1])<.003)
    assert.equal(y,streetY)
  }
  assert.ok(Math.max(...footprints.east.map(p=>p[1]))<Math.min(...footprints.mall.map(p=>p[1])))
})

test('A/B use the same cross-concourse and reach either island; eastern direct C/D proof does not imply a cross-through',()=>{
  for(const deck of ['eastbound','westbound'] as const){
    const a=localWalk('A',deck)!,b=localWalk('B',deck)!
    assert.deepEqual(a.path.slice(3),b.path.slice(3))
    assert.ok(a.path.every((p,i)=>!i||p[1]<=a.path[i-1][1]))
    assert.equal(a.path.at(-1)![1],platformY)
    assert.equal(b.path.at(-1)![1],platformY)
    const source=deck==='westbound'?'C':'D'
    const opposite=deck==='westbound'?'D':'C'
    const direct=localWalk(source,deck)!
    assert.equal(localWalk(opposite,deck),undefined)
    assert.equal(direct.path.at(-1)![1],platformY)
    assert.ok(direct.bank.bottom<direct.bank.top)
  }
  assert.equal(banks.eastW.lanes,1)
  assert.equal(banks.eastE.lanes,3)
})
