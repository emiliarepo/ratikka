(async (city:boolean) => {
  const T=await import('three')
  function sheets(root:import('three').Object3D){
    const images=new Set<HTMLCanvasElement>()
    root.traverse(o=>{
      if(o instanceof T.Mesh&&o.material instanceof T.MeshLambertMaterial&&o.material.map?.image instanceof HTMLCanvasElement)
        images.add(o.material.map.image)
    })
    return images
  }
  const size=(images:Set<HTMLCanvasElement>)=>[...images].reduce((n,c)=>n+c.width*c.height*4,0)
  if(city){
    const stage=window.ratikka.stage
    if(!('scene' in stage&&stage.scene instanceof T.Scene))throw Error('Missing city scene')
    const images=new Set<HTMLCanvasElement>()
    stage.scene.traverse(o=>{
      if(o.name.startsWith('Katutasot '))for(const image of sheets(o))images.add(image)
    })
    return {sheets:images.size,bytes:size(images)}
  }
  const path='/streetfront/index.js'
  const {createFronts}:typeof import('../../.cache/qa/web/streetfront/index.js')=await import(path)
  const recovery='/view/recovery.js'
  const {releaseGraphics}:typeof import('../../.cache/qa/web/view/recovery.js')=await import(recovery)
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
    const error=renderer.getContext().getError()
    if(error)throw Error('WebGL error '+error)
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
  dense.traverse(o=>{o.frustumCulled=false})
  if(render()!==expected)throw Error('Dense tile changed the first shop')
  const peak={...renderer.info.memory}
  const images=sheets(dense),bytes=size(images)
  camera.position.x=4+80*8
  const last=render()
  camera.position.x=4
  if(last===expected)throw Error('Last sign aliases first sign')
  for(let i=0;i<8;i++){
    const replacement=make(0,81,1)
    render()
    unload(replacement)
    if(render()!==expected)throw Error('Rebuild corrupted live signs')
    if(renderer.info.memory.textures!==peak.textures||renderer.info.memory.geometries!==peak.geometries)
      throw Error('Rebuild leaked graphics resources')
  }
  const canvas=renderer.domElement
  const event=(name:string)=>new Promise<void>((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error(name+' timed out')),10000)
    canvas.addEventListener(name,()=>{
      clearTimeout(timer)
      setTimeout(resolve,0)
    },{once:true})
  })
  canvas.addEventListener('webglcontextlost',()=>releaseGraphics(scene),{once:true})
  const lost=event('webglcontextlost')
  renderer.forceContextLoss()
  await lost
  const gl=renderer.getContext()
  if(gl.getError()!==gl.CONTEXT_LOST_WEBGL)throw Error('Context loss not observed')
  const restored=event('webglcontextrestored')
  renderer.forceContextRestore()
  await restored
  if(render()!==expected)throw Error('Restored sign differs')
  unload(dense)
  if([...images].filter(c=>c.width*c.height).length!==1)throw Error('Retained label canvases')
  const back=make(0)
  if(render()!==expected)throw Error('Return changed the first shop')
  unload(back)
  const remaining={...renderer.info.memory}
  kit.dispose()
  const final={...renderer.info.memory}
  if([...images].some(c=>c.width*c.height))throw Error('Retained window canvas')
  renderer.dispose()
  if(remaining.textures>1||remaining.geometries||final.textures)throw Error('Retained storefront resources')
  return {single,peak,bytes,remaining,final}
})
