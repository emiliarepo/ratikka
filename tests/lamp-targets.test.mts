import test,{type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {localLights} from '../web/render/optics/lamps.js'
import {createSpace} from '../web/render/optics/space.js'
import {four,number,triple} from '../web/render/gpu/nodes.js'

const city={layers:{landmarks:{visible:false},objects:{visible:false},buildings:{visible:false}},square:[],active:new Map<string,never>()}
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
  const live=new Set<T.RenderTarget>(),drawn=new Set<T.Material>()
  let into:T.RenderTarget|undefined
  const renderer={api:'WebGPU',hasFeature:()=>true,render(o:T.Object3D){if(o instanceof T.Mesh&&into?.texture.format===T.RGBFormat)drawn.add(o.material as T.Material)},setClearColor(){},getClearAlpha:()=>1,getClearColor:(c:T.Color)=>c,
    setRenderTarget(target:T.RenderTarget){
      into=target
      if(!live.has(target))target.addEventListener('dispose',()=>live.delete(target))
      live.add(target)
    }}
  const lights=localLights(renderer as unknown as Parameters<typeof localLights>[0],new T.PerspectiveCamera(),city,{
    space:createSpace(new T.Texture(),new T.Texture()),spill:{value:0},high:number(1),film:number(1),skyFill:triple(),haze:number(),
    car:{carSide:four(),carAhead:four(),pane:four()}})
  const frame=(night:number)=>lights.draw({night,hour:23,weather:'clouds',dynamicLamps:night?[[0,0,-9,15,100,1,1,1]]:[]},482,1046)
  const bytes=()=>[...live].reduce((sum,{width,height,texture})=>sum+width*height*(texture.type===T.HalfFloatType?8:4),0)/PIXELS
  return {frame,bytes,drawn,wait(ms:number){now+=ms;t.mock.timers.tick(ms)}}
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

test('a phone adds lamplight to its picture without reading an alpha that is not there',t=>{
  const {frame,drawn}=targets(t,true)
  frame(1)
  assert.equal(drawn.size,1)
  for(const {blending,premultipliedAlpha} of drawn)assert.deepEqual([blending,premultipliedAlpha],[T.AdditiveBlending,true])
})
