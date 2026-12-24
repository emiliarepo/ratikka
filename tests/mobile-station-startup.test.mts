import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,PerspectiveCamera,Scene} from 'three'
import {createWarmup} from '../web/scene/warm.js'

type Display=Parameters<typeof createWarmup>[0]
const alone=(build:()=>Promise<unknown>)=>build()
const caughtUp=async()=>{}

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
    // A second look finds no further view of the city.
    const events:string[]=[],once=['frame','compile','frame']
    const display={alone,caughtUp,render(){},getRenderTarget:()=>null,setRenderTarget(){},compileAsync:async()=>{events.push('compile')}} as unknown as Display
    const warm=createWarmup(display,scene,()=>{},()=>phone)
    const frame=()=>{events.push('frame');display.render(scene,camera)}
    await warm(true,frame)
    assert.deepEqual(events,[])
    await warm(false,frame);await warm(false,frame)
    assert.deepEqual(events,[...once,...phone?once:[]])
  }
}))

test('the frame before the shaders are ready draws only its separate passes',()=>onPage(async()=>{
  const scene=new Scene(),baked=new Scene(),camera=new PerspectiveCamera(),drawn:Object3D[]=[]
  const render=(root:Object3D)=>{drawn.push(root)}
  const display={alone,caughtUp,render,getRenderTarget:()=>null,setRenderTarget(){},compileAsync:async()=>{}} as unknown as Display
  const warm=createWarmup(display,scene,()=>{},()=>true)
  await warm(false,()=>{display.render(scene,camera);display.render(baked,camera)})
  assert.deepEqual([...new Set(drawn)],[baked])
  assert.equal(display.render,render,'drawing works again')
  await assert.rejects(warm(false,()=>{throw Error('lost')}))
  assert.equal(display.render,render,'a failed frame gives drawing back')
}))

test('each mirror is prepared after the one before, and the target is given back',()=>onPage(async()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(),mirror=new PerspectiveCamera(),seen:unknown[]=[]
  let busy=0,target:unknown='screen',cleared=0
  const display={alone,caughtUp,render(){},getRenderTarget:()=>target,setRenderTarget(to:unknown){target=to},
    async compileAsync(_scene:Scene,eye:PerspectiveCamera){
      assert.equal(busy++,0)
      seen.push(eye)
      await Promise.resolve()
      target='left behind'
      busy--
    }} as unknown as Display
  await createWarmup(display,scene,()=>{cleared++},()=>false)(false,()=>{display.render(scene,mirror);display.render(scene,camera)})
  assert.deepEqual(seen,[mirror,camera])
  assert.equal(target,'screen')
  assert.ok(cleared>=seen.length)
}))
