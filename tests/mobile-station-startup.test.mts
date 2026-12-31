import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,BufferAttribute,BufferGeometry,DataTexture,Mesh,MeshBasicMaterial,Object3D,PerspectiveCamera,Scene,type Texture} from 'three'
import {createWarmup} from '../web/scene/warm.js'

type Display=Parameters<typeof createWarmup>[0]
const alone=(build:()=>Promise<unknown>)=>build(),drawn=async()=>{}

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
  // The first look finds the pictures, and the second the shaders. It also tells that the city has no further view.
  const events:string[]=[],once=['frame','frame','compile']
  const display={alone,drawn,render(){},getRenderTarget:()=>null,setRenderTarget(){},compileAsync:async()=>{events.push('compile')}} as unknown as Display
  const warm=createWarmup(display,scene,()=>{})
  const frame=()=>{events.push('frame');display.render(scene,camera)}
  await warm(frame);await warm(frame)
  assert.deepEqual(events,[...once,...once])
}))

test('the frame before the shaders are ready draws only its separate passes',()=>onPage(async()=>{
  const scene=new Scene(),baked=new Scene(),camera=new PerspectiveCamera(),drawn:Object3D[]=[]
  const render=(root:Object3D)=>{drawn.push(root)}
  const display={alone,drawn:async()=>{},render,getRenderTarget:()=>null,setRenderTarget(){},compileAsync:async()=>{}} as unknown as Display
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
  let busy=0,target:unknown='screen',cleared=0,frames=0
  const display={alone,drawn,render(){},getRenderTarget:()=>target,setRenderTarget(to:unknown){target=to},
    async compileAsync(_scene:Scene,eye:PerspectiveCamera,_target:null,progress:(event:{loaded:number;total:number})=>void){
      assert.equal(busy++,0)
      seen.push(eye)
      for(let loaded=1;loaded<=100;loaded++)progress({loaded,total:100})
      await Promise.resolve()
      target='left behind'
      busy--
    }} as unknown as Display
  await createWarmup(display,scene,()=>{cleared++})(()=>{frames++;display.render(scene,mirror);display.render(scene,camera)},step=>notes.push(step))
  assert.deepEqual(notes,['pictures','room for pictures','to the graphics card','pictures sent',...[1,2].flatMap(view=>['start','99/100 left','50/100 left','1/100 left','done'].map(step=>`shader view ${view} ${step}`))])
  assert.deepEqual(seen,[mirror,camera])
  assert.equal(frames,3,'one frame for the pictures and one for each view')
  assert.equal(target,'screen')
  assert.ok(cleared>=seen.length)
}))

test('pictures and shapes in view are on the graphics card before the first shader is ordered',()=>onPage(async()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(),order:string[]=[],sent=new Set<Texture>()
  const show=(name:string,z:number)=>{
    const map=new DataTexture(new Uint8Array(4),1,1)
    map.name=name;map.needsUpdate=true
    const mesh=new Mesh(new BoxGeometry(),new MeshBasicMaterial({map}))
    mesh.position.z=z
    scene.add(mesh)
  }
  show('ahead',-5);show('behind',50)
  const display={alone,render(){},getRenderTarget:()=>null,setRenderTarget(){},
    holds:(map:Texture)=>sent.has(map),initTexture(map:Texture){sent.add(map);order.push(map.name)},
    sendShape:()=>{order.push('shape');return 0},
    drawn:async()=>{order.push('drawn')},compileAsync:async()=>{order.push('shaders')}} as unknown as Display
  await createWarmup(display,scene,()=>{})(()=>display.render(scene,camera))
  assert.deepEqual(order,['ahead','shape','drawn','shaders'])
}))

test('the page is cleaned up while many shaders are built, one time after the other',()=>onPage(async()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(),order:string[]=[]
  const display={alone,drawn,render(){},getRenderTarget:()=>null,setRenderTarget(){},
    async compileAsync(_scene:Scene,_eye:PerspectiveCamera,_target:null,progress:(event:{loaded:number;total:number})=>void){
      order.push('shaders')
      for(let loaded=1;loaded<=100;loaded++){progress({loaded,total:100});await Promise.resolve()}
      order.push('built')
    }} as unknown as Display
  let under=0
  await createWarmup(display,scene,()=>{},async()=>{
    assert.equal(under++,0)
    order.push('tidy')
    for(let i=0;i<3;i++)await Promise.resolve()
    under--
  })(()=>display.render(scene,camera))
  assert.deepEqual(order,['tidy','shaders','tidy','tidy','tidy','tidy','built','tidy'])
}))

test('the picture does not wait for the shaders of what it does not show',()=>onPage(async()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(),mirror=new PerspectiveCamera(),house=new Object3D(),hidden=new Object3D()
  const built:boolean[][]=[],asked:unknown[]=[]
  let kept=(_:Object3D)=>true
  const display={alone,drawn,render(){},getRenderTarget:()=>null,setRenderTarget(){},
    withKeep(keep:typeof kept,draw:()=>unknown){const was=kept;kept=keep;try{return draw()}finally{kept=was}},
    compileAsync:async()=>{built.push([house,hidden].map(kept))}} as unknown as Display
  const warm=createWarmup(display,scene,()=>{},undefined,async()=>{},eye=>{
    asked.push(eye)
    return eye===camera?Promise.resolve((o:Object3D)=>o!==hidden):undefined
  })
  await warm(()=>{display.render(scene,mirror);display.render(scene,camera)})
  assert.deepEqual(asked,[mirror,camera])
  assert.deepEqual(built,[[true,false],[true,false]])
}))

test('while Safari makes room, the shaders are built that every picture needs, and only of light things',()=>onPage(async()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(),order:string[]=[]
  const thing=(name:string,points:number)=>{
    const o=new Mesh(new BufferGeometry().setAttribute('position',new BufferAttribute(new Float32Array(points*3),3)),new MeshBasicMaterial())
    o.name=name
    o.frustumCulled=false
    scene.add(o)
    return o
  }
  const tram=thing('tram',300),street=thing('street',30),far=thing('far',3),hill=thing('hill',500000)
  const display={alone,drawn,render(){},getRenderTarget:()=>null,setRenderTarget(){},holds:()=>true,initTexture(){},
    sendShape(){order.push('sent');return 0},
    ahead:(_:unknown,__:unknown,[o]:Object3D[])=>{order.push(o.name);return {ready:Promise.resolve()}},
    compileAsync:async()=>{order.push('rest')}} as unknown as Display
  await createWarmup(display,scene,()=>{},undefined,()=>new Promise(done=>setTimeout(done,20)),undefined,o=>[tram,street,hill].includes(o as typeof tram)&&o!==far)(()=>display.render(scene,camera))
  assert.deepEqual(order,['street','tram','sent','sent','sent','sent','rest'])
}))
