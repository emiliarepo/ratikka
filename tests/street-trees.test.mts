import test from 'node:test'
import assert from 'node:assert/strict'
import {settle} from '../web/life/winter/litter.js'
import {footOf} from '../web/town/flora/feet.js'
import {LEAF,toneOf} from '../web/town/flora/timber.js'
import {random} from '../web/core/random.js'
import type {Plant} from '../web/town/flora/index.js'

/** A tile with a carriageway to the west of x=40, setts to the east of it, and a square of earth around a tree. */
function street(trees:readonly (readonly [x:number,z:number])[]=[]){
  const factor=3,dim=192*factor+2,ground=new Uint8Array(dim*dim).fill(11)
  for(let j=0;j<dim;j++)for(let i=0;i<=40*factor;i++)ground[j*dim+i]=7
  for(const [x,z] of trees)for(let j=-1;j<2;j++)for(let i=-1;i<2;i++)ground[(1+Math.floor(z*factor)+j)*dim+Math.floor(x*factor)+1+i]=15
  return {key:'0_0',x:0,z:0,dim,factor,ground,h:new Int16Array(193*193),blocked:new Uint8Array(193*193/8+1)}
}
const lime=(x:number,z:number,height=9,kind='street linden'):Plant=>[x,0,z,height,kind,5]

test('a tree in paving has a square along the street, and one in a lawn has none',()=>{
  const tile=street([[44,90]]),foot=footOf(tile,lime(44,90))
  assert.ok(foot)
  assert.ok(Math.abs(Math.sin(2*foot.yaw))<.01,`turned by ${foot.yaw}`)
  assert.equal(foot.staked,false)
  assert.ok(footOf(tile,lime(44,90,5))?.staked,'a young one has stakes')
  assert.equal(footOf(tile,lime(44,90,9,'pine')),undefined)
  assert.equal(footOf(tile,lime(40.5,90)),undefined,'half of it would lie on the road')
  tile.ground.fill(1)
  assert.equal(footOf(tile,lime(44,90)),undefined)
})

test('leaves from the carriageway lie in a drift along the kerb',()=>{
  const tile=street(),r=random(4)
  let drift=0,road=0
  for(let i=0;i<2000;i++){
    const home=settle(tile,40-4*r(),20+100*r(),r)
    if(!home)continue
    if(home[2]){
      drift++
      assert.ok(home[0]>38.8&&home[0]<40.8,`${home[0]}`)
    }else road++
  }
  assert.ok(drift>1700&&road<250,`${drift} at the kerb and ${road} on the road`)
  tile.ground.fill(1)
  assert.deepEqual(settle(tile,10,10,r),[10,10,false],'on grass they stay where they fall')
})

test('the corners of a leaf keep their place in one number',()=>{
  const most=LEAF.first+LEAF.sorts*LEAF.shoots*LEAF.tones*LEAF.corners-1
  assert.ok(most<=32767)
  assert.equal(toneOf(LEAF.first),0)
  assert.equal(toneOf(most),1)
})
