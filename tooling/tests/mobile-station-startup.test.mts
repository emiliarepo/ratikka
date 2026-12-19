import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene,PerspectiveCamera} from 'three'
import {createWarmup} from '../web/view/warm.js'

function observedWarmup(onTouchDevice:boolean){
  const events:string[]=[]
  const gl={
    info:{programs:[]},
    getRenderTarget:()=>null,
    setRenderTarget:()=>{},
    compile:()=>{events.push('compile')},
  } as unknown as Parameters<typeof createWarmup>[0]
  const rain={prepare:()=>{events.push('prepare')}} as unknown as Parameters<typeof createWarmup>[5]
  const city={} as Parameters<typeof createWarmup>[3]
  const warm=createWarmup(gl,new Scene(),new PerspectiveCamera(),city,
    {touch:false,quality:0,reflections:false},rain,()=>onTouchDevice)
  return {warm,events}
}

test('coarse-pointer startup avoids global compile even if touch controls are off; desktop still warms',async()=>{
  const existing=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{hidden:false}})
  try{
    const mobile=observedWarmup(true)
    await mobile.warm(true);await mobile.warm(true);await mobile.warm(false)
    assert.deepEqual(mobile.events,['prepare','prepare'])
    const desktop=observedWarmup(false)
    await desktop.warm(true);await desktop.warm(false)
    assert.deepEqual(desktop.events,['prepare','compile','prepare','compile'])
  }finally{
    if(existing)Object.defineProperty(globalThis,'document',existing)
    else Reflect.deleteProperty(globalThis,'document')
  }
})
