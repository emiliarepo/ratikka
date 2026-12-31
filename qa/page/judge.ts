// Reads the light of one still view twice, as the game draws it and as real light finds it, before lens and film.
type JudgeTexture={name:string;image:{width:number;height:number}}
type JudgeTarget={width:number;height:number;texture:JudgeTexture}
type JudgeTracer={samples:number;phase:string;known:{gain:number;falls:number;triangles:number}}
type JudgeStage={
  display:{backend:{device:GPUDevice;get(of:object):{texture:GPUTexture}};domElement:HTMLCanvasElement;setRenderTarget(target:JudgeTarget|null,...more:unknown[]):void}
  frame(dt:number,input:object):void;realLight(on:boolean,failed:()=>void):Promise<void>;readonly halted?:{now?:JudgeTracer}
}
/** Numbers of one picture, row by row from the top, each the mean of its field. */
type JudgeSheet=Record<string,string>

() => {
  const {stage}=(window as Window&typeof globalThis&{player:{stage:JudgeStage}}).player,{display}=stage,{device}=display.backend
  const COPY=4,READ=9,wide=640,pause=()=>new Promise(requestAnimationFrame)
  const targets=new Map<string,JudgeTarget>(),buffers=new Map<string,GPUBuffer>(),set=display.setRenderTarget,make=device.createBuffer
  display.setRenderTarget=function(target,...more){
    // The map of a shadow has only depth.
    if(target?.texture?.name)targets.set(target.texture.name,target)
    return set.call(this,target,...more)
  }
  device.createBuffer=function(what){
    const name=/^Real light, (dull|shiny|paint|glow|faces)$/.exec(what.label??'')?.[1],buffer=make.call(this,name?{...what,usage:what.usage|COPY}:what)
    if(name)buffers.set(name,buffer)
    return buffer
  }
  const text=(from:Float32Array)=>{
    const bytes=new Uint8Array(from.buffer as ArrayBuffer)
    let out=''
    for(let i=0;i<bytes.length;i+=32766)out+=btoa(String.fromCharCode(...bytes.subarray(i,i+32766)))
    return out
  }
  const jpeg=()=>display.domElement.toDataURL('image/jpeg',.95).split(',')[1]
  async function fetched(size:number,copy:(to:GPUBuffer,encoder:GPUCommandEncoder)=>void){
    const to=make.call(device,{size,usage:READ}),encoder=device.createCommandEncoder()
    copy(to,encoder)
    device.queue.submit([encoder.finish()])
    await to.mapAsync(1)
    const out=to.getMappedRange().slice(0)
    to.destroy()
    return out
  }
  /** The fields that a point lies in, along one side, and how much of each it fills. */
  const parts=(from:number,to:number)=>Array.from({length:from},(_,i)=>{
    const start=i*to/from,end=(i+1)*to/from,out:[field:number,share:number][]=[]
    for(let field=Math.floor(start+1e-9);field<Math.min(to,end-1e-9);field++)out.push([field,Math.min(end,field+1)-Math.max(start,field)])
    return out
  })
  /** Adds the points of a picture `w` wide to the fields of a sheet. */
  function gather(sheet:Float32Array,w:number,h:number,high:number,at:(x:number,y:number,k:number)=>number){
    const across=parts(w,wide),down=parts(h,high)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let k=0;k<4;k++){
      const value=at(x,y,k)
      for(const [row,tall] of down[y])for(const [column,broad] of across[x])sheet[4*(row*wide+column)+k]+=value*tall*broad
    }
  }
  /** The game's own light, over some pictures, each from slightly beside the last. */
  async function live(pictures=16){
    const shown=jpeg()
    const sheets=new Map<string,Float32Array>()
    for(let i=0;i<pictures;i++){
      stage.frame(1e-3,{})
      // The finished light, the city as its materials drew it, and what the rays find beside that.
      for(const [name,label] of [['live','Light on the city'],['city','City'],['found','Light found']] as const){
        const target=targets.get(label)
        if(!target){
          if(name==='live')throw Error('No light on the city')
          continue
        }
        const {width:w,height:h}=target,row=Math.ceil(w*8/256)*256
        const data=new Float16Array(await fetched(row*h,(buffer,encoder)=>encoder.copyTextureToBuffer({texture:display.backend.get(target.texture).texture},{buffer,bytesPerRow:row},[w,h])))
        const high=sheets.has('live')?sheets.get('live')!.length/4/wide:Math.round(wide*h/w),sheet=sheets.get(name)??new Float32Array(wide*high*4)
        sheets.set(name,sheet)
        gather(sheet,w,h,high,(x,y,k)=>data[y*row/2+x*4+k]/pictures)
      }
      await pause()
    }
    return {...Object.fromEntries([...sheets].map(([name,sheet])=>[name,text(sheet)])),shown}
  }
  /** The same view in real light, opened as far as the game's. */
  async function traced(samples:number,seconds:number){
    let failed=false
    const began=performance.now()
    await stage.realLight(true,()=>{failed=true})
    let now:JudgeTracer|undefined
    while(!failed&&performance.now()-began<seconds*1000){
      stage.frame(1/60,{})
      await pause()
      now=stage.halted?.now
      if(now&&now.samples>=samples)break
      if(now)now.known={triangles:now.known.triangles,get gain(){return 1},set gain(_:number){},get falls(){return 0},set falls(_:number){}}
    }
    // Its finished picture is copied and never drawn into. What the eye meets is drawn at the same size.
    const target=targets.get('Real light, surface 1'),missing=['dull','shiny','paint','glow','faces'].filter(name=>!buffers.has(name))
    if(failed)throw Error('Real light gave up')
    if(!now)throw Error(`Real light did not begin within ${seconds} s`)
    if(now.samples<8)throw Error(`Real light has only ${now.samples} samples after ${seconds} s, and ${now.phase}`)
    if(!target||missing.length)throw Error(`Real light keeps nothing named ${target?missing.join():'surface 1'}. There are ${[...targets.keys()].join()}`)
    stage.frame(0,{})
    const out:JudgeSheet={shown:jpeg()},{width:w,height:h}=target,high=Math.round(wide*h/w),{samples:n}=now
    for(const [name,from] of buffers){
      const data=new Float32Array(await fetched(from.size,(to,encoder)=>encoder.copyBufferToBuffer(from,0,to,0,from.size))),sheet=new Float32Array(wide*high*4)
      gather(sheet,w,h,high,(x,y,k)=>data[(y*w+x)*4+k]/n)
      out[name]=text(sheet)
    }
    await stage.realLight(false,()=>{})
    return {...out,samples:n,triangles:now.known.triangles,seconds:(performance.now()-began)/1000}
  }
  Object.assign(window,{judge:{live,traced}})
}
