import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Mesh,MeshBasicMaterial,PerspectiveCamera,RenderTarget,Scene,type Object3D} from 'three'
import {createEarly,firstOfEach} from '../web/scene/early.js'

Object.assign(globalThis,{document:{hidden:false}})
const eye=()=>{const e=new PerspectiveCamera(60,.6,.1,1000);e.updateProjectionMatrix();return e}
const box=(material:MeshBasicMaterial,z:number,size=1)=>{const m=new Mesh(new BoxGeometry(size,size,size),material);m.position.z=z;m.geometry.computeBoundingSphere();m.updateMatrixWorld();return m}

test('One shape is enough for each shader, the largest in view first',()=>{
  const scene=new Scene(),[a,b,c]=[1,2,3].map(()=>new MeshBasicMaterial())
  const far=box(a,-90),near=box(a,-80),large=box(b,-60,20),behind=box(c,40)
  scene.add(far,near,large,behind)
  assert.deepEqual(firstOfEach([scene],eye(),new WeakMap).map(f=>f.o),[large,far])
})

/** Holds each order until the test lets it go. */
function card(){
  const orders:{shapes:readonly Object3D[];finish():void}[]=[]
  return {orders,sent:0,
    holds:()=>true,initTexture(){},sendShape(){this.sent++;return 0},drawn:async()=>{},
    ahead(_scene:unknown,_view:unknown,shapes:readonly Object3D[]){
      let finish=()=>{}
      const ready=new Promise<void>(done=>{finish=done})
      orders.push({shapes,finish})
      return {ready,done:false,dropped:()=>false}
    }}
}
const soon=()=>new Promise(done=>setTimeout(done,5))

test('A few at a time, and nothing more once the ride wants its own',async()=>{
  const scene=new Scene(),display=card()
  for(let i=0;i<12;i++)scene.add(box(new MeshBasicMaterial(),-20-i))
  const early=createEarly(display as unknown as Parameters<typeof createEarly>[0],scene,eye(),new RenderTarget(1,1),()=>[scene])
  early.begin(eye())
  await soon()
  assert.deepEqual(display.orders.map(o=>o.shapes.length),[5])
  display.orders[0].finish()
  await soon()
  assert.equal(display.orders.length,2)
  const stopped=early.stop()
  display.orders[1].finish()
  await stopped
  assert.equal(display.orders.length,2)
  assert.equal(early.built,10)
  assert.equal(new Set(display.orders.flatMap(o=>o.shapes)).size,10)
})
