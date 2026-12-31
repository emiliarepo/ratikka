import assert from 'node:assert/strict'
import test from 'node:test'
import {SCRAPS,paperOf,scrapsNear} from '../web/life/answers/scraps.js'
import {blossoms} from '../web/town/flora/seasons.js'
import {species} from '../web/town/flora/trees.js'

test('paper is rare, and the same piece lies there at every visit',()=>{
  const seen=new Map<string,string>()
  for(let x=0;x<8000;x+=16)for(const one of scrapsNear(x,300,46)){
    const at=one.x+','+one.z
    assert.equal(seen.get(one.id)??at,at)
    seen.set(one.id,at)
    assert.ok(Math.hypot(one.x-x,one.z-300)<46)
  }
  // Two or three lie around the eye, over eight kilometres.
  assert.ok(seen.size>120&&seen.size<320,String(seen.size))
  assert.ok(scrapsNear(0,0,46).length<=SCRAPS)
})
test('most paper is small, and a page of a newspaper is rare',()=>{
  const all=Array.from({length:1000},(_,i)=>paperOf(i/1000)[0])
  assert.ok(all.filter(k=>k===7).length>400&&all.filter(k=>k===9).length<150)
})
test('cherries lose petals in spring and birches do not',()=>{
  const seeds=Array.from({length:700},(_,i)=>i*7919),share=(kind:typeof species[number])=>seeds.filter(s=>blossoms(species.indexOf(kind),s)).length/700
  assert.equal(share('cherry'),1)
  assert.equal(share('birch'),0)
  assert.ok(share('street linden')>.05&&share('street linden')<.25)
})
