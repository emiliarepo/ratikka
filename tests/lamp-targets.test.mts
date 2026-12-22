import test,{type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {localLights} from '../web/render/optics/lamps.js'

const city={layers:{landmarks:{visible:false},objects:{visible:false}},square:[],active:new Map<string,never>()}
const PIXELS=482*1046
// Draw one lit lamp against a renderer that only records its targets.
function targets(t:TestContext,coarse:boolean){
  t.mock.timers.enable({apis:['setTimeout']})
  let now=0
  t.mock.method(performance,'now',()=>now)
  const before=Object.getOwnPropertyDescriptor(globalThis,'matchMedia')
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:coarse})})
  t.after(()=>{
    if(before)Object.defineProperty(globalThis,'matchMedia',before)
    else Reflect.deleteProperty(globalThis,'matchMedia')
  })
  const live=new Set<T.WebGLRenderTarget>()
  const renderer={render(){},setClearColor(){},getClearAlpha:()=>1,getClearColor:(c:T.Color)=>c,
    setRenderTarget(target:T.WebGLRenderTarget){
      if(!live.has(target))target.addEventListener('dispose',()=>live.delete(target))
      live.add(target)
    }}
  const value=<V,>(v:V)=>({value:v}),vector=()=>value(new T.Vector4(1,1,0,0))
  const lights=localLights(renderer as unknown as T.WebGLRenderer,new T.PerspectiveCamera(),city,{
    image:value(new T.Texture()),depthMap:value(null),spill:value(null),hasSpill:value(0),pixel:value(new T.Vector2()),
    clipRange:value(new T.Vector2()),frustum:vector(),high:value(1),film:value(1),skyFill:value(new T.Color()),
    carSide:vector(),carAhead:vector(),pane:vector()})
  const frame=(night:number)=>lights.draw({night,weather:'clouds',dynamicLamps:night?[[0,0,-9,15,100,1,1,1]]:[]},482,1046)
  const bytes=()=>[...live].reduce((sum,{width,height,texture})=>sum+width*height*(texture.type===T.HalfFloatType?8:4),0)/PIXELS
  return {frame,bytes,wait(ms:number){now+=ms;t.mock.timers.tick(ms)}}
}

for(const [coarse,most] of [[true,8],[false,12]] as const)
  test(`${coarse?'a phone':'a desktop'} lights lamps in ${most} bytes a pixel and gives them back`,t=>{
    const {frame,bytes,wait}=targets(t,coarse)
    frame(0)
    assert.equal(bytes(),0)
    frame(1)
    assert.equal(bytes(),most)
    wait(15_000)
    frame(1)
    wait(15_000)
    assert.equal(bytes(),most,'lamps were lit 15 s ago')
    wait(10_000)
    assert.equal(bytes(),0)
    frame(1)
    assert.equal(bytes(),most)
  })
