import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {frontsInSun,type Hung} from '../web/render/optics/thrown.js'
import {CAR,LIME,PUB,TRAIN,TRAM,lookOf} from '../web/render/rainlight/passers.js'

/** A window of `w` by `h` metres that looks along `angle`, counted from the way of z. */
const hung=(x:number,y:number,z:number,angle:number,part='window-classic',w=1.3,h=1.8):Hung=>
  ({part,matrix:new Matrix4().makeRotationY(angle).setPosition(x,y,z),middle:new Vector3(x,y+h/2,z),size:[w,h],bay:[0,0,0,0]})
const eye=new Vector3(0,1.7,0),west=-Math.PI/2,east=Math.PI/2

test('only the windows that the sun shines on throw it into the street',()=>{
  const sun=new Vector3(-.9,.3,.1).normalize(),panes=[hung(9,3,0,west),hung(9,6,4,west),hung(-9,3,0,east)]
  const fronts=frontsInSun(panes,eye,sun)
  assert.equal(fronts.length,1)
  assert.deepEqual(fronts[0].panes,panes.slice(0,2))
  assert.ok(Math.abs(fronts[0].x+1)<1e-9)
})

test('two fronts that look nearly the same way share a map, and a side street has its own',()=>{
  const sun=new Vector3(-.7,.3,.7).normalize()
  const fronts=frontsInSun([hung(9,3,0,west),hung(9,3,9,west+.03),hung(9,3,20,west+.02),hung(30,3,-60,0)],eye,sun)
  assert.deepEqual(fronts.map(front=>front.panes.length),[3,1],'the nearer and larger front does not come first')
})

test('doors, balconies and windows a long way off throw nothing',()=>{
  const sun=new Vector3(-1,.2,0).normalize()
  assert.equal(frontsInSun([hung(9,0,0,west,'door-classic'),hung(9,3,0,west,'balcony-jugend'),hung(200,3,0,west)],eye,sun).length,0)
})

test('a pane tells a tram from a train, the pub and a car',()=>{
  assert.deepEqual([undefined,'x34','sparakoff','sm5'].map(lookOf),[TRAM,LIME,PUB,TRAIN])
  assert.ok(![TRAM,LIME,PUB,TRAIN].includes(CAR))
})
