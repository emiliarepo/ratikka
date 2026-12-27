import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,PerspectiveCamera,Scene} from 'three'
import {createWarmup} from '../web/scene/warm.js'

type Display=Parameters<typeof createWarmup>[0]
const alone=(build:()=>Promise<unknown>)=>build()

async function onPage(run:()=>Promise<void>){
  const existing=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{hidden:false}})
  try{await run()}
  finally{
    if(existing)Object.defineProperty(globalThis,'document',existing)
    else Reflect.deleteProperty(globalThis,'document')
  }
}

test('a phone builds the shaders of its first picture before every journey',()=>onPage(async()=>{
  const scene=new Scene(),camera=new PerspectiveCamera()
  // A second look finds no further view of the city.
  const events:string[]=[],once=['frame','compile','frame']
  const display={alone,render(){},getRenderTarget:()=>null,setRenderTarget(){},compileAsync:async()=>{events.push('compile')}} as unknown as Display
  const warm=createWarmup(display,scene,()=>{})
  const frame=()=>{events.push('frame');display.render(scene,camera)}
  await warm(frame);await warm(frame)
  assert.deepEqual(events,[...once,...once])
}))

test('the frame before the shaders are ready draws only its separate passes',()=>onPage(async()=>{
  const scene=new Scene(),baked=new Scene(),camera=new PerspectiveCamera(),drawn:Object3D[]=[]
  const render=(root:Object3D)=>{drawn.push(root)}
  const display={alone,render,getRenderTarget:()=>null,setRenderTarget(){},compileAsync:async()=>{}} as unknown as Display
  const warm=createWarmup(display,scene,()=>{})
  await warm(()=>{display.render(scene,camera);display.render(baked,camera)})
  assert.deepEqual([...new Set(drawn)],[baked])
  assert.equal(display.render,render,'drawing works again')
  await assert.rejects(warm(()=>{throw Error('lost')}))
  assert.equal(display.render,render,'a failed frame gives drawing back')
}))

test('each mirror is prepared after the one before, and the target is given back',()=>onPage(async()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(),mirror=new PerspectiveCamera(),seen:unknown[]=[]
  const notes:string[]=[]
  let busy=0,target:unknown='screen',cleared=0
  const display={alone,render(){},getRenderTarget:()=>target,setRenderTarget(to:unknown){target=to},
    async compileAsync(_scene:Scene,eye:PerspectiveCamera,_target:null,progress:(event:{loaded:number;total:number})=>void){
      assert.equal(busy++,0)
      seen.push(eye)
      for(let loaded=1;loaded<=100;loaded++)progress({loaded,total:100})
      await Promise.resolve()
      target='left behind'
      busy--
    }} as unknown as Display
  await createWarmup(display,scene,()=>{cleared++})(()=>{display.render(scene,mirror);display.render(scene,camera)},step=>notes.push(step))
  assert.deepEqual(notes,[1,2].flatMap(view=>['start','99/100 left','50/100 left','1/100 left','done'].map(step=>`shader view ${view} ${step}`)))
  assert.deepEqual(seen,[mirror,camera])
  assert.equal(target,'screen')
  assert.ok(cleared>=seen.length)
}))

test('the phone pause precedes gathering and can leave the page hidden',()=>onPage(async()=>{
  const scene=new Scene(),events:string[]=[]
  const display={alone,pauseBeforeView:true,render(){},getRenderTarget(){},setRenderTarget(){}} as unknown as Display
  const warm=createWarmup(display,scene,()=>{})
  const pending=warm(()=>events.push('frame'),line=>events.push(line))
  assert.deepEqual(events,['waiting 2 s before the first view'])
  Object.assign(document,{hidden:true})
  await pending
  assert.deepEqual(events,['waiting 2 s before the first view'])
}))
