import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {canvasOf,drawnPicture,paintAhead,paintOnlyFor,shrink,shrunk} from '../web/render/drawn.js'
import {complete} from '../web/core/works.js'
import {heldBy} from '../web/render/held.js'

function page(run:()=>Promise<void>){
  return async()=>{
    const values={matchMedia:()=>({matches:true}),document:{createElement:()=>({width:300,height:150,getContext:()=>({drawImage(){}})})}}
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
  const read=paintOnlyFor((map:T.Texture)=>map.image as HTMLCanvasElement)
  const steps=paintAhead(map)
  steps.next()
  assert.deepEqual(done,[0])
  assert.equal(read(map).width,64)
  assert.deepEqual(done,[0,1,2])
  await Promise.resolve()
  complete(steps)
  assert.deepEqual([done.length,canvas.width],[3,0],'the reader finished it and it is gone')
  complete(paintAhead(map))
  await Promise.resolve()
  assert.deepEqual([done.length,canvas.width],[6,64],'it stays until its upload')
  assert.equal(read(map).width,64)
  await Promise.resolve()
  assert.deepEqual([done.length,canvas.width],[6,0])
}))

test('whoever paints ahead hears that the painter waits for another frame',page(()=>{
  const map=drawnPicture(64,64,function*(){yield;yield 'wait'})
  assert.deepEqual([...paintAhead(map)],[undefined,'wait',undefined])
  return Promise.resolve()
}))

test('the tree atlas can pause and change seasons before its upload',page(async()=>{
  const {atlas}=await import('../web/town/flora/atlas.js')
  const {species,model}=await import('../web/town/flora/trees.js')
  let season:'summer'|'winter'='summer',clears=0,sprays=0,itself=0
  const context=new Proxy({},{get:(_,key)=>key==='drawImage'?(from:unknown)=>{sprays++;if(from===canvas)itself++}:key==='clearRect'?(_x:number,_y:number,w:number)=>{if(w===2048)clears++}:
    String(key).includes('Gradient')?()=>({addColorStop(){}}):()=>undefined})
  const map=atlas(species.map((_,i)=>model(i)),()=>season,()=>false)
  const canvas=canvasOf(map.source)!
  Object.assign(canvas,{getContext:()=>context})
  const steps=paintAhead(map)
  for(let i=0;i<12;i++)assert.equal(steps.next().done,false)
  assert.ok(sprays>0)
  season='winter'
  complete(steps)
  assert.equal(clears,1)
  assert.equal(itself,0,'an iPhone copies a canvas that is drawn on itself whole, for every spray')
  const read=paintOnlyFor((map:T.Texture)=>map.image as HTMLCanvasElement)
  assert.equal(read(map).width,2048)
  await Promise.resolve()
  assert.equal(canvas.width,0)
  map.dispose()
}))

test('a picture that is to be small goes up halved, but whoever paints another picture from it sees all of it',page(async()=>{
  const sign=drawnPicture(1024,512,()=>{}),seen:number[]=[],board=drawnPicture(256,256,()=>{seen.push((sign.image as HTMLCanvasElement).width)})
  const upload=paintOnlyFor((t:T.Texture)=>{const {width,height}=t.image as HTMLCanvasElement;return [width,height]})
  shrink(sign,2)
  assert.deepEqual(shrunk(sign),{width:1024,height:512,small:true})
  assert.deepEqual(upload(sign),[256,128])
  await Promise.resolve()
  assert.deepEqual(upload(board),[256,256])
  assert.deepEqual(seen,[1024])
  await Promise.resolve()
  shrink(sign,0)
  assert.deepEqual(upload(sign),[1024,512])
}))
