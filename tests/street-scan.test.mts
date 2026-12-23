// What the street scan works out without a graphics chip. qa/street_scan/check.mts tests the shader.
import assert from 'node:assert/strict'
import test from 'node:test'
import {FAULTS,Kind,read} from '../qa/street_scan/gpu.mjs'
import {BLOCK,BLOCKS,Soup} from '../qa/street_scan/scene.mjs'
import {encloses} from '../qa/street_scan/shell.mjs'

test('a row of the shader becomes a place in the city',()=>{
  const view={x:1000,y:11.6,z:-500,ahead:1,tx:1,tz:0,rise:0,foot:1.6},fault=FAULTS.indexOf('gap under a house')
  const words=new Uint32Array(2*FAULTS.length*3),row=(FAULTS.length+fault)*3
  // Second view, picture to the east, a pixel beside the middle, 20 m away, 60 cm high.
  words.set([31,2000<<16|1<<14|64<<7|64,60],row)
  const [first,second]=read(words,[view,view])
  assert.ok(first.every(f=>f===undefined))
  assert.deepEqual(second.flatMap((f,n)=>f?[FAULTS[n]]:[]),['gap under a house'])
  const found=second[fault]!
  assert.deepEqual([found.pixels,found.distance,found.size],[31,20,.6])
  assert.ok(Math.hypot(found.x-1020,found.y-11.6,found.z+500)<.3)
})

test('triangles are sorted into blocks, and those that reach far out of theirs come last',()=>{
  const soup=new Soup(),flat=(x:number,z:number,size:number)=>[x,0,z,x+size,0,z,x,0,z+size]
  soup.add(flat(192+BLOCK*2+5,5,3),Kind.wall)
  soup.add(flat(192+5,5,60),Kind.house)
  soup.add(flat(192+5,BLOCK+5,3),Kind.deck)
  const {data,starts}=soup.pack(192,0)!,kinds=new Uint32Array(data),count=(block:number)=>starts[block+1]-starts[block]
  assert.equal(starts.at(-1),9)
  assert.deepEqual([2,BLOCKS,BLOCKS*BLOCKS].map(count),[3,3,3])
  for(const [block,kind] of [[2,Kind.wall],[BLOCKS,Kind.deck],[BLOCKS*BLOCKS,Kind.house]])assert.equal(kinds[4*starts[block]+3],kind)
  assert.equal(new Soup().pack(0,0),undefined)
})

test('a wall that faces the wrong way does not open a house, and a missing one does',()=>{
  // A block of 10 m without a floor.
  const at=[[0,0],[10,0],[10,10],[0,10]],walls=at.map(([a,b],i)=>{
    const [c,d]=at[(i+1)%4]
    return [a,0,b, c,0,d, c,10,d, a,0,b, c,10,d, a,10,b]
  }),roof=[0,10,0, 10,10,0, 10,10,10, 0,10,0, 10,10,10, 0,10,10]
  const turned=walls.map((wall,i)=>i?wall:[5,4,3,2,1,0].flatMap(n=>wall.slice(3*n,3*n+3)))
  for(const block of [[...walls.flat(),...roof],[...turned.flat(),...roof],[...walls.slice(1).flat(),...roof]]){
    assert.ok(encloses(block,[4,2,3]))
    assert.ok(!encloses(block,[4,2,-1]))
    assert.ok(!encloses(block,[4,11,3]))
  }
})
