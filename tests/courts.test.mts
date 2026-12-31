import {test} from 'node:test'
import assert from 'node:assert/strict'
import {tidyCourts} from '../web/town/ground/courts.js'
import {decodeEdges} from '../web/town/ground/edges/index.js'
import type {Building} from '../web/town/ground/spatial.js'

const N=194
/** A tile in a suburb, with rectangles of a kind on a lawn, and an entry in its edge picture for every pair of neighbours that differ. */
function court(places:readonly (readonly [id:number,x:number,z:number,wide:number,deep:number])[],top=14){
  const ground=new Uint8Array(N*N).fill(1),out:number[]=[]
  for(const [id,x,z,w,d] of places)for(let v=z;v<z+d;v++)ground.fill(id,v*N+x,v*N+x+w)
  for(const [step,end] of [[1,N*N],[N,N*N-N]])for(let c=0;c<end;c++)if((step>1||(c+1)%N)&&ground[c]!==ground[c+step])out.push(1+c%250)
  for(let channel=0;channel<2;channel++)for(let c=0;c<N*N;c+=256)out.push(0,Math.min(255,N*N-c-1))
  const house={id:'b1',kind:'apartment',base:0,top,rings:[[[[i*192+80,k*192+60],[i*192+130,k*192+60],[i*192+130,k*192+72],[i*192+80,k*192+72]]]]} as unknown as Building
  return {ground,edges:new Uint8Array(out),factor:1,buildings:[house]}
}
const i=-18,k=-42,at=(g:Uint8Array,x:number,z:number)=>g[z*N+x]

test('a yard has one paving, its soil is gravel, and the edge picture still fits',()=>{
  const tile=court([[6,70,74,70,30],[11,80,88,40,3],[23,90,92,6,5],[15,70,74,60,12]]),was=decodeEdges(tile),before=tile.ground.slice()
  const edges=tidyCourts(tile,i,k)
  assert.equal(at(tile.ground,90,89),6)
  assert.equal(at(tile.ground,93,93),6)
  assert.equal(at(tile.ground,100,80),9)
  const now=decodeEdges({...tile,edges})
  assert.ok(was&&now)
  // Every edge that is left keeps its own entry.
  for(let c=0;c<N*N;c++)for(const [channel,step] of [[0,1],[1,N]]){
    const e=c+step
    if(e>=N*N||step===1&&(c+1)%N===0)continue
    assert.equal(now.data[c*4+channel],tile.ground[c]===tile.ground[e]?0:was.data[c*4+channel],`${before[c]} ${before[e]}`)
  }
})
test('streets, small houses and pieces that reach another tile keep their ground',()=>{
  const street=court([[7,60,80,80,8],[11,60,88,80,3],[6,60,91,80,20]]),low=court([[6,70,74,70,30],[11,80,80,40,3]],6),cut=court([[15,90,74,104,8]])
  for(const tile of [street,low,cut]){
    const before=tile.ground.slice()
    assert.deepEqual(tidyCourts(tile,i,k),tile.edges)
    assert.deepEqual(tile.ground,before)
  }
})
