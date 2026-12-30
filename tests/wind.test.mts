import test from 'node:test'
import assert from 'node:assert/strict'
import {blowAt,blowing} from '../web/render/wind.js'

const settle=(time:number,hard=1,...rest:[Parameters<typeof blowing>[2]?,Parameters<typeof blowing>[3]?])=>blowing(time,hard,...rest)

test('gusts travel with the wind, from one tree of a row to the next',()=>{
  settle(1000)
  const along=(m:number):[number,number]=>[.912*m,-.411*m],before=Array.from({length:60},(_,i)=>blowAt(...along(i*3)))
  for(let i=1;i<=60;i++)settle(1000+i/20)
  // Three seconds at 9.5 m/s.
  const moved=3*9.5
  before.forEach((v,i)=>assert.ok(Math.abs(blowAt(...along(i*3+moved))-v)<.02))
})
test('it never blows harder than asked for, and never stops in a wind',()=>{
  settle(5000,.8)
  let low=9,high=0
  for(let x=0;x<900;x+=7)for(let z=0;z<900;z+=11){const v=blowAt(x,z);low=Math.min(low,v);high=Math.max(high,v)}
  assert.ok(high<=.8001&&high>.7,String(high))
  assert.ok(low>=.2&&low<.3,String(low))
})
test('a squall reaches one place after the other',()=>{
  settle(0,.5,{x:0,z:0,east:1,south:0,force:1.5})
  const calm=blowAt(200,0)
  assert.ok(calm<=.5)
  settle(.01,.5,{x:260,z:0,east:1,south:0,force:1.5})
  assert.ok(blowAt(200,0)>calm*2.5)
  settle(.02,.5)
})
test('the wind turns and strengthens without a jump of its gusts',()=>{
  settle(9000,.5)
  for(let i=1;i<200;i++){
    const a=blowAt(700,300)
    settle(9000+i/60,.5+i/200,undefined,[Math.cos(i/40),Math.sin(i/40)])
    assert.ok(Math.abs(blowAt(700,300)-a)<.08)
  }
})
