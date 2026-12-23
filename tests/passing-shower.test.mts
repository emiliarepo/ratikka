import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createPassing,passingSky,SHOWER} from '../web/render/passing.js'
import {createWetness} from '../web/render/wetness.js'

const clouds={weather:'clouds',season:'summer',live:false} as const
/** Random numbers that repeat. */
const dice=(...rolls:number[])=>{let i=0;return()=>rolls[i++%rolls.length]}

test('one trip in five gets a shower, after a few dry minutes',()=>{
  let state=7,showers=0
  const random=()=>(state=Math.imul(state,1664525)+1013904223>>>0)/4294967296
  for(let trip=0;trip<400;trip++){
    const passing=createPassing(random)
    for(let s=0;s<1000;s+=20)if(passing.step(20,clouds)){
      assert.ok(s>=160,`rain clouds after ${s} s`)
      showers++
      break
    }
  }
  assert.ok(showers>50&&showers<110,`${showers} of 400 trips`)
})

test('it never touches real weather, a picked rain or a winter',()=>{
  for(const sky of [{...clouds,live:true},{...clouds,weather:'rain'},{...clouds,weather:'clear'},{...clouds,weather:'mist'},{...clouds,season:'winter'}] as const){
    const passing=createPassing(dice(0))
    for(let s=0;s<7200;s+=10)assert.equal(passing.step(10,sky),undefined)
  }
})

test("a new choice ends the shower at once",()=>{
  const passing=createPassing(dice(0,.99))
  passing.step(0,clouds)
  passing.begin(400)
  assert.equal(passing.step(1,clouds)?.weather,'rain')
  assert.equal(passing.step(1,{...clouds,live:true}),undefined)
  assert.equal(passing.step(1,clouds),undefined)
})

test('a long jump in time and another trip start afresh',()=>{
  const passing=createPassing(dice(.9))
  passing.step(0,clouds)
  passing.begin(400)
  assert.equal(passing.step(3600,clouds),undefined)
  passing.begin(400)
  passing.reset()
  assert.equal(passing.step(1,clouds),undefined)
})

for(const weather of ['clouds','overcast'] as const)test(`the sky moves without a jump, from ${weather} back to ${weather}`,()=>{
  const own=weather==='clouds'?.59:.934
  let last={cloud:own,mist:0,fall:0}
  for(let s=0;s<SHOWER;s+=1/15){
    const sky=passingSky(s,weather)
    assert.ok(sky)
    for(const part of ['cloud','mist','fall'] as const)
      assert.ok(Math.abs(sky[part]-last[part])<.002,`${part} at ${s} s`)
    assert.equal(sky.weather==='rain',sky.fall>0)
    last=sky
  }
  assert.ok(Math.abs(last.cloud-own)<.001&&last.mist<.001&&last.fall===0)
  assert.equal(passingSky(SHOWER,weather),undefined)
})

test('clouds come first, and the sun finds wet streets',()=>{
  const street=createWetness()
  let grey=0,wetSun=0,last=0
  for(let s=0;s<SHOWER;s+=1/15){
    const sky=passingSky(s,'clouds')
    assert.ok(sky)
    if(!sky.fall&&s<400)grey=Math.max(grey,sky.cloud)
    const sun=sky.cloud<.6?.9:.1
    last=street.step(1/15,{...sky,shower:sky,sun,wind:.5})
    if(!sky.fall&&s>600&&sky.cloud<.6&&last>.15)wetSun+=1/15
  }
  assert.ok(grey>.9,`only ${grey} grey before the first drops`)
  assert.ok(wetSun>150,`${wetSun} s of sun on wet stone`)
  assert.ok(last<.02,`${last} still wet at the end`)
})
