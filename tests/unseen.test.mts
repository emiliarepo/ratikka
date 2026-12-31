import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createEyes,showing,type Fronts} from '../web/render/unseen.js'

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

test('a second look goes through a tram that hides the street for a moment, but not through a house',async()=>{
  const scene=new T.Scene(),tram=new T.Mesh(new T.BoxGeometry(4,4,1),new T.MeshBasicMaterial()),house=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial())
  tram.position.z=-5;house.position.z=-20
  scene.add(tram,house);scene.updateMatrixWorld()
  let drawn:T.Object3D[]=[]
  const display={domElement:{width:100,height:100},getRenderTarget:()=>null,setRenderTarget(){},render(){},
    withKeep(keep:(o:T.Object3D)=>boolean){drawn=[tram,house].filter(keep)},
    readRenderTargetPixelsAsync:(_:T.RenderTarget,_x:number,_y:number,w:number,h:number)=>Promise.resolve(new Float32Array(w*h*2))}
  const eyes=createEyes(display as unknown as Parameters<typeof createEyes>[0],scene,eye,()=>false,o=>o===tram)
  await eyes.measure()
  assert.deepEqual(drawn,[tram,house])
  const points=await eyes.measure(true)
  assert.deepEqual(drawn,[house])
  assert.ok(points.get(tram)!>0,'the tram itself still counts')
})
