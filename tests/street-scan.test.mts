// What the street scan works out without a graphics chip. qa/street_scan/check.mts tests the shader.
import assert from 'node:assert/strict'
import test from 'node:test'
import {FAULTS,Kind,read} from '../qa/street_scan/gpu.mjs'
import {BLOCK,BLOCKS,Soup} from '../qa/street_scan/scene.mjs'
import {encloses,headroomShortfall,levels,strays,walk} from '../qa/street_scan/shell.mjs'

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

test('a wall is not drawn when its cut names another triangle',()=>{
  // Two halves of a wall of 4 by 3 m, and one round the corner.
  const front=[0,0,0, 400,0,0, 400,300,0],upper=[0,0,0, 400,300,0, 0,300,0],side=[400,0,0, 400,0,500, 400,300,500]
  const tri=[...front,...upper,...side],lower=[0,0,0, 400,0,0, 200,150,0]
  assert.deepEqual(strays(tri,tri,[0,1,2]),[])
  // Cut smaller and up to 5 cm off, as rounding leaves it.
  assert.deepEqual(strays(tri,[...lower,...upper,...side],[0,1,2]),[])
  assert.deepEqual(strays(tri,[...lower.map((v,i)=>i%3===2?4:v),...upper,...side],[0,1,2]),[])
  for(const [wrong,area] of [[1,6e4],[2,7.5e4]]){
    const rest=[0,1,2].filter(n=>n!==wrong),found=strays(tri,[...lower,...rest.flatMap(n=>tri.slice(9*n,9*n+9))],[wrong,...rest])
    assert.deepEqual(found.map(s=>[s.triangle,s.area]),[[wrong,area]])
  }
})

test('a way keeps its level where decks cross above or below it',()=>{
  const along=(ground:number[],decks:number[][],bridge=false)=>walk(ground.map((y,n)=>levels(y,decks[n],bridge)))
  // A street over the mouth of a tunnel, and the one that goes into it.
  assert.deepEqual(along([17,9,9,17],[[],[17],[17],[]]),[17,17,17,17])
  assert.deepEqual(along([9.4,9,9],[[],[17],[17]]),[9.4,9,9])
  // A cycle bridge with a road bridge above it, also when it begins below that one.
  assert.deepEqual(along([24,20,20],[[],[24,35],[24]],true),[24,24,24])
  assert.deepEqual(along([20,20],[[24,35],[24,35]],true),[24,24])
  // A cycleway that lies on the roof of a tunnel for all its length, with the pit and its edge below.
  assert.deepEqual(along([22.1,16.6,22.1,16.6],[[24.6],[24.6],[24.6],[24.7]]),[24.6,24.6,24.6,24.7])
  // A street that lies below a wide bridge for all its length, and is less smooth.
  assert.deepEqual(along([9,9.4,9.1],[[17],[17],[17]]),[9,9.4,9.1])
  // A roof higher than the ground beside it stays a step, and a thin slab is walked on.
  assert.deepEqual(along([21.9,16.5,16.5,22.6],[[],[24.5],[24.5],[]]),[21.9,24.5,24.5,22.6])
  assert.deepEqual(along([9,9,9],[[],[9.4],[]]),[9,9.4,9])
  // Nothing is known of a missing tile.
  assert.deepEqual(walk([[9],[],[9.2]]),[9,undefined,9.2])
})

test('a lost underpass is visible even beside an existing high step',()=>{
  assert.equal(headroomShortfall(50,50,[51.5,58]).toFixed(2),'0.70')
  assert.equal(headroomShortfall(47.75,47.75,[51.5,58]),0)
  assert.equal(headroomShortfall(51.5,50,[51.5,58]),0)
  assert.equal(headroomShortfall(undefined,50,[51.5]),0)
})
