import test from 'node:test'
import assert from 'node:assert/strict'
import {createQuays} from '../web/town/water/quays/index.js'
import {firm} from '../web/town/water/quays/backfill.js'

/** A tile whose sea lies north of z = 100. Its lawn at 1.4 m starts `gap` metres behind that line. */
function shore(gap:number,lawn=140){
  const h=new Int16Array(193*193),dim=194
  for(let z=0;z<193;z++)for(let x=0;x<193;x++)h[z*193+x]=z>=100+gap?lawn:-160
  return {key:'0_0',x:0,z:0,dim,factor:1,h,ground:new Uint8Array(dim*dim).fill(2),blocked:new Uint8Array(4657)}
}
type Knot=[number,number,number,number,number,number]
const knot=(x:number,s:number):Knot=>[x,1.5,100,0,-1,s]
const pieces=(gap:number,lawn?:number)=>{
  const quays=createQuays(),made=quays.makeTile({...shore(gap,lawn),quays:[['q',1,knot(50,0),knot(52.4,2.4),null,[]]]},0)
  assert.ok(made)
  let faces=0
  made.traverse(o=>{if(o.name==='Waterfront masonry')faces=(o as unknown as {geometry:{index:{count:number}}}).geometry.index.count/3})
  quays.dispose()
  return faces
}

test('earth closes the trench behind a quay, and only where there is one',()=>{
  const whole=pieces(1)
  assert.equal(pieces(4),whole+2)
  // A pier has water on both sides, and no ground to reach.
  assert.equal(pieces(60),whole)
})
test('the fill ends on firm ground and never above the paving',()=>{
  const low=firm(knot(50,0),shore(4)),high=firm(knot(50,0),shore(4,300))
  assert.ok(low&&high)
  assert.ok(low.z>=104&&low.z<106&&Math.abs(low.y-1.35)<.05,JSON.stringify(low))
  assert.ok(high.y<1.5)
  assert.equal(firm(knot(50,0),shore(60)),null)
})
