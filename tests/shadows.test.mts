import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {createShadows} from '../web/render/shadows.js'

test('shadow maps stay unreversed after a restored context',()=>{
  const seen:boolean[]=[]
  let back=true
  const fresh=()=>({enabled:true,autoUpdate:true,needsUpdate:false,render(){seen.push(back)}})
  const renderer={shadowMap:fresh(),domElement:new EventTarget(),
    state:{buffers:{depth:{getReversed:()=>back,setReversed(on:boolean){back=on}}}}}
  createShadows(renderer as unknown as T.WebGLRenderer,new T.DirectionalLight())
  const draw=()=>(renderer.shadowMap.render as (...args:unknown[])=>void)([],new T.Scene(),new T.PerspectiveCamera())
  draw()
  // Three replaces its shadow renderer before the game hears of the restored context.
  renderer.shadowMap=fresh()
  renderer.domElement.dispatchEvent(new Event('webglcontextrestored'))
  draw()
  assert.deepEqual(seen,[false,false])
  assert.equal(back,true)
})
