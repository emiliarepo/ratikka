// What checks ask of the graphics card. The answers mean the same on WebGPU and on the WebGL 2 fallback.
type GraphicsDisplay=import('three/webgpu').WebGPURenderer&{
  readonly api:string;readonly faults:string[];readonly health:{getError():number}
  recorder?:{on:boolean;repeated:number};beginFrame():void
  backend:{device?:GPUDevice;gl?:WebGL2RenderingContext;beginTimer():object|null;endTimer(timer:object|null):Promise<Span|null>;resolveTimestamps():void;
    initTimestampQuery?(...args:unknown[]):void;generateMipmaps?(texture:import('three').Texture,encoder?:unknown):void;
    copyTextureToTexture?(src:import('three').Texture,dst:import('three').Texture,...rest:unknown[]):void}
}
type Span={start:number|null;end:number|null;delta:number}
type PassRow={ms:number;cpuMs:number;frames:number;calls:number;draws:number;triangles:number;families:Record<string,number>}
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
    // A layout has no name, so the first shader that uses it is named.
    const large=new WeakMap<object,string>()
    device.createPipelineLayout=function(desc){
      const bindGroupLayouts=Array.from(desc.bindGroupLayouts),result=layout.call(this,{...desc,bindGroupLayouts})
      for(const stage of ['vertex','fragment'] as const){
        const n=bindGroupLayouts.reduce((sum,g)=>sum+(g&&counts.get(g)?.[stage]||0),0)
        if(n>budget[stage]){
          budget[stage]=n
          if(n>15)large.set(result,stage+' uses '+n+' sampled textures')
        }
      }
      return result
    }
    const tell=({layout,label}:GPURenderPipelineDescriptor)=>{
      const what=typeof layout==='object'?large.get(layout):undefined
      if(what)console.error('WebGPU texture budget exceeded: '+what+' in '+label)
    }
    const {createRenderPipeline,createRenderPipelineAsync}=device
    device.createRenderPipeline=function(desc){tell(desc);return createRenderPipeline.call(this,desc)}
    device.createRenderPipelineAsync=function(desc){tell(desc);return createRenderPipelineAsync.call(this,desc)}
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
      type Timed={name:string;span:Promise<Span|null>;cpuMs:number;draws:number;triangles:number;families:Record<string,number>}
      type Shape=import('three').Object3D&{isQuadMesh?:boolean;isMesh?:boolean}
      const {backend,info}=display,begin=backend.initTimestampQuery,count=info.update,roots=new Map(Object.entries(groups).map(([name,root])=>[root,name]))
      const known=new WeakMap<object,string>(),frames:Timed[][]=[],script:number[]=[],whole:number[]=[]
      let now:Timed|undefined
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
        if(!t)return 'screen'
        const dims=`${t.width}x${t.height}`,samples=t.samples?` x${t.samples}`:''
        if(t.texture?.name)return `${t.texture.name} ${dims}${samples}`
        if(t.depthTexture&&!t.samples){
          if(t.width===4096&&t.height===1024)return `Shadow cabin ${dims}`
          if(t.depthTexture.compareFunction==null)return `Shadow still ${dims}`
          return `${display.autoClear?'Shadow distant':'Shadow moving'} ${dims}`
        }
        if(t.samples&&t.width===512&&t.height===1024)return `Surroundings scene ${dims}${samples}`
        return `picture ${dims}${samples}`
      }
      const computeName=(arg:unknown)=>{
        if(Array.isArray(arg))return arg.map(n=>(n as {name?:string}|null)?.name).filter(Boolean).join(' + ')||'compute'
        return (arg as {name?:string}|null)?.name||'compute'
      }
      const texDims=(tex:import('three').Texture)=>{
        const img=tex.image as {width?:number;height?:number}|undefined
        const w=img?.width??0,h=img?.height??0
        return w&&h?`${w}x${h}`:tex.name||'texture'
      }
      const renderFn=display.render,computeFn=display.compute,mipFn=backend.generateMipmaps,copyFn=backend.copyTextureToTexture
      const encProto=typeof GPUCommandEncoder!=='undefined'?GPUCommandEncoder.prototype:undefined
      const beginRP=encProto?.beginRenderPass
      let mipTarget:unknown|null=null
      const childCpu:number[]=[]
      if(encProto&&beginRP){
        encProto.beginRenderPass=function(desc:GPURenderPassDescriptor){
          if(mipTarget&&!desc.timestampWrites)begin.call(backend,mipTarget,desc)
          return beginRP.call(this,desc)
        }
      }
      backend.initTimestampQuery=function(...args){
        const timer=backend.beginTimer()
        begin.apply(this,args)
        const arg=args[0] as {isRenderContext?:boolean}|null
        const isCompute=arg?.isRenderContext===false||Array.isArray(arg)
        now={name:isCompute?computeName(arg):target(),span:backend.endTimer(timer),cpuMs:0,draws:0,triangles:0,families:{}}
        frames.at(-1)?.push(now)
      }
      const timedCpu=(run:()=>unknown,assign:(selfMs:number)=>void)=>{
        childCpu.push(0)
        const t0=performance.now()
        try{return run()}
        finally{
          const total=performance.now()-t0,nested=childCpu.pop()!
          if(childCpu.length)childCpu[childCpu.length-1]+=total
          assign(Math.max(0,total-nested))
        }
      }
      display.render=function(...args:Parameters<typeof renderFn>){
        const before=frames.at(-1)?.length??0
        return timedCpu(()=>renderFn.apply(this,args),selfMs=>{
          const list=frames.at(-1)
          if(list&&list.length>before)list[list.length-1].cpuMs+=selfMs
        }) as ReturnType<typeof renderFn>
      }
      display.compute=function(...args:Parameters<typeof computeFn>){
        const before=frames.at(-1)?.length??0
        return timedCpu(()=>computeFn.apply(this,args),selfMs=>{
          const list=frames.at(-1)
          if(list&&list.length>before)list[list.length-1].cpuMs+=selfMs
        }) as ReturnType<typeof computeFn>
      }
      if(mipFn){
        backend.generateMipmaps=function(texture:import('three').Texture,encoder?:unknown){
          const list=frames.at(-1)
          if(!list)return mipFn.call(this,texture,encoder)
          const timer=backend.beginTimer(),prev=mipTarget
          mipTarget=texture
          let span:Promise<Span|null>=Promise.resolve(null)
          return timedCpu(()=>{
            try{return mipFn.call(this,texture,encoder)}
            finally{mipTarget=prev;span=backend.endTimer(timer)}
          },selfMs=>{
            list.push({name:`Mipmaps ${texDims(texture)}`,span,cpuMs:selfMs,draws:0,triangles:0,families:{}})
          }) as ReturnType<typeof mipFn>
        }
      }
      if(copyFn){
        backend.copyTextureToTexture=function(src:import('three').Texture,dst:import('three').Texture,...rest:unknown[]){
          const list=frames.at(-1)
          if(!list)return copyFn.call(this,src,dst,...rest)
          return timedCpu(()=>copyFn.call(this,src,dst,...rest),selfMs=>{
            list.push({name:`Copy ${texDims(dst)}`,span:Promise.resolve(null),cpuMs:selfMs,draws:0,triangles:0,families:{}})
          }) as ReturnType<typeof copyFn>
        }
      }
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
      return {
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
          backend.initTimestampQuery=begin
          display.render=renderFn
          display.compute=computeFn
          if(mipFn)backend.generateMipmaps=mipFn
          if(copyFn)backend.copyTextureToTexture=copyFn
          if(encProto&&beginRP)encProto.beginRenderPass=beginRP
          info.update=count
          const middle=(a:number[],share=.5)=>[...a].sort((x,y)=>x-y)[Math.floor(a.length*share)]??0
          const rows:Record<string,PassRow&{all:number[];cpuAll:number[];seen:number[]}>={},graphics:number[]=[]
          const ensure=(name:string)=>rows[name]??={ms:0,cpuMs:0,frames:0,calls:0,draws:0,triangles:0,families:{},all:frames.map(()=>0),cpuAll:frames.map(()=>0),seen:frames.map(()=>0)}
          for(const [i,frame] of frames.entries()){
            const spans=await Promise.all(frame.map(async pass=>({pass,span:await pass.span})))
            for(const {pass} of spans){
              const row=ensure(pass.name)
              row.cpuAll[i]+=pass.cpuMs
              row.seen[i]++
              row.calls+=1/frames.length
              row.draws+=pass.draws/frames.length
              row.triangles+=pass.triangles/frames.length
              for(const [name,n] of Object.entries(pass.families))row.families[name]=(row.families[name]??0)+n/frames.length
            }
            const timed=spans.flatMap(({pass,span})=>span?.start!=null&&span.end!=null?[{pass,start:span.start,end:span.end}]:[]).sort((a,b)=>a.end-b.end)
            if(!timed.length)continue
            let last=Math.min(...timed.map(t=>t.start))
            graphics.push(timed.at(-1)!.end-last)
            for(const {pass,start,end} of timed){
              const row=ensure(pass.name)
              row.all[i]+=Math.max(0,end-Math.max(last,start))
              last=Math.max(last,end)
            }
          }
          for(const row of Object.values(rows)){
            row.frames=row.seen.filter(Boolean).length
            // What is drawn only now and then has no middle, so share it out over all frames.
            row.ms=row.frames>frames.length*.9?middle(row.all):row.all.reduce((a,b)=>a+b,0)/frames.length
            row.cpuMs=row.frames>frames.length*.9?middle(row.cpuAll):row.cpuAll.reduce((a,b)=>a+b,0)/frames.length
          }
          return {graphics:middle(graphics),graphics95:middle(graphics,.95),script:middle(script),whole:middle(whole),whole95:middle(whole,.95),
            passes:Object.fromEntries(Object.entries(rows).map(([name,{all:_,cpuAll:__,seen:___,...row}])=>[name,row]))}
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
