import assert from 'node:assert/strict'
import {test} from 'node:test'
import {makeHelmaSurface,triangleHeight,type Face} from '../web/stations/metro/tapiola/helma-surface.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

const P=(x:number,y:number,z:number):Point=>[x,y,z]
function rect(x:number,z:number,dx:number,dz:number,y:number,slope=0):Face[]{
  const a=P(x,y,z),b=P(x+dx,y+slope*dx,z),c=P(x+dx,y+slope*dx,z+dz),d=P(x,y,z+dz)
  return [[a,b,c],[a,c,d]]
}

test('support matches drawn triangle exactly without a diagonal walking seam',()=>{
  const slab=rect(2,3,4,3,8.0,.07)
  const deck=makeHelmaSurface(slab)
  assert.equal(deck.perimeter.length,4)
  assert.equal(triangleHeight(slab[0],4,4.5),8.14)
  assert.equal(deck.contact([4,8.14,4.5]),8.14)
  assert.deepEqual(deck.move([3,8.07,4.5],4,4.5),[4,8.14,4.5])
})

test('no snap below or above, no partial footprint, no unsupported crossing',()=>{
  const deck=makeHelmaSurface([...rect(1,1,1,2,8),...rect(2.2,1,1,2,8)])
  assert.equal(deck.contact([1.5,4,2]),undefined)
  assert.equal(deck.contact([1.5,12,2]),undefined)
  assert.equal(deck.contact([1.31,8,2]),undefined)
  assert.equal(deck.contact([1.5,8,1.31]),undefined)
  assert.equal(deck.contact([2.1,8,2]),undefined)
  assert.equal(deck.contact([2.7,8,2]),8)
  assert.equal(deck.move([1.5,8,2],2.7,2),undefined,'reject hopping across disconnected floors')
  assert.equal(deck.move([1.5,8,2],110,2),undefined,'reject out-of-band teleport')
})

test('reject torn shared elevations and stop on deliberate slope boundary',()=>{
  const [a,b]=rect(0,0,2,2,8,.21)
  assert.throws(()=>makeHelmaSurface([a,[P(0,9,0),b[1],b[2]]]),/Incompatible/)
  const deck=makeHelmaSurface([a,b])
  assert.equal(deck.contact([1,8.21,1]),8.21)
  assert.equal(deck.move([1,8.21,1],1.6,1),undefined)
  assert.throws(()=>makeHelmaSurface([a,a,a]),/Incompatible/)
})
