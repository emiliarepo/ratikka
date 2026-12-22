import test from 'node:test'
import assert from 'node:assert/strict'
import {cloudTravel} from '../web/render/weather.js'

test('gusts change cloud speed without reversing drift',()=>{
  const ends=[]
  for(const hz of [15,30,60]){
    let phase=0,oldPhase=0,oldReversals=0
    for(let i=1;i<=180*hz;i++){
      const t=i/hz
      const wind=.4224+.12*Math.sin(t*.19)*Math.sin(t*.07)
      const next=cloudTravel(phase,1/hz,wind)
      assert.ok(next>phase)
      phase=next
      if(t*wind<oldPhase)oldReversals++
      oldPhase=t*wind
    }
    assert.ok(oldReversals>0,'control must exhibit the original backtracking')
    ends.push(phase)
  }
  assert.ok(Math.max(...ends)-Math.min(...ends)<.01)
})

test('paused sky holds position and a new wind starts from that same point',()=>{
  const previous=cloudTravel(18000,1,.6)
  assert.equal(cloudTravel(previous,0,.2),previous)
  assert.equal(cloudTravel(previous,-1,.2),previous)
  assert.equal(cloudTravel(previous,1,.2),previous+.2)
})
