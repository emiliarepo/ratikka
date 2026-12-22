import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {canvasOf,drawnPicture,paintOnlyFor} from '../web/view/drawn.js'
import {heldBy} from '../web/view/held.js'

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

test('a renderer that says when it uploads can look at pictures for free',page(async()=>{
  let painted=0
  const map=drawnPicture(1024,512,()=>{painted++})
  const upload=paintOnlyFor((t:T.Texture)=>(t.image as HTMLCanvasElement).width)
  assert.equal((map.image as HTMLCanvasElement).width,0)
  assert.equal(upload(map),1024)
  await Promise.resolve()
  assert.equal((map.image as HTMLCanvasElement).width,0)
  assert.equal(painted,1)
}))

test('weighing the scene does not paint',page(async()=>{
  let painted=0
  const map=drawnPicture(1024,1024,()=>{painted++}),scene=new T.Scene()
  scene.add(new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({map})))
  assert.equal(heldBy(scene).picture,0)
  assert.equal(painted,0)
  await Promise.resolve()
}))
