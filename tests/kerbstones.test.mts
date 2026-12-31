import test from 'node:test'
import assert from 'node:assert/strict'
import {besideBridges} from '../web/town/ground/edges/runs.js'
import {trackFinder} from '../web/town/streets/signals/tracks.js'
import {stoneShape} from '../web/town/streets/roads/stone.js'

const N=194
const tile=(kerbRuns:unknown)=>({x:0,z:0,h:new Int16Array(193**2).fill(300),dim:N,factor:1,ground:new Uint8Array(N*N).fill(7,0,N*41).fill(6,N*41),kerbRuns})

test('the stones of the map stand on the ground with their front on its line and the pavement behind',()=>{
  const shape=stoneShape(tile([[2000,4000,11,300,0,0,100,0,-10]]))
  assert.ok(shape)
  const at=shape.getAttribute('position'),stone=shape.getAttribute('stone'),normal=shape.getAttribute('normal')
  let top=0
  for(let i=0;i<at.count;i++){
    assert.ok(at.getX(i)>=19.999&&at.getX(i)<=24.001)
    assert.ok(at.getZ(i)>=39.999&&at.getZ(i)<=40.146)
    assert.ok(at.getY(i)>2.97&&at.getY(i)<3.111)
    assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-5)
    top=Math.max(top,at.getY(i))
  }
  assert.ok(Math.abs(top-3.11)<1e-5)
  // Rows begin and end in the middle of a stone, so no sliver is left at an end.
  assert.equal(stone.getX(0),.5)
  assert.equal(stone.getX(at.count-1),4.5)
  // Every side looks out of the stone.
  const index=shape.getIndex()
  assert.ok(index)
  for(let i=0;i<index.count;i+=3){
    const [a,b,c]=[0,1,2].map(k=>index.getX(i+k)),e=[0,1,2].map(k=>at.getComponent(b,k)-at.getComponent(a,k)),f=[0,1,2].map(k=>at.getComponent(c,k)-at.getComponent(a,k))
    const cross=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]],out=cross.reduce((sum,v,k)=>sum+v*(normal.getComponent(a,k)+normal.getComponent(b,k)+normal.getComponent(c,k)),0)
    assert.ok(out>0,`triangle ${i/3} looks inwards`)
  }
})

test('a kerb in the middle of the paving is left out, for the street has one at its edge',()=>{
  const run=[2000,4000,11,300,0,0],inside=[2000,4150,11,300,0,0],stub=[2000,4150,11,50,0,0]
  const ends=(...runs:number[][])=>stoneShape(tile(runs))?.getAttribute('position').count
  assert.equal(ends(run,inside),ends(run))
  assert.equal(ends(inside),undefined)
  assert.ok(ends(stub))
})

test('a tile without kerbs from the map has no stones',()=>{
  assert.equal(stoneShape(tile(undefined)),undefined)
  assert.equal(stoneShape(tile([[1,2]])),undefined)
})

test('kerbs and dashes of a street on a bridge stay off the road below, and go on at both ends',()=>{
  const outline:[number,number][]=[[212,190],[216,190],[216,240],[212,240]]
  const {decks}=trackFinder({},192,[],[],[{outline}])(192,192)
  assert.deepEqual(decks,[outline])
  assert.equal(trackFinder({},192,[],[],[{outline}])(384,192).decks,undefined)
  // From 10 to 30 m in steps of 2 m. The bridge lies over 20 to 24 m.
  const run=[1000,4000,11,...Array.from({length:10},()=>[200,0,0]).flat()],away=[1000,9000,11,2000,0,0]
  const [west,east,other,...more]=besideBridges([run,away],192,192,decks??[]) as number[][]
  assert.deepEqual(more,[])
  assert.deepEqual([west.slice(0,3),west.length/3],[[1000,4000,11],5])
  assert.deepEqual([east.slice(0,3),east.length/3],[[2400,4000,11],4])
  assert.deepEqual(other,away)
  // A stone that lies under the bridge as a whole goes.
  assert.deepEqual(besideBridges([[2100,4000,11,100,0,0]],192,192,decks??[]),[])
})
