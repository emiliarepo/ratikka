import {test} from 'node:test'
import assert from 'node:assert/strict'
import {AROUND} from '../web/render/optics/lamps.js'

const SIZE=40,SKY=4000
type Field=readonly number[]
const field=(at:(x:number,y:number)=>number):Field=>Array.from({length:SIZE*SIZE},(_,n)=>at(n%SIZE,Math.floor(n/SIZE)))
/** The metres that the glow of a lamp sees: the farthest around each point, then the nearest of those. */
function behind(row:Field){
  const step=(from:Field,choose:(...all:number[])=>number)=>field((x,y)=>
    choose(...AROUND.map(([i,j])=>from[Math.min(SIZE-1,Math.max(0,y+j))*SIZE+Math.min(SIZE-1,Math.max(0,x+i))])))
  return step(step(row,Math.max),Math.min)
}
const sky=field(()=>SKY)

test('the glow of a lamp runs on behind wires along their whole width, or a broken dark band shows in the sky',()=>{
  for(const width of [1,2,3]){
    const upright=(x:number)=>x>=18&&x<18+width,level=(y:number)=>y>=20&&y<20+width
    assert.deepEqual(behind(field(x=>upright(x)?3:SKY)),sky,`${width} wide`)
    assert.deepEqual(behind(field((x,y)=>upright(x)||level(y)?3:SKY)),sky,`${width} wide, crossed by another`)
    // Beside the edge of the picture there is nothing to see past it.
    const aslant=behind(field((x,y)=>Math.abs(x-y)<width?3:SKY))
    for(let n=4;n<SIZE-4;n++)assert.equal(aslant[n*SIZE+n],SKY,`${width} wide and aslant`)
  }
  // The wire above a tram and the one that carries it run side by side.
  assert.deepEqual(behind(field(x=>x===18||x===19||x===21||x===22?3:SKY)),sky)
})

test('a house, a post or a road keeps its distance up to the edge, without a bright stripe in its middle',()=>{
  for(const width of [5,6,9]){
    const post=field(x=>x>=15&&x<15+width?20:SKY)
    assert.deepEqual(behind(post),post,`${width} wide`)
  }
  const road=field((_,y)=>5+y*y),seen=behind(road)
  for(let y=4;y<SIZE-4;y++)assert.equal(seen[y*SIZE+20],road[y*SIZE+20])
})
