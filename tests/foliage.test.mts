import test from 'node:test'
import assert from 'node:assert/strict'
import {BLADE,DEAD_BOX,HEAD,HEAD_LEAF,LEAF_SIDE,SHOOT_SIDE,SHRUBS,SORTS,VARIANTS,drawLeaf,drawShoot,drawShrubs,leafBox,shareOf,shootOf,sortOf} from '../web/town/flora/foliage.js'

const all=[...SORTS,...SHRUBS]
const covered=(data:Uint8Array)=>data.reduce((sum,v,i)=>sum+(i%4===3&&v>127?1:0),0)

test('every species has leaves of its own shape, cut out of their box',()=>{
  assert.deepEqual([0,1,7,8,9,10,11,12,13,14,15].map(id=>SORTS[sortOf(id)]),['birch','linden','maple','oak','rowan','willow','cherry','birch','linden','maple','oak'])
  const shapes=all.map((_,sort)=>drawLeaf(sort))
  for(const [sort,{side,data}] of shapes.entries()){
    const share=shareOf(sort)
    assert.ok(share>.1&&share<.75,`${all[sort]} covers ${share.toFixed(2)} of its box`)
    for(let i=0;i<side;i++)for(const at of [i,(side-1)*side+i])assert.ok(data[at*4+3]<128,`${all[sort]} is cut off at the side of its box`)
    for(const other of shapes.slice(sort+1)){
      let apart=0
      for(let i=3;i<data.length;i+=4)apart+=Math.abs(data[i]-other.data[i])/255
      assert.ok(apart>side*side*.03,'no two kinds look alike')
    }
  }
  assert.ok(leafBox(SORTS.indexOf('willow')).half<leafBox(SORTS.indexOf('linden')).half/2,'a willow has narrow leaves')
})

test('the card of a shoot has all its leaves, where they stand nearby too',()=>{
  for(let sort=0;sort<all.length;sort++)for(let variant=0;variant<VARIANTS;variant++){
    const {leaves,long,half}=shootOf(sort,variant),{side,data}=drawShoot(sort,variant)
    assert.ok(leaves.length>=6)
    for(const {x,y,a,long:own} of leaves){
      // The middle of the blade.
      const u=x+Math.cos(a)*own*.45,v=y+Math.sin(a)*own*.45,p=Math.floor(u/long*side),q=Math.floor((v/half+1)/2*side)
      let there=0
      for(let i=-3;i<4;i++)for(let k=-3;k<4;k++)there=Math.max(there,data[((q+k)*side+p+i)*4+3]??0)
      assert.ok(there>127,`${all[sort]} lacks a leaf`)
    }
    assert.ok(covered(data)>side*side*.12)
  }
})

test('a shrub has leaves of two to six centimetres, on sheets that end with a dead twig and a head of flowers',()=>{
  assert.equal(BLADE.length,SHRUBS.length)
  for(const long of BLADE)assert.ok(long>=.02&&long<=.06,`${long} m`)
  const {leaves,shoots}=drawShrubs(),one=LEAF_SIDE**2*4,two=SHOOT_SIDE**2*4
  assert.equal(leaves.length,one*(HEAD_LEAF+1))
  assert.equal(shoots.length,two*(HEAD+1))
  assert.ok(covered(shoots.subarray(HEAD*two))>SHOOT_SIDE**2*.2,'flowers')
  const dead=covered(shoots.subarray((HEAD-1)*two,HEAD*two))
  assert.ok(dead>SHOOT_SIDE**2*.01&&dead<SHOOT_SIDE**2*.15,'a dead twig is thin')
  assert.ok(DEAD_BOX[0]<.3)
})
