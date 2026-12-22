import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {releasePage} from '../web/render/recovery.js'
import {askToCollect} from '../web/core/collect.js'

test('a page that closes gives back its arrays and pictures, and only then loses its context',()=>{
  const order:string[]=[],scene=new T.Scene(),shape=new T.BufferGeometry(),shared=new Float32Array(3000)
  shape.setAttribute('position',new T.BufferAttribute(shared,3))
  shape.addEventListener('dispose',()=>order.push('shape'))
  const canvas={width:512,height:256,getContext(){}}
  const bitmap={width:64,height:64,closed:false,close(){this.closed=true}}
  const data=new T.DataTexture(new Uint8Array(4096),32,32)
  const pictures=[new T.Texture(canvas as never),new T.Texture(bitmap as never),data]
  for(const map of pictures)scene.add(new T.Mesh(shape,new T.MeshBasicMaterial({map})))
  releasePage({dispose:()=>order.push('renderer'),forceContextLoss:()=>order.push('context'),
    getContext:()=>({flush:()=>order.push('flush')})},scene)
  assert.deepEqual(order,['shape','renderer','flush','context'])
  assert.deepEqual([canvas.width,canvas.height,bitmap.closed],[0,0,true])
  // Older browsers cannot detach an array and leave it to be collected.
  if('transfer' in ArrayBuffer.prototype)assert.deepEqual([shared.length,data.image.data!.length],[0,0])
})

test('asking for a collection never stops the page',()=>{
  askToCollect()
  const {Memory}=WebAssembly
  try{
    WebAssembly.Memory=function(){throw RangeError('none left')} as never
    askToCollect()
  }finally{WebAssembly.Memory=Memory}
})
