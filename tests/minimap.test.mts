import assert from 'node:assert/strict'
import {test} from 'node:test'
import {facing,pace,zoomFor} from '../web/ui/map/mini.js'

test('the minimap names the way the player faces',()=>{
  assert.equal(facing(0),'north')
  assert.equal(facing(Math.PI/2),'east')
  assert.equal(facing(-Math.PI/2),'west')
  assert.equal(facing(Math.PI*7/4+.01),'north-west')
  assert.equal(facing(Math.PI*2-.01),'north')
})

test('a faster vehicle sees further, and a short stop keeps the zoom',()=>{
  const speeds=[0,10,17,30].map(v=>zoomFor(v,false,false))
  assert.deepEqual(speeds,[...speeds].sort((a,b)=>b-a))
  assert.equal(new Set(speeds).size,4)
  assert.ok(zoomFor(0,true,false)>speeds[0])
  let speed=0
  for(let t=0;t<20;t+=.2)speed=pace(speed,17,.2)
  const moving=zoomFor(speed,false,false)
  for(let t=0;t<15;t+=.2)speed=pace(speed,0,.2)
  assert.ok(zoomFor(speed,false,false)<zoomFor(0,false,false),'one stop does not zoom all the way in')
  assert.ok(moving<zoomFor(0,false,false))
})
