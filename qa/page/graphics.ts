// What checks ask of the graphics card. The answers mean the same on WebGPU and on the WebGL 2 fallback.
type GraphicsPool={querySet:GPUQuerySet;currentQueryIndex:number;queryOffsets:Map<string,number>}
type GraphicsDisplay=import('three/webgpu').WebGPURenderer&{
  readonly api:string;readonly faults:string[];readonly health:{getError():number}
  recorder?:{on:boolean;repeated:number};beginFrame():void
  backend:{device?:GPUDevice;gl?:WebGL2RenderingContext;trackTimestamp:boolean;timestampQueryPool:{render?:GraphicsPool|null}}
}
type GraphicsRow={draws:number;triangles:number;instanced:number;pipelines:number;bindings:number;uploads:number;uploaded:number}

() => {
  const copy=new OffscreenCanvas(1,1),ink=copy.getContext('2d',{willReadFrequently:true})!
  const frame=()=>new Promise(requestAnimationFrame)
  /** From the first pass that starts to the last one that ends. Passes overlap on Apple chips, so their sum says too much. */
  function stamps(device:GPUDevice,pool:GraphicsPool|null|undefined){
    // The names of these are missing from TypeScript's own library.
    const MAP_READ=1,COPY_SRC=4,COPY_DST=8,QUERY_RESOLVE=512,count=pool?.currentQueryIndex??0
    if(!pool||!count)throw Error('Nothing was drawn')
    const size=count*8,encoder=device.createCommandEncoder()
    const from=device.createBuffer({size,usage:QUERY_RESOLVE|COPY_SRC})
    const to=device.createBuffer({size,usage:COPY_DST|MAP_READ})
    encoder.resolveQuerySet(pool.querySet,0,count,from,0)
    encoder.copyBufferToBuffer(from,0,to,0,size)
    device.queue.submit([encoder.finish()])
    clear(pool)
    return to.mapAsync(MAP_READ).then(()=>{
      let first=0n,last=0n
      for(const [i,at] of new BigUint64Array(to.getMappedRange()).entries()){
        if(i%2){if(at>last)last=at}
        else if(at&&(!first||at<first))first=at
      }
      from.destroy()
      to.destroy()
      return Number(last-first)/1e6
    })
  }
  function clear(pool?:GraphicsPool|null){
    if(!pool)return
    pool.currentQueryIndex=0
    pool.queryOffsets.clear()
  }
  async function elapsed(gl:WebGL2RenderingContext,query:WebGLQuery,disjoint:number){
    while(!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))await frame()
    const ms=Number(gl.getQueryParameter(query,gl.QUERY_RESULT))/1e6
    gl.deleteQuery(query)
    if(gl.getParameter(disjoint))throw Error('The graphics clock changed')
    return ms
  }
  // Three can prepare only one shader at a time.
  let turn:Promise<unknown>=Promise.resolve()
  return Object.assign(window,{graphics:{
    /** The renderer of the game on an otherwise empty page. */
    async stand(width=innerWidth,height=innerHeight):Promise<GraphicsDisplay>{
      const path='/render/gpu/display.js',canvas=document.createElement('canvas')
      const {createDisplay}=await import(path) as {createDisplay(canvas:HTMLCanvasElement):Promise<GraphicsDisplay>}
      document.body.append(canvas)
      const display=await createDisplay(canvas)
      display.setSize(width,height)
      return display
    },
    /** One whole frame, for a page without `stage.frame`. */
    draw(display:GraphicsDisplay,scene:import('three').Scene,camera:import('three').Camera){
      display.beginFrame()
      display.render(scene,camera)
      const {faults}=display
      if(display.health.getError())throw Error('Drawing failed: '+faults.join(' ').slice(0,1500))
    },
    /** The picture as RGBA bytes, rows from the bottom up. Ask in the task that drew it: a canvas is empty later. */
    pixels({domElement}:GraphicsDisplay){
      const {width,height}=domElement
      if(copy.width!==width||copy.height!==height)Object.assign(copy,{width,height})
      ink.setTransform(1,0,0,-1,0,height)
      ink.drawImage(domElement,0,0)
      return new Uint8Array(ink.getImageData(0,0,width,height).data.buffer)
    },
    /** Wait until the graphics card has drawn all it was given. */
    async done({backend:{device,gl}}:GraphicsDisplay){
      if(device)await device.queue.onSubmittedWorkDone()
      else gl?.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
    },
    /** Milliseconds of script in `draw` and, once it is known, of graphics time. Chrome rounds WebGPU to .1 ms. */
    timed({backend}:GraphicsDisplay,draw:()=>void):{script:number;graphics:Promise<number|null>}{
      const {device,gl}=backend,at=performance.now()
      if(device?.features.has('timestamp-query')){
        clear(backend.timestampQueryPool.render)
        backend.trackTimestamp=true
        try{draw()}finally{backend.trackTimestamp=false}
        return {script:performance.now()-at,graphics:stamps(device,backend.timestampQueryPool.render)}
      }
      const timer=gl?.getExtension('EXT_disjoint_timer_query_webgl2') as {TIME_ELAPSED_EXT:number;GPU_DISJOINT_EXT:number}|null|undefined
      const query=timer&&gl?.createQuery()
      if(!gl||!timer||!query){
        draw()
        return {script:performance.now()-at,graphics:Promise.resolve(null)}
      }
      // `?gputime` would start a second query inside this one.
      backend.trackTimestamp=false
      gl.beginQuery(timer.TIME_ELAPSED_EXT,query)
      try{draw()}finally{gl.endQuery(timer.TIME_ELAPSED_EXT)}
      return {script:performance.now()-at,graphics:elapsed(gl,query,timer.GPU_DISJOINT_EXT)}
    },
    /** What the last frame drew and what the graphics card holds. */
    counts({info,recorder}:GraphicsDisplay){
      const {render:{drawCalls:draws,triangles},memory:{programs:shaders,geometries,textures}}=info
      return {draws,triangles,repeated:recorder?.repeated??0,shaders,geometries,textures}
    },
    /** The code that a material makes for a shape, alike in every run of the same client. */
    async shader(display:GraphicsDisplay,scene:import('three').Scene,camera:import('three').Camera,shape:import('three').Object3D,material:import('three').Material){
      const alone=Object.create(shape,{material:{value:material},children:{value:[]}}) as import('three').Object3D
      const asked=turn.then(()=>display.debug.getShaderAsync(scene,camera,alone))
      turn=asked.catch(()=>{})
      const {vertexShader,fragmentShader}=await asked
      // Three numbers a few names in the order in which their nodes were made.
      const names=new Map<string,string>()
      return `${vertexShader}\n${fragmentShader}`.replace(/\b(\w*[Bb]uffer\w*?_?)(\d+)\b/g,(name,kind:string)=>{
        if(!names.has(name))names.set(name,kind+'#'+names.size)
        return names.get(name)!
      })
    },
    /** Counts by picture until `stop`. Draws from a recording count for their picture, but need no pipeline or binding. */
    watch(display:GraphicsDisplay){
      const {info,backend:{gl},domElement}=display,rows:Record<string,GraphicsRow>={},undo:(()=>void)[]=[]
      type Target=import('three').RenderTarget|null
      const name=(t:Target)=>!t?'screen':t.texture.name||(t.samples?'city ':t.width===domElement.width?'full ':'')+t.width+'x'+t.height
      const enter=(t:Target)=>rows[name(t)]??={draws:0,triangles:0,instanced:0,pipelines:0,bindings:0,uploads:0,uploaded:0}
      let row=enter(display.getRenderTarget())
      function wrap(owner:object,names:readonly string[],note:(args:unknown[])=>void){
        for(const key of names){
          const own:unknown=Reflect.get(owner,key),had=Object.hasOwn(owner,key)
          if(typeof own!=='function')throw Error('No '+key)
          Reflect.set(owner,key,function(this:unknown,...args:unknown[]){note(args);return Reflect.apply(own,this,args) as unknown})
          undo.push(()=>{if(had)Reflect.set(owner,key,own);else Reflect.deleteProperty(owner,key)})
        }
      }
      wrap(display,['setRenderTarget'],([target])=>{row=enter(target as Target)})
      wrap(info,['update'],([object,count,instances])=>{
        row.draws++
        if(Number(instances)>1)row.instanced++
        if((object as {isMesh?:boolean}).isMesh)row.triangles+=Number(count)*Number(instances)/3
      })
      const sent=(bytes:number)=>{row.uploads++;row.uploaded+=bytes}
      const view=(args:unknown[])=>args.find(a=>ArrayBuffer.isView(a))
      if(gl){
        wrap(gl,['useProgram'],()=>{row.pipelines++})
        wrap(gl,['bindTexture','bindBufferBase','bindBufferRange','bindVertexArray'],()=>{row.bindings++})
        wrap(gl,['bufferData','bufferSubData','texImage2D','texSubImage2D','texSubImage3D'],args=>{
          const data=view(args),count=args.at(-1)
          sent(!data?0:typeof count==='number'&&count&&args.length===5&&'BYTES_PER_ELEMENT' in data?count*Number(data.BYTES_PER_ELEMENT):data.byteLength)
        })
      }else{
        for(const encoder of [GPURenderPassEncoder.prototype,GPURenderBundleEncoder.prototype]){
          wrap(encoder,['setPipeline'],()=>{row.pipelines++})
          wrap(encoder,['setBindGroup','setVertexBuffer','setIndexBuffer'],()=>{row.bindings++})
        }
        // A size counts the items of a typed array, and bytes otherwise.
        wrap(GPUQueue.prototype,['writeBuffer'],([,,data,,size])=>{
          const unit=data instanceof Object&&'BYTES_PER_ELEMENT' in data?Number(data.BYTES_PER_ELEMENT):1
          sent(typeof size==='number'?size*unit:(data as ArrayBuffer).byteLength)
        })
        wrap(GPUQueue.prototype,['writeTexture'],([,data])=>{sent((data as ArrayBuffer).byteLength)})
        wrap(GPUQueue.prototype,['copyExternalImageToTexture'],()=>{sent(0)})
      }
      return {rows,stop(){for(const back of undo.reverse())back();return rows}}
    },
    /** The graphics card goes away, as after a crash of its driver. */
    lose(display:GraphicsDisplay){
      const {device,gl}=display.backend
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
      if(!device)return
      device.destroy()
      // Three keeps quiet about a device that the page itself has destroyed.
      display.onDeviceLost({api:'WebGPU',message:'taken away by a check',reason:null,originalEvent:null})
    },
  }})&&true
}
