import test from 'node:test'
import assert from 'node:assert/strict'
import type {WalkGround} from '../qa/bridge-walks.mjs'
import {audit,compareDeck,spanWalk} from '../qa/junonkatu-crossing.mjs'

test('a similarly shaped deck on a different level does not pass',()=>{
  const intended={},other={}
  assert.equal(compareDeck({y:3.37},{object:other,y:3.37},intended).status,'different-level')
  assert.equal(compareDeck(null,{object:intended,y:3.37},intended).status,'unrendered-deck')
  assert.equal(compareDeck({y:3.4},{object:intended,y:3.47},intended).status,'height-disagreement')
  assert.equal(compareDeck({y:3.371},{object:intended,y:3.37},intended).status,'matched')
})

test('a span with two clear ends still fails if movement stops in the interior',()=>{
  const deck={}
  const ground:WalkGround={
    surface(x,z,y){return {x,z,y,kind:'walk',object:deck,blocked:false}},
    move(p,dx,dz){if(Math.abs(p.x+dx)<.4)return false;p.x+=dx;p.z+=dz;return true}
  }
  const bank=[{x:-3,y:3.37,z:0},{x:3,y:3.37,z:0}]
  for(const [i,start] of bank.entries()){
    const result=spanWalk(ground,start,bank[1-i],deck)
    assert.equal(result.status,'blocked')
    assert.ok('at' in result && Math.abs(result.at.x)<.4)
  }
})

test('packed crossing matches visible deck, both banks and the separate water level',async t=>{
  const web=process.env.RATIKKA_JUNONKATU_WEB
  if(!web)return t.skip('Requires the matching public/prepared web build and Junonkatu tiles')
  const {results}=await audit(web)
  assert.equal(results.length,9)
  for(const r of results){
    assert.deepEqual(Object.keys(r.counts),['matched'])
    assert.ok((r.counts.matched??0)>100&&r.worst<.04)
    assert.ok(r.lower.checked>100&&r.lower.wrongDeck===0)
    assert.ok(r.spans.every(s=>s.status==='connected'))
    assert.ok(r.landings.every(s=>['connected','hard-material-transition'].includes(s.status)))
  }
})
