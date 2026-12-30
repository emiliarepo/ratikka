import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {showing,type Fronts} from '../web/render/unseen.js'

const eye=new T.PerspectiveCamera(60,1,.1,1000)
eye.updateMatrixWorld()
/** A picture of 100 by 100 points in which everything stands this far away. */
const fronts=(metres:number):Fronts=>({data:Float32Array.from({length:20000},(_,i)=>i%2?metres:1),width:100,height:100,row:200,step:2})
const box=(x:number,z:number,size=1)=>new T.Box3().setFromCenterAndSize(new T.Vector3(x,0,z),new T.Vector3(size,size,size))
const points=(shape:T.Box3,front:Fronts)=>showing(shape,eye.matrixWorldInverse,eye.projectionMatrix,front)

test('a house in front hides what stands behind it, and nothing else',()=>{
  assert.equal(points(box(0,-30),fronts(20)),0)
  assert.ok(points(box(0,-10),fronts(20))>50)
  assert.ok(points(box(0,-30),fronts(0))>0,'before the sky')
})

test('a piece that reaches in front of the house may show',()=>{
  assert.ok(points(box(0,-20,8),fronts(18))>0)
})

test('what the eye may sit in counts as seen, and what is behind it does not',()=>{
  assert.equal(points(box(0,0,4),fronts(20)),Infinity)
  assert.equal(points(box(0,30),fronts(0)),0)
  assert.equal(points(box(200,-30),fronts(0)),0,'beside the picture')
})
