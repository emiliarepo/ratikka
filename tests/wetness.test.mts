import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWetness,wetness} from '../web/render/wetness.js'

/** Minutes until the street is dry, in steps of a frame. */
function drying(hz:number,sky:{sun?:number;wind?:number}={}){
  const street=createWetness()
  street.step(0,{weather:'rain'})
  let seconds=0
  while(street.step(1/hz,{weather:'clear',...sky})>0&&seconds<7200)seconds+=1/hz
  return seconds/60
}

test('a street starts as its weather is, and rain soaks it in two minutes',()=>{
  const street=createWetness()
  assert.equal(street.step(0,{weather:'rain'}),1)
  street.reset()
  assert.equal(street.step(0,{weather:'overcast'}),0)
  assert.ok(Math.abs(street.step(60,{weather:'rain'})-.5)<1e-9)
  assert.equal(street.step(90,{weather:'rain'}),1)
})

test('it dries slowly, sooner in sun and wind, alike at 15 and 60 Hz',()=>{
  const dull=drying(15),bright=drying(15,{sun:1,wind:.5})
  assert.ok(dull>12&&dull<16,`${dull} minutes when dull`)
  assert.ok(bright>6&&bright<dull*.6,`${bright} minutes in the sun`)
  assert.ok(Math.abs(drying(60)-dull)<.05)
})

test('a jump in time starts afresh',()=>{
  for(const jump of [-1,3600,NaN]){
    const street=createWetness()
    street.step(0,{weather:'rain'})
    assert.equal(street.step(jump,{weather:'clear'}),0)
  }
})

test('without a history the ground is wet only while it rains',()=>{
  assert.equal(wetness({weather:'rain'}),1)
  assert.equal(wetness({weather:'clear'}),0)
  assert.equal(wetness({weather:'clear',wet:.4}),.4)
})

test('a trip starts as wet as the rain before it left the street, and rain makes it wetter',()=>{
  const street=createWetness()
  street.before=()=>.6
  assert.equal(street.step(0,{weather:'clouds'}),.6)
  assert.ok(street.step(60,{weather:'clouds'})<.6)
  street.reset()
  assert.equal(street.step(0,{weather:'rain'}),1)
})
