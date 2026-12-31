import test from 'node:test'
import assert from 'node:assert/strict'
import {undergrowth} from '../web/town/flora/undergrowth.js'

const FACTOR=3,DIM=192*FACTOR+2,LAWN=1,WOOD=2,PATH=6
/** A flat tile, painted by the metre. */
function tile(paint:(x:number,z:number)=>number){
  const ground=new Uint8Array(DIM*DIM)
  for(let j=0;j<DIM;j++)for(let i=0;i<DIM;i++)ground[j*DIM+i]=paint((i-.5)/FACTOR,(j-.5)/FACTOR)
  return {key:'0_0',x:0,z:0,dim:DIM,factor:FACTOR,ground,h:new Int16Array(193*193),blocked:new Uint8Array(193*193/8+1)}
}
const trees=Array.from({length:18*18},(_,i):[number,number,number,number,string,number]=>[20+i%18*6,0,20+Math.floor(i/18)*6,14,'pine',i])

test('young trees close the edge of a wood and leave its paths free',()=>{
  const path=(x:number)=>Math.abs(x-70)<1,wood=tile((x,z)=>path(x)?PATH:x>15&&x<125&&z>15&&z<125?WOOD:LAWN),young=undergrowth(wood,trees)
  assert.ok(young.length>80&&young.length<600,`${young.length}`)
  const deep=(x:number,z:number)=>Math.min(x-15,125-x,z-15,125-z,Math.abs(x-70)),edge=young.filter(([x,,z])=>deep(x,z)<8)
  // The ring along the edge and the path is about as large as what lies deeper.
  assert.ok(edge.length>young.length*.7,`${edge.length} of ${young.length} stand along the edge`)
  for(const [x,y,z,high,,,,east,south] of young){
    assert.ok(x>15&&x<125&&z>15&&z<125,'in the wood')
    assert.ok(Math.abs(x-70)>3.4,`one hangs over the path at ${x}`)
    assert.ok(trees.every(tree=>Math.hypot(tree[0]-x,tree[2]-z)>.5),'inside a trunk')
    assert.ok(Math.hypot(east,south)<.4)
    assert.ok(high+y>.99&&high+y<5.01&&y<0,`${high+y} m tall`)
  }
  const tall=young.map(([,y,,high])=>high+y)
  assert.ok(tall.filter(h=>h<2).length>young.length*.15&&tall.filter(h=>h>3.5).length>young.length*.15,'of all heights')
  // At the left edge the light comes from the left, and none leans back into the wood.
  const left=young.filter(([x,,z])=>x<20&&z>30&&z<110),leaning=left.filter(([,,,,,,,east])=>east<-.08)
  assert.ok(leaning.length>left.length*.2&&leaning.length<left.length*.8,`${leaning.length} of ${left.length} lean out`)
  assert.ok(left.every(([,,,,,,,east])=>east<.25))
  assert.deepEqual(undergrowth(wood,trees),young,'the same ones every time')
})

test('no young trees come up on a lawn or around two trees',()=>{
  assert.equal(undergrowth(tile(()=>LAWN),trees).length,0)
  assert.equal(undergrowth(tile(()=>WOOD),trees.slice(0,2)).length,0)
})
