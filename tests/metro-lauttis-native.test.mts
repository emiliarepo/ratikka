import assert from 'node:assert/strict'
import {test} from 'node:test'
import {lauttisBankDryAt,lauttisLink as M,otavantieMain as B} from '../web/stations/metro/lauttasaari/street.js'

test('Water is cut across the real B bank at sea level, never the outer paving or the upper/lower room',()=>{
  let witnesses=0
  for(let s=1.61;s<B.run-6.6;s+=.07){
    const [x,y,z]=B.xyz(s,0)
    assert(lauttisBankDryAt(x,y+.13,z))
    assert(!lauttisBankDryAt(x,y-.07,z))
    assert(!lauttisBankDryAt(x,y+6.11,z))
    for(const v of [B.walls[0]-.08,B.walls[1]+.08]){
      const [x,y,z]=B.xyz(s,v)
      assert(!lauttisBankDryAt(x,y+.13,z))
    }
    if(lauttisBankDryAt(x,.2,z))witnesses++
  }
  assert(witnesses>120)
  for(const [x,y,z] of [B.xyz(-.9,0),B.xyz(B.run+2,0),M.xyz(M.run/2,0)])assert(!lauttisBankDryAt(x,y+.13,z))
})
