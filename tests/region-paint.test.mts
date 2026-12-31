import test from 'node:test'
import assert from 'node:assert/strict'
import {complete} from '../web/core/works.js'
import {paintRegion} from '../web/scene/above/region.js'

const shapes=(kind:string,...rings:readonly (readonly number[])[])=>{
  let n=0
  return {kind,points:Int16Array.from(rings.flat()),ends:Uint32Array.from(rings,ring=>n+=ring.length),boxes:new Int16Array(4*rings.length)}
}

test('the picture of the region has water with islands, greenery, streets and the light of lamps',()=>{
  const map=complete(paintRegion({batches:[
    shapes('sea',[-80,-80,80,-80,80,80,-80,80,-80,-80],[-40,-40,-40,40,40,40,40,-40,-40,-40]),
    shapes('green',[-36,-32,-4,-32,-4,-4,-36,-4]),
    shapes('main',[-160,120,160,120]),
  ]},[-160,-160,160,160],[[100,-100,1]],8))
  const {data,width}=map.image as {data:Uint8Array;width:number},at=(x:number,z:number)=>[...data.subarray(4*(Math.floor((z+160)/8)*width+Math.floor((x+160)/8)),4*(Math.floor((z+160)/8)*width+Math.floor((x+160)/8))+4)]
  assert.equal(width,40)
  assert.deepEqual(at(-60,0),[255,0,0,0],'the sea')
  assert.deepEqual(at(20,20),[0,0,0,0],'an island in it')
  assert.deepEqual(at(-20,-20),[0,255,0,0],'a wood on the island')
  assert.deepEqual(at(-36.1,-20),[0,128,0,0],'its edge, where half of a point is wood')
  assert.ok(at(0,118)[2]>200&&at(0,122)[2]>200&&at(0,140)[2]===0,'a street')
  assert.ok(at(100,-100)[3]>at(116,-100)[3]&&at(116,-100)[3]>0&&at(140,-100)[3]===0,'a lamp')
})
