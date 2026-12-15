(async () => {
  const path='/streetfront/index.js'
  const {createFronts}:typeof import('../../.cache/qa/web/streetfront/index.js')=await import(path)
  const T=await import('three')
  const renderer=new T.WebGLRenderer({preserveDrawingBuffer:true})
  renderer.setSize(512,256)
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-4,4,3.8,-.2,.1,20)
  camera.position.set(4,0,10)
  scene.add(new T.AmbientLight(0xffffff,2))
  const kit=createFronts()
  function make(start:number,count=1,level=0){
    const shops=Array.from({length:count},(_,i)=>({x:4+i*8,y:0,width:7,kind:'cafe',name:'Kahvila '+(start+i),id:'n1'}))
    const tile={key:String(start),buildings:[{id:'b',sompa:{fronts:[{wall:[0,0,count*8,0],shops,doors:[]}]}}]}
    const group=kit.makeTile(tile as unknown as Parameters<typeof kit.makeTile>[0],level)
    if(!group)throw Error('Missing storefront')
    scene.add(group)
    return group
  }
  function unload(group:ReturnType<typeof make>){
    group.removeFromParent()
    const dispose:unknown=group.userData.dispose
    if(typeof dispose!=='function')throw Error('Missing tile cleanup')
    dispose()
  }
  function render(){
    renderer.render(scene,camera)
    if(renderer.getContext().getError())throw Error('WebGL error')
    return renderer.domElement.toDataURL()
  }
  const first=make(0),expected=render()
  unload(first)
  for(let i=1;i<=96;i++){
    const tile=make(i,1,i%2)
    if(render()===expected)throw Error('Stale sign '+i)
    unload(tile)
  }
  const single={...renderer.info.memory}
  const dense=make(0,81)
  if(render()!==expected)throw Error('Dense tile changed the first shop')
  const peak={...renderer.info.memory}
  for(let i=0;i<8;i++){
    const replacement=make(0,81,1)
    unload(replacement)
    if(render()!==expected)throw Error('Rebuild corrupted live signs')
  }
  const canvas=renderer.domElement
  const event=(name:string)=>new Promise<void>(resolve=>canvas.addEventListener(name,()=>resolve(),{once:true}))
  const lost=event('webglcontextlost')
  renderer.forceContextLoss()
  await lost
  const restored=event('webglcontextrestored')
  renderer.forceContextRestore()
  await restored
  if(render()!==expected)throw Error('Restored sign differs')
  unload(dense)
  const back=make(0)
  if(render()!==expected)throw Error('Return changed the first shop')
  unload(back)
  const remaining={...renderer.info.memory}
  kit.dispose()
  const final={...renderer.info.memory}
  renderer.dispose()
  if(remaining.textures>1||remaining.geometries||final.textures)throw Error('Retained storefront resources')
  return {single,peak,remaining,final}
})
