import test from 'node:test'
import assert from 'node:assert/strict'
import {FloatType,Matrix4,RedFormat,Vector3} from 'three'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {Display} from '../web/render/gpu/display.js'
import {passPicture} from '../web/render/gpu/passes.js'
import {cinemaUniforms} from '../web/render/optics/cinema.js'
import {createSpace} from '../web/render/optics/space.js'
import {opticsUniforms} from '../web/render/optics/steps.js'
import {planted} from '../web/render/rainlight/met.js'
import {skyUniforms} from '../web/render/weather.js'
import {HIGH,LOW,MELTS,createThrown,frontsInSun,lowness,softAfter,type Hung} from '../web/render/optics/thrown.js'
import {CAR,PUB,TRAIN,TRAM,lookOf} from '../web/render/rainlight/passers.js'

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
  assert.deepEqual([undefined,'x34','sparakoff','sm5'].map(lookOf),[TRAM,TRAM,PUB,TRAIN])
  assert.ok(![TRAM,PUB,TRAIN].includes(CAR))
})

test('the light of a pane is sharp by the wall, soft across the road and a cloud beyond it',()=>{
  assert.ok(softAfter(5)<.12)
  assert.ok(Math.abs(softAfter(15)-.5)<.1)
  assert.ok(softAfter(30)>1.5)
})

test('by day hardly a pane keeps a patch of its own over the road, and in low sun some do',()=>{
  const kept=(far:number,[from,to]:readonly [number,number])=>1-Math.min(1,Math.max(0,(far-from)/(to-from)))
  const patches=({clear,from,to}:typeof HIGH,far:number)=>clear*kept(far,[from,to])+(1-clear)*kept(far,MELTS)
  assert.equal(lowness(Math.sin(50*Math.PI/180)),0)
  assert.equal(lowness(Math.sin(10*Math.PI/180)),1)
  assert.ok(patches(HIGH,8)<.05,'too many patches at noon')
  assert.ok(patches(LOW,20)>.2,'low sun has lost its show')
})

test('the light of the panes builds its shaders and is drawn on Ultra',async()=>{
  bePage()
  const card=createCard()
  card.plug()
  const display=new Display(card.canvas,await (await navigator.gpu.requestAdapter())?.requestDevice())
  await display.init()
  display.adjust(false)
  const range=passPicture({type:FloatType,format:RedFormat}),target=passPicture(),sky=skyUniforms()
  sky.sunDir.value.set(-.9,.3,.1).normalize()
  sky.sunBright.value=1
  planted.value=1
  const thrown=createThrown(display,createSpace(target.texture,range.texture),sky,opticsUniforms(),cinemaUniforms(),()=>[hung(9,3,0,west),hung(9,6,4,west)])
  try{
    thrown.update(eye,1,true)
    thrown.draw(target)
    // Six rings around the two leaves of two windows.
    assert.equal(thrown.count,24)
    assert.deepEqual(display.faults,[])
  }finally{
    planted.value=0
    thrown.dispose()
    display.dispose()
  }
})
