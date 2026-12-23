import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createPassing,LOOKS,passingSky,SHOWER,TURN,turningSky,type Look} from '../web/render/passing.js'
import {createWetness,rainfall} from '../web/render/wetness.js'

const clouds={weather:'clouds',season:'summer',live:false} as const
const parts=['cloud','mist','fall','fair','open','wind','air'] as const
function smooth(a:Look,b:Look,s:number){
  for(const part of parts)assert.ok(Math.abs(a[part]-b[part])<.002,`${part} at ${s} s`)
}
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
  let last:Look=LOOKS[weather]
  for(let s=0;s<SHOWER;s+=1/15){
    const sky=passingSky(s,weather)
    assert.ok(sky)
    smooth(sky,last,s)
    assert.equal(sky.weather==='rain',sky.fall>0)
    last=sky
  }
  smooth(last,LOOKS[weather],SHOWER)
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
    last=street.step(1/15,{...sky,turning:sky,sun,wind:.5})
    if(!sky.fall&&s>600&&sky.cloud<.6&&last>.15)wetSun+=1/15
  }
  assert.ok(grey>.9,`only ${grey} grey before the first drops`)
  assert.ok(wetSun>240,`${wetSun} s of sun on wet stone`)
  assert.ok(last<.02,`${last} still wet at the end`)
})

test('a real change turns the sky slowly, between any two weathers',()=>{
  const weathers=['clear','clouds','overcast','mist','rain','snow'] as const
  for(const from of weathers)for(const to of weathers){
    let last:Look=LOOKS[from]
    for(let s=0;s<TURN;s+=1/15){
      const sky=turningSky(s,{...LOOKS[from],weather:from},to)
      assert.ok(sky)
      smooth(sky,last,s)
      last=sky
    }
    smooth(last,LOOKS[to],TURN)
  }
})

for(const hz of [15,60])test(`when the rain stops in Helsinki, the street of a trip dries slowly at ${hz} Hz`,()=>{
  const passing=createPassing(dice(0)),street=createWetness()
  let weather:'rain'|'clouds'='rain'
  const drive=(seconds:number)=>{
    let level=0,rain=0,look:Look=LOOKS[weather]
    for(let i=0;i<seconds*hz;i++){
      const turning=passing.step(1/hz,{weather,season:'autumn',live:true})
      const sky={weather:turning?.weather??weather,turning}
      look=turning??LOOKS[weather]
      rain=rainfall(sky)
      level=street.step(1/hz,{...sky,wind:.5})
    }
    return {level,rain,look}
  }
  assert.equal(drive(60).level,1)
  weather='clouds'
  const first=drive(1)
  assert.ok(first.rain>.99&&first.look.cloud>.99,'the rain does not stop at once')
  assert.equal(drive(180).rain,0)
  const later=drive(240)
  assert.ok(later.level>.4&&later.level<.8,`${later.level} wet after four dry minutes`)
  assert.equal(later.look,LOOKS.clouds)
  assert.equal(drive(900).level,0)
})

test('the player picks a sky at once, but a real one goes on from what is shown',()=>{
  const passing=createPassing(dice(.9)),sky={season:'autumn',live:true} as const
  passing.step(0,{...sky,weather:'rain'})
  passing.step(1,{...sky,weather:'clouds'})
  const shown=passing.step(100,{...sky,weather:'clouds'})
  const next=passing.step(.01,{...sky,weather:'clear'})
  assert.ok(shown&&next)
  smooth(shown,next,0)
  assert.equal(passing.step(1,{...sky,live:false,weather:'rain'}),undefined)
})
