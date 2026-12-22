import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {canvasOf,drawnPicture,paintAhead} from '../web/render/drawn.js'
import {complete} from '../web/core/works.js'
import {heldBy} from '../web/render/held.js'

function page(run:()=>Promise<void>){
  return async()=>{
    const values={matchMedia:()=>({matches:true}),document:{createElement:()=>({width:300,height:150,getContext:()=>({})})}}
    for(const [name,value] of Object.entries(values))Object.defineProperty(globalThis,name,{configurable:true,value})
    try{await run()}finally{for(const name of Object.keys(values))Reflect.deleteProperty(globalThis,name)}
  }
}

test('a drawn picture exists only while it is uploaded',page(async()=>{
  let painted=0
  const map=drawnPicture(1024,512,()=>{painted++}),canvas=canvasOf(map.source)!
  assert.equal(painted,0)
  assert.equal(canvas.width,0)
  const image=map.image as HTMLCanvasElement
  assert.deepEqual([image.width,image.height,(map.image as HTMLCanvasElement).width,painted],[1024,512,1024,1])
  await Promise.resolve()
  assert.deepEqual([canvas.width,canvas.height],[0,0])
  // A restored graphics context, or a second reader, gets the same picture.
  assert.equal((map.image as HTMLCanvasElement).width,1024)
  assert.equal(painted,2)
}))

test('weighing the scene does not paint',page(async()=>{
  let painted=0
  const map=drawnPicture(1024,1024,()=>{painted++}),scene=new T.Scene()
  scene.add(new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({map})))
  assert.equal(heldBy(scene).picture,0)
  assert.equal(painted,0)
  await Promise.resolve()
}))

test('a picture painted ahead in parts is painted once, also when it is read half way',page(async()=>{
  const done:number[]=[]
  const map=drawnPicture(64,64,function*(){for(let i=0;i<3;i++){done.push(i);yield}}),canvas=canvasOf(map.source)!
  const steps=paintAhead(map)
  steps.next()
  assert.deepEqual(done,[0])
  assert.equal((map.image as HTMLCanvasElement).width,64)
  assert.deepEqual(done,[0,1,2])
  await Promise.resolve()
  complete(steps)
  assert.deepEqual([done.length,canvas.width],[3,0],'the reader finished it and it is gone')
  complete(paintAhead(map))
  await Promise.resolve()
  assert.deepEqual([done.length,canvas.width],[6,64],'it stays until its upload')
  assert.equal((map.image as HTMLCanvasElement).width,64)
  await Promise.resolve()
  assert.deepEqual([done.length,canvas.width],[6,0])
}))
