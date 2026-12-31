import test from 'node:test'
import assert from 'node:assert/strict'
import {packAt} from '../web/render/pack.js'

test('the bays carry most ice in February, some in December, and more in a deep frost',()=>{
  const on=(month:number,day:number)=>packAt(new Date(2027,month,day,12))
  assert.ok(on(11,5)<on(0,15)&&on(0,15)<on(1,15)&&on(2,28)<on(1,15))
  assert.ok(on(11,5)>0&&on(1,15)<=1)
  // No jump between two days, also at the turn of the year and of a month.
  for(let day=0;day<89;day++)assert.ok(Math.abs(on(11,1+day)-on(11,2+day))<.05,`day ${day}`)
  assert.ok(packAt()>.6&&packAt(undefined,{depth:1})>packAt())
})
