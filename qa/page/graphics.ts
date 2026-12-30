// What checks ask of the graphics card. The answers mean the same on WebGPU and on the WebGL 2 fallback.
type GraphicsDisplay=import('three/webgpu').WebGPURenderer&{
  readonly api:string;readonly faults:string[];readonly health:{getError():number}
  recorder?:{on:boolean;repeated:number};beginFrame():void;readonly culling:{project(...args:unknown[]):void}
  backend:{device?:GPUDevice;gl?:WebGL2RenderingContext;beginTimer():object|null;endTimer(timer:object|null):Promise<Span|null>;resolveTimestamps():void;
    initTimestampQuery?(...args:unknown[]):void;finishRender(...args:unknown[]):void;finishCompute(...args:unknown[]):void}
}
type Span={start:number|null;end:number|null;delta:number}
type PassRow={ms:number;script:number;walked:number;uploads:number;uploaded:number;frames:number;draws:number;triangles:number;families:Record<string,number>}
type GraphicsRow={draws:number;triangles:number;instanced:number;pipelines:number;bindings:number;uploads:number;uploaded:number}

() => {
  // Check real pipeline layouts, including textures shared between stages.
  // Leave one of WebGPU's sixteen sampled textures free for material variants.
  const budget={vertex:0,fragment:0}
  if(typeof GPUDevice!=='undefined'){
    const device=GPUDevice.prototype,group=device.createBindGroupLayout,layout=device.createPipelineLayout
    const counts=new WeakMap<GPUBindGroupLayout,typeof budget>()
    device.createBindGroupLayout=function(desc){
      const entries=Array.from(desc.entries),result=group.call(this,{...desc,entries})
      const count=(stage:number)=>entries.filter(e=>e.texture&&(e.visibility&stage)).length
      // GPUShaderStage.VERTEX and GPUShaderStage.FRAGMENT visibility bits.
      counts.set(result,{vertex:count(1),fragment:count(2)})
      return result
    }
    device.createPipelineLayout=function(desc){
      const bindGroupLayouts=Array.from(desc.bindGroupLayouts)
      for(const stage of ['vertex','fragment'] as const){
        const n=bindGroupLayouts.reduce((sum,g)=>sum+(g&&counts.get(g)?.[stage]||0),0)
        if(n>budget[stage]){
          budget[stage]=n
          if(n>15)console.error('WebGPU texture budget exceeded: '+stage+' uses '+n+' sampled textures')
        }
      }
      return layout.call(this,{...desc,bindGroupLayouts})
    }
  }
  const copy=new OffscreenCanvas(1,1),ink=copy.getContext('2d',{willReadFrequently:true})!
  // Three can prepare only one shader at a time.
  let turn:Promise<unknown>=Promise.resolve()
  return Object.assign(window,{graphics:{budget,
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
      const at=performance.now(),timer=backend.beginTimer()
      let spent:Promise<{delta:number}|null>
      try{draw()}finally{spent=backend.endTimer(timer)}
      const script=performance.now()-at
      backend.resolveTimestamps()
      return {script,graphics:spent.then(own=>own?.delta??null)}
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
      const name=(t:Target)=>!t?'screen':t.texture?.name||(t.samples?'city ':t.width===domElement.width?'full ':'')+t.width+'x'+t.height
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
    /** What each pass of a frame costs. `groups` names families of shapes by their root. The corners of one pass are counted
     * while the card still fills the pixels of the one before, so the time of a pass runs from the last end before it to its own. */
    bill(display:GraphicsDisplay,groups:Record<string,import('three').Object3D>={}){
      type Timed={name:string;span:Promise<Span|null>;draws:number;triangles:number;families:Record<string,number>;script:number;walked:number;uploads:number;uploaded:number}
      type Shape=import('three').Object3D&{isQuadMesh?:boolean;isMesh?:boolean}
      const {backend,info}=display,begin=backend.initTimestampQuery,count=info.update,roots=new Map(Object.entries(groups).map(([name,root])=>[root,name]))
      const known=new WeakMap<object,string>(),frames:Timed[][]=[],script:number[]=[],whole:number[]=[]
      const {finishRender,finishCompute}=backend,open:Timed[]=[]
      // Script that prepares one picture. A shadow map is prepared in the middle of the picture that needs it.
      const {render,compute,culling}=display,{project}=culling,calls:{inner:number;walked:number;uploads:number;uploaded:number;pass?:Timed}[]=[]
      let now:Timed|undefined
      const loose={walked:0,uploads:0,uploaded:0}
      const timed=<A extends unknown[],R>(own:(...args:A)=>R)=>function(this:unknown,...args:A){
        const call:typeof calls[number]={inner:0,walked:0,uploads:0,uploaded:0},at=performance.now()
        calls.push(call)
        try{return own.apply(this,args)}
        finally{
          calls.pop()
          const spent=performance.now()-at,above=calls.at(-1),{pass}=call
          if(above)above.inner+=spent
          if(pass){
            pass.script+=spent-call.inner
            for(const key of ['walked','uploads','uploaded'] as const)pass[key]+=call[key]
          }
        }
      }
      if(!begin||!backend.device)throw Error('Only WebGPU can time a pass')
      const family=(shape:Shape)=>{
        let name=known.get(shape)
        if(name===undefined){
          let o:import('three').Object3D|null=shape,top=shape as import('three').Object3D
          for(;o&&!roots.has(o);o=o.parent)if(o.parent)top=o
          known.set(shape,name=o?roots.get(o)!:top.name||top.type)
        }
        return name
      }
      const target=()=>{
        const t=display.getRenderTarget()
        // A map of the sun has nothing but depth.
        return !t?'screen':(t.texture??t.depthTexture)?.name||(t.depthTexture&&!t.samples?'depth ':'picture ')+t.width+'x'+t.height+(t.samples?' x'+t.samples:'')
      }
      backend.initTimestampQuery=function(...args){
        const timer=backend.beginTimer()
        begin.apply(this,args)
        now={name:(args[0] as {isRenderContext?:boolean}).isRenderContext?target():'compute',span:backend.endTimer(timer),draws:0,triangles:0,families:{},script:0,walked:0,uploads:0,uploaded:0}
        const call=calls.at(-1)
        if(call)call.pass??=now
        open.push(now)
        frames.at(-1)?.push(now)
      }
      // A shadow map is drawn while the pass that asks for it is already open.
      const close=(own:(...args:unknown[])=>void)=>function(this:unknown,...args:unknown[]){
        own.apply(this,args)
        open.pop()
        now=open.at(-1)
      }
      backend.finishRender=close(finishRender)
      backend.finishCompute=close(finishCompute)
      info.update=function(...args){
        const [object,n,instances]=args as unknown as [Shape,number,number]
        if(now&&object){
          now.draws++
          if(object.isQuadMesh)now.name=object.name||now.name
          else if(object.isMesh){
            const own=n*instances/3,name=family(object)
            now.triangles+=own
            now.families[name]=(now.families[name]??0)+own
          }
        }
        return count.apply(this,args)
      }
      Object.assign(display,{render:timed(render),compute:timed(compute)})
      let counted:Timed[]=[]
      return {
        /** Count what is walked and sent in one more frame. Counting takes time, so this frame is not timed. */
        async count(draw:()=>void){
          culling.project=function(...args){(calls.at(-1)??loose).walked++;return project.apply(this,args)}
          // The game has put a counter of its own on this very queue, so a change to all queues would not be heard.
          const {queue}=backend.device!,{writeBuffer}=queue
          queue.writeBuffer=function(this:GPUQueue,...args:Parameters<GPUQueue['writeBuffer']>){
            const [,,data,,size]=args,to=calls.at(-1)??loose,unit='BYTES_PER_ELEMENT' in data?Number(data.BYTES_PER_ELEMENT):1
            to.uploads++
            to.uploaded+=size===undefined?data.byteLength:size*unit
            return writeBuffer.apply(this,args)
          }
          frames.push([])
          try{draw()}
          finally{
            delete (culling as {project?:unknown}).project
            queue.writeBuffer=writeBuffer
            counted=frames.pop()!
          }
          backend.resolveTimestamps()
          await backend.device!.queue.onSubmittedWorkDone()
        },
        async frame(draw:()=>void){
          const at=performance.now()
          frames.push([])
          draw()
          script.push(performance.now()-at)
          backend.resolveTimestamps()
          await backend.device!.queue.onSubmittedWorkDone()
          whole.push(performance.now()-at)
        },
        async stop(){
          Object.assign(backend,{initTimestampQuery:begin,finishRender,finishCompute})
          info.update=count
          Object.assign(display,{render,compute})
          const middle=(a:number[],share=.5)=>[...a].sort((x,y)=>x-y)[Math.floor(a.length*share)]??0
          const rows:Record<string,PassRow&{all:number[];scripts:number[]}>={},graphics:number[]=[]
          // Three reads back one lot at a time, and nothing asks for the last one.
          const asking=setInterval(()=>{backend.resolveTimestamps()},10)
          await Promise.all(frames.flat().map(pass=>pass.span))
          clearInterval(asking)
          for(const [i,frame] of frames.entries()){
            const spans=await Promise.all(frame.map(async pass=>({pass,span:await pass.span})))
            const timed=spans.flatMap(({pass,span})=>span?.start!=null&&span.end!=null?[{pass,start:span.start,end:span.end}]:[]).sort((a,b)=>a.end-b.end)
            if(!timed.length)continue
            let last=Math.min(...timed.map(t=>t.start))
            graphics.push(timed.at(-1)!.end-last)
            for(const {pass,start,end} of timed){
              const row=rows[pass.name]??={ms:0,script:0,walked:0,uploads:0,uploaded:0,frames:0,draws:0,triangles:0,families:{},all:frames.map(()=>0),scripts:frames.map(()=>0)}
              row.all[i]+=Math.max(0,end-Math.max(last,start))
              last=Math.max(last,end)
              row.scripts[i]+=pass.script
              row.draws+=pass.draws/frames.length
              row.triangles+=pass.triangles/frames.length
              for(const [name,n] of Object.entries(pass.families))row.families[name]=(row.families[name]??0)+n/frames.length
            }
          }
          for(const pass of counted){
            const row=rows[pass.name]
            if(row)for(const key of ['walked','uploads','uploaded'] as const)row[key]+=pass[key]
          }
          for(const row of Object.values(rows)){
            row.frames=row.all.filter(Boolean).length
            // What is drawn only now and then has no middle, so share it out over all frames.
            row.ms=row.frames>frames.length*.9?middle(row.all):row.all.reduce((a,b)=>a+b,0)/frames.length
            row.script=row.frames>frames.length*.9?middle(row.scripts):row.scripts.reduce((a,b)=>a+b,0)/frames.length
          }
          return {graphics:middle(graphics),graphics95:middle(graphics,.95),script:middle(script),whole:middle(whole),whole95:middle(whole,.95),loose,
            passes:Object.fromEntries(Object.entries(rows).map(([name,{all:_,scripts:__,...row}])=>[name,row]))}
        }}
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
