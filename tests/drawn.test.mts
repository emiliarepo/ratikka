import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {canvasOf,drawnPicture,paintAhead,paintOnlyFor} from '../web/render/drawn.js'
import {complete} from '../web/core/works.js'
import {createPrimer} from '../web/render/prime.js'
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

test('a picture painted ahead in parts is painted once, also when it is read half way',page(async()=>{
  const done:number[]=[]
  const map=drawnPicture(64,64,function*(){for(let i=0;i<3;i++){done.push(i);yield}}),canvas=canvasOf(map.source)!
  const read=paintOnlyFor(()=>map.image as HTMLCanvasElement)
  const steps=paintAhead(map)
  steps.next()
  assert.deepEqual(done,[0])
  assert.equal(read().width,64)
  assert.deepEqual(done,[0,1,2])
  await Promise.resolve()
  complete(steps)
  assert.deepEqual([done.length,canvas.width],[3,0],'the reader finished it and it is gone')
  complete(paintAhead(map))
  await Promise.resolve()
  assert.deepEqual([done.length,canvas.width],[6,64],'it stays until its upload')
  assert.equal(read().width,64)
  await Promise.resolve()
  assert.deepEqual([done.length,canvas.width],[6,0])
}))

test('station pictures wait once per upload batch while each painter keeps its own steps',page(async()=>{
  const scene=new T.Scene(),group=new T.Group()
  scene.add(group)
  let parts=0
  for(const size of [64,64,512,64]){
    const map=drawnPicture(size,size,function*(){parts++;yield;parts++})
    group.add(new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial({map})))
  }
  const primer=createPrimer({
    ahead:()=>({done:true,ready:Promise.resolve(),dropped:()=>false}),
    holds:()=>false,getRenderTarget:()=>null,
  },scene,group)
  const waits:number[]=[]
  for(const step of primer.prepare(group))if(step==='wait')waits.push(parts)
  assert.deepEqual(waits,[6,8])
  primer.dispose()
}))
