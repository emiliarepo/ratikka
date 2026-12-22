import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,PerspectiveCamera,Scene} from 'three'
import {createWarmup} from '../web/view/warm.js'

type Display=Parameters<typeof createWarmup>[0]

async function onPage(run:()=>Promise<void>){
  const existing=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{hidden:false}})
  try{await run()}
  finally{
    if(existing)Object.defineProperty(globalThis,'document',existing)
    else Reflect.deleteProperty(globalThis,'document')
  }
}

test('the title builds no shaders early, a desktop warms once and a phone before every journey',()=>onPage(async()=>{
  const scene=new Scene(),camera=new PerspectiveCamera()
  for(const phone of [true,false]){
    const events:string[]=[]
    const display={render(){},compileAsync:async()=>{events.push('compile')}} as unknown as Display
    const warm=createWarmup(display,scene,()=>phone)
    const frame=()=>{events.push('frame');display.render(scene,camera)}
    await warm(true,frame)
    assert.deepEqual(events,[])
    await warm(false,frame);await warm(false,frame)
    assert.deepEqual(events,phone?['frame','compile','frame','compile']:['frame','compile'])
  }
}))

test('the frame before the shaders are ready draws only its separate passes',()=>onPage(async()=>{
  const scene=new Scene(),baked=new Scene(),camera=new PerspectiveCamera(),drawn:Object3D[]=[]
  const render=(root:Object3D)=>{drawn.push(root)}
  const display={render,compileAsync:async()=>{}} as unknown as Display
  const warm=createWarmup(display,scene,()=>true)
  await warm(false,()=>{display.render(scene,camera);display.render(baked,camera)})
  assert.deepEqual(drawn,[baked])
  assert.equal(display.render,render,'drawing works again')
  await assert.rejects(warm(false,()=>{throw Error('lost')}))
  assert.equal(display.render,render,'a failed frame gives drawing back')
}))
