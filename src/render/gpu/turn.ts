type Device=Pick<GPUDevice,'createCommandEncoder'|'createBindGroup'|'queue'>

/** Three hands every picture to the graphics chip by itself. `turn(draw)` hands over all
 * that `draw` paints at once. Numbers sent meanwhile arrive before all of it, so when a
 * step sends some that an earlier one still has to read, the earlier ones go first. */
export function createTurns(device:Device){
  const {queue}=device,{createCommandEncoder,createBindGroup}=device,{submit,writeBuffer,writeTexture,copyExternalImageToTexture}=queue
  const holds=new WeakMap<GPUBindGroup,readonly GPUBuffer[]>()
  /** Finished work that waits, and the buffers it reads. */
  const waiting:GPUCommandBuffer[]=[],read=new Set<GPUBuffer|undefined>()
  /** What the step in progress reads. `undefined` stands for things that nobody noted. */
  const reading=new Set<GPUBuffer|undefined>()
  let on=false
  function send(){
    if(waiting.length)submit.call(queue,waiting.splice(0))
    read.clear()
  }
  function watch(pass:GPURenderPassEncoder){
    const {setBindGroup,setVertexBuffer,setIndexBuffer,executeBundles}=pass
    return Object.assign(pass,{
      setBindGroup(...given:Parameters<typeof setBindGroup>){
        for(const buffer of given[1]&&holds.get(given[1])||[undefined])reading.add(buffer)
        setBindGroup.apply(pass,given)
      },
      setVertexBuffer(...given:Parameters<typeof setVertexBuffer>){
        reading.add(given[1] as GPUBuffer|undefined)
        setVertexBuffer.apply(pass,given)
      },
      setIndexBuffer(...given:Parameters<typeof setIndexBuffer>){
        reading.add(given[0] as GPUBuffer)
        setIndexBuffer.apply(pass,given)
      },
      executeBundles(...given:Parameters<typeof executeBundles>){
        reading.add(undefined)
        executeBundles.apply(pass,given)
      }})
  }
  device.createBindGroup=wanted=>{
    const group=createBindGroup.call(device,wanted),buffers:GPUBuffer[]=[]
    for(const {resource} of wanted.entries)if('buffer' in resource)buffers.push(resource.buffer)
    holds.set(group,buffers)
    return group
  }
  device.createCommandEncoder=how=>{
    const encoder=createCommandEncoder.call(device,how)
    if(!on)return encoder
    const {beginRenderPass}=encoder
    return Object.assign(encoder,{beginRenderPass:(pass:GPURenderPassDescriptor)=>watch(beginRenderPass.call(encoder,pass))})
  }
  queue.submit=work=>{
    if(!on)return submit.call(queue,work)
    waiting.push(...work)
    for(const buffer of reading)read.add(buffer)
    reading.clear()
  }
  queue.writeBuffer=(buffer:GPUBuffer,at:number,data:AllowSharedBufferSource,from?:number,size?:number)=>{
    if(read.has(buffer)||read.has(undefined))send()
    writeBuffer.call(queue,buffer,at,data,from,size)
  }
  // Pictures are seldom sent here, and nothing notes which ones a step reads.
  queue.writeTexture=(to:GPUTexelCopyTextureInfo,data:AllowSharedBufferSource,layout:GPUTexelCopyBufferLayout,size:GPUExtent3D|Iterable<number>)=>{
    send()
    writeTexture.call(queue,to,data,layout,size as Iterable<number>)
  }
  queue.copyExternalImageToTexture=(from:GPUCopyExternalImageSourceInfo,to:GPUCopyExternalImageDestInfo,size:GPUExtent3D|Iterable<number>)=>{
    send()
    copyExternalImageToTexture.call(queue,from,to,size as Iterable<number>)
  }
  return (draw:()=>void)=>{
    if(on)return draw()
    on=true
    try{draw()}
    finally{
      on=false
      reading.clear()
      send()
    }
  }
}
