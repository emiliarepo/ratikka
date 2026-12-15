type TriplaStage={
  scene:import('three').Scene
  camera:import('three').Camera
  display:import('three').WebGLRenderer
  optics:{supported:boolean;render(ctx:unknown,quality:number):void}
  ctx:unknown
  city:{quality:number}
  gl:WebGL2RenderingContext
}

async ([quality,motion]:[number,boolean])=>{
  const T=await import('three')
  const s=(window as Window & typeof globalThis & {ratikka:{stage:TriplaStage}}).ratikka.stage
  const {scene,camera,display,optics}=s
  if(s.city.quality!==quality||(quality===2&&!optics.supported))throw Error('Incorrect preset')
  const materials=new Set<import('three').Material>()
  scene.traverseVisible(o=>{
    if(!(o instanceof T.Mesh)||o.name!=='Tripla · stone')return
    const material:unknown=o.material
    if(material instanceof T.Material&&material.depthFunc===T.LessEqualDepth)materials.add(material)
  })
  if(motion&&!materials.size)throw Error('Missing Tripla')
  const auto=display.shadowMap.autoUpdate,origin=camera.position.clone()
  display.shadowMap.autoUpdate=false
  function draw(depth:import('three').DepthModes){
    for(const m of materials)m.depthFunc=depth
    optics.render(s.ctx,quality)
    if(s.gl.getError()||s.gl.isContextLost())throw Error('WebGL draw failed')
    return display.domElement.toDataURL().split(',')[1]
  }
  try{
    draw(T.LessEqualDepth)
    const images=[draw(T.LessEqualDepth),draw(T.LessDepth),draw(T.LessEqualDepth)]
    if(motion){
      const forward=camera.getWorldDirection(new T.Vector3())
      for(let i=-4;i<=4;i++){
        camera.position.copy(origin).addScaledVector(forward,i*.001)
        images.push(draw(T.LessEqualDepth))
      }
    }
    return images
  }finally{
    camera.position.copy(origin)
    camera.updateMatrixWorld()
    for(const m of materials)m.depthFunc=T.LessEqualDepth
    display.shadowMap.autoUpdate=auto
  }
}
