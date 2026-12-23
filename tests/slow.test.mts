import test from 'node:test'
import assert from 'node:assert/strict'
import {createSlow} from '../web/core/slow.js'

const spent={trams:4,city:20,picture:2},given=(shaders=100,pictures=50,tiles=9)=>({shaders,pictures,shapes:300,tiles})

test('a slow frame is named with its place, its parts and what was new',()=>{
  const slow=createSlow()
  slow.frame(16,8,spent,given(),' at 10 m, 1x')
  slow.frame(16,330,{...spent,picture:300},given(101,53,10),' at 1116 m, 8x')
  assert.deepEqual(slow.facts(),{},'its length is known at the next frame')
  slow.frame(351,8,spent,given(101,53,10),' at 1120 m, 8x')
  assert.deepEqual(slow.facts(),{'slow frames':'1 over 50 ms, 1 over 100 ms',
    'slowest frames':'351 ms at 1116 m, 8x: trams 4, city 20, picture 300, other 6, waiting 21; new: 1 shader, 3 pictures, 1 tile'})
})

test('only the slowest five are kept, and a pause is not one of them',()=>{
  const slow=createSlow()
  slow.frame(16,1,spent,given(),'')
  for(const gap of [60,70,80,90,110,120,55])slow.frame(gap,1,spent,given(),'')
  slow.pause();slow.frame(400,1,spent,given(),'')
  slow.frame(60000,1,spent,given(),'')
  const facts=slow.facts()
  assert.equal(facts['slow frames'],'7 over 50 ms, 2 over 100 ms')
  assert.deepEqual(facts['slowest frames'].split(' | ').map(line=>parseInt(line)),[120,110,90,80,70])
})

test('a frame that built shaders itself names what they were for',()=>{
  const slow=createSlow(),built=['maa 1_2 / ground','maa 1_2 / ground','Pasilansilta']
  slow.frame(16,8,spent,given(),'')
  slow.frame(16,900,spent,given(105),' at 9142 m, 1x',built)
  // The renderer clears its list for the next frame.
  built.length=0
  slow.frame(910,8,spent,given(105),'')
  assert.match(slow.facts()['slowest frames'],/new: 5 shaders; waited for shaders of maa 1_2 \/ ground, Pasilansilta$/)
})
