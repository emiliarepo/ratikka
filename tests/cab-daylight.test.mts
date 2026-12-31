import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry} from 'three'
import {complete} from '../web/core/works.js'
import {exitOf,seenOutside} from '../web/vehicles/desk/openings.js'

const cab={rake:.32,bow:.18,width:1.06,foot:1.4,top:2.5,side:1.3,hood:[.5,1.57,.77] as const},GAP=.1,LOW=[-1.3,.3,-.1],[A,B,C]=[27,25,21]
/** The four ways out at the point of the grid nearest to a place, each as the way to its light and its share of the sphere. */
const look=(seen:Float32Array,...at:readonly [number,number,number])=>{
  const [i,j,k]=at.map((v,n)=>Math.max(0,Math.min([A,B,C][n]-1,Math.floor((v-LOW[n])/GAP))))
  return [0,1,2,3].map(way=>[...seen.subarray((i+A*way+A*4*(j+B*k))*4).slice(0,4)])
}
const share=(ways:number[][])=>ways.reduce((sum,[,,,w])=>sum+w,0)
const slab=(w:number,h:number,d:number,x:number,y:number,z:number)=>new BoxGeometry(w,h,d).translate(x,y,z)

test('a ray leaves through the glass and through nothing else',()=>{
  const eye=[0,1.9,1.4]
  assert.equal(exitOf(cab,eye,[0,.2,-.98])?.[1],0)
  assert.equal(exitOf(cab,eye,[0,-.1,-.995])?.[1],1)
  assert.equal(exitOf(cab,eye,[-.98,0,-.2])?.[1],2)
  assert.equal(exitOf(cab,eye,[.98,0,-.2])?.[1],3)
  assert.equal(exitOf(cab,eye,[0,1,0]),undefined,'the roof')
  assert.equal(exitOf(cab,eye,[0,0,1]),undefined,'the wall behind')
  assert.equal(exitOf(cab,[0,.8,.5],[0,0,-1]),undefined,'below the windscreen')
})

test('a desk keeps the day out of the room for the knees, and daylight fades towards the back',()=>{
  const seen=complete(seenOutside(slab(2.6,.06,.8,0,1.33,.55),cab))
  const top=share(look(seen,0,1.5,.5)),knees=share(look(seen,0,.9,.4)),back=share(look(seen,0,1.5,1.7))
  assert.ok(top>.15&&top<.6,`${top}`)
  assert.ok(knees<top*.1,`${knees}`)
  assert.ok(back<top*.7,`${back} beside ${top}`)
})

test('light keeps its direction: the left window lights from the left, and a post takes away only its side',()=>{
  const open=complete(seenOutside(slab(.01,.01,.01,0,.4,1.8),cab)),[,,left,right]=look(open,0,1.7,1)
  assert.ok(left[0]<0&&right[0]>0&&Math.abs(left[0]+right[0])<.03)
  const shut=complete(seenOutside(slab(.04,1.6,2,-1.02,1.9,.9),cab)),[,,wall,free]=look(shut,0,1.7,1)
  assert.ok(wall[3]<.002&&Math.abs(free[3]-right[3])<.002)
})
