import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Mesh,MeshBasicMaterial,Object3D,PerspectiveCamera,Scene} from 'three'
import {createWarmup} from '../web/scene/warm.js'

function observedWarmup(onTouchDevice:boolean){
  const events:string[]=[]
  const gl={
    info:{programs:[]},
    getRenderTarget:()=>null,
    setRenderTarget:()=>{},
    compile:()=>{events.push('compile')},
  } as unknown as Parameters<typeof createWarmup>[0]
  const rain={prepare:()=>{events.push('prepare')}} as unknown as Parameters<typeof createWarmup>[5]
  const city={active:new Map()}
  const warm=createWarmup(gl,new Scene(),new PerspectiveCamera(),city,
    {touch:false,quality:0,reflections:false},rain,()=>onTouchDevice)
  return {warm:(menu:boolean)=>warm(menu,()=>{events.push('frame')}),events}
}

test('title skips speculative compilation and only desktop warms the first journey',async()=>{
  const existing=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{hidden:false}})
  try{
    const mobile=observedWarmup(true)
    await mobile.warm(true);await mobile.warm(true);await mobile.warm(false)
    assert.deepEqual(mobile.events,['prepare','frame'])
    const desktop=observedWarmup(false)
    await desktop.warm(true)
    assert.deepEqual(desktop.events,[])
    await desktop.warm(false);await desktop.warm(false)
    assert.deepEqual(desktop.events,['prepare','compile'])
  }finally{
    if(existing)Object.defineProperty(globalThis,'document',existing)
    else Reflect.deleteProperty(globalThis,'document')
  }
})

test('a phone compiles what the first picture draws a few shaders at a time',async()=>{
  const existing=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{hidden:false}})
  try{
    const scene=new Scene(),camera=new PerspectiveCamera(),programs:{isReady():boolean;getUniforms():void}[]=[]
    const box=(name:string,x=0)=>{
      const mesh=new Mesh(new BoxGeometry(),new MeshBasicMaterial())
      mesh.name=name
      mesh.position.set(x,0,-5)
      return mesh
    }
    const shown=Array.from({length:8},(_,i)=>box('shown '+i)),twin=new Mesh(shown[0].geometry,shown[0].material)
    twin.position.z=-5
    const parent=shown[0],hiddenChild=box('hidden child'),hidden=box('hidden')
    hidden.visible=hiddenChild.visible=false
    parent.add(hiddenChild)
    scene.add(...shown,twin,hidden,box('out of view',500))
    const compiled:string[]=[],steps:number[]=[],drawn:string[]=[]
    let used=0,target:object|null=null,step=0
    const render=()=>{drawn.push('drawn')}
    const gl={
      info:{programs},clippingPlanes:[],render,
      getRenderTarget:()=>target,
      setRenderTarget:(t:object|null)=>{target=t},
      compile:(group:Object3D)=>group.traverse(o=>{
        compiled.push(o.name)
        const at=performance.now()
        programs.push({isReady:()=>performance.now()>at+5,getUniforms:()=>{used++}})
        step++
        setTimeout(()=>{if(step)steps.push(step);step=0})
      }),
    } as unknown as Parameters<typeof createWarmup>[0]
    const rain={prepare(){}} as unknown as Parameters<typeof createWarmup>[5]
    const warm=createWarmup(gl,scene,camera,{active:new Map()},{touch:true,quality:1,reflections:false},rain,()=>true)
    const baked=new Scene()
    await warm(false,()=>{gl.render(scene,camera);gl.render(baked,camera)})
    assert.deepEqual(drawn,['drawn'],'only the separate pass is drawn')
    assert.equal(gl.render,render,'drawing works again')
    assert.deepEqual(compiled,shown.map(o=>o.name))
    assert.ok(Math.max(...steps)<=3&&steps.length>=3,String(steps))
    assert.equal(used,8)
    await assert.rejects(warm(false,()=>{throw Error('lost')}))
    assert.equal(gl.render,render,'a failed frame gives drawing back')
  }finally{
    if(existing)Object.defineProperty(globalThis,'document',existing)
    else Reflect.deleteProperty(globalThis,'document')
  }
})
