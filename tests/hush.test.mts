import assert from 'node:assert/strict'
import {test} from 'node:test'
import {HushLots,HushPlan} from '../web/scene/hush/plan.js'
import {DISTRICTS} from '../web/render/mains.js'
import {stutter} from '../web/town/buildings/after-dark.js'
import {float} from 'three/tsl'
import {valueOf} from './tsl-value.mjs'

const plans=Array.from({length:40},(_,seed)=>new HushPlan({x:100*seed,z:-70*seed},seed,seed+1))
test('every district goes dark once and gets its light back',()=>{
  for(const plan of plans){
    assert.equal(plan.districts.length,DISTRICTS)
    for(const one of plan.districts){
      assert.equal(plan.power(one,one.off-.01),1)
      assert.equal(plan.power(one,one.off+1),0)
      assert.equal(plan.power(one,one.on-.01),0)
      assert.equal(plan.power(one,one.on+1),1)
      assert.ok(one.on-one.off>30)
    }
    assert.equal(plan.gone(0),0)
    assert.equal(plan.gone(40),1)
    assert.equal(plan.gone(plan.end),0)
  }
})
test('the darkness comes from the horizon towards the eye',()=>{
  const seed=3,from=1,plan=new HushPlan({x:0,z:0},from,seed),far=(d:number)=>plan.district(Math.cos(from)*d,Math.sin(from)*d)
  assert.ok(far(2400).off<far(0).off&&far(0).off<far(-2400).off)
  assert.ok(far(2400).on<far(0).on)
})
test('no large part of the picture ever changes more than three times in a second',()=>{
  for(const plan of plans){
    const changes=plan.districts.flatMap(({off,on,share})=>[[off,share],[on,share]])
    for(const [at] of changes){
      const near=plan.districts.filter(one=>one===plan.district(at,at))
      assert.equal(near.length,1)
    }
    // One place goes out once and comes on once.
    let last=1,turns=0
    for(let t=0;t<plan.end;t+=.02){
      const now=plan.mains(t,plan.districts[5].x,plan.districts[5].z)
      if(Math.sign(now-last)&&(now===0||now===1))turns++
      last=now
    }
    assert.equal(turns,2)
  }
})
test('the eye gets used to the dark in some ten seconds, and never jumps',()=>{
  const [plan]=plans,{off}=plan.district(0,0)
  assert.ok(plan.eyes(off+10,0,0)>.85&&plan.eyes(off+2,0,0)<.5)
  let last=0
  for(let t=0;t<plan.end;t+=1/60){
    const now=plan.eyes(t,0,0)
    assert.ok(Math.abs(now-last)<.04)
    last=now
  }
  assert.ok(last<.001)
})
test('it is rare, comes on a clear winter night only, and never twice',()=>{
  const when={season:'winter',weather:'clear',hour:23,busy:false}
  let next=0
  const lots=new HushLots(()=>[0,.5,.2,0,.5][next++]??0)
  assert.equal(lots.at(500,when),undefined)
  assert.ok(lots.at(541,when)!>=0)
  lots.reset()
  assert.equal(lots.at(1e4,when),undefined)
  for(const other of [{season:'summer'},{weather:'snow'},{hour:15},{busy:true}])assert.equal(new HushLots(()=>0).at(1000,{...when,...other}),undefined)
  let had=0
  for(let i=0;i<6000;i++)had+=Number(new HushLots().at(1000,when)!==undefined)
  assert.ok(had>300&&had<510,String(had))
})

test('a shop comes back with a dip or two that nobody has to turn away from',()=>{
  for(let seed=.01;seed<1;seed+=.07){
    const light=Array.from({length:400},(_,i)=>valueOf(stutter(float(seed),float(i/50)))[0])
    assert.equal(light[0],0)
    assert.ok(Math.abs(light.at(-1)!-1)<1e-6)
    // It gets brighter again at most twice, and not within a third of a second.
    const rises=light.flatMap((x,i)=>i&&x>.6&&light[i-1]<=.6?[i/50]:[])
    assert.ok(rises.length>=1&&rises.length<=3)
    for(let i=1;i<rises.length;i++)assert.ok(rises[i]-rises[i-1]>.34,seed+': '+rises.join())
  }
})
