// Runs before the page: keeps every order for a shader as plain data, with all that another page needs to give the same order.
type Loose=Record<string,unknown>

() => {
  const made=new WeakMap<object,unknown>(),orders:object[]=[]
  ;(window as unknown as {orders:object[]}).orders=orders
  const plain=(value:unknown):unknown=>Array.isArray(value)?value.map(v=>v==null?null:plain(v)):value&&typeof value==='object'?
    Object.fromEntries(Object.entries(value as Loose).filter(([,v])=>v!=null).map(([k,v])=>[k,plain(v)])):value
  const device=GPUDevice.prototype
  const {createShaderModule,createBindGroupLayout,createPipelineLayout,createRenderPipeline,createRenderPipelineAsync}=device
  device.createShaderModule=function(of){
    const done=createShaderModule.call(this,of)
    made.set(done,of.code)
    return done
  }
  device.createBindGroupLayout=function(of){
    const done=createBindGroupLayout.call(this,of)
    made.set(done,plain([...of.entries]))
    return done
  }
  device.createPipelineLayout=function(of){
    const done=createPipelineLayout.call(this,of)
    made.set(done,[...of.bindGroupLayouts].map(group=>group&&made.get(group)))
    return done
  }
  const keep=({label,layout,vertex,fragment,...rest}:GPURenderPipelineDescriptor)=>{
    const stage=(of:GPUProgrammableStage)=>({...plain({...of,module:null}) as Loose,module:made.get(of.module)})
    orders.push({at:performance.now(),name:(label??'').replace(/^renderPipeline_|_\d+$/g,''),
      order:{...plain(rest) as Loose,layout:typeof layout==='string'?layout:made.get(layout),vertex:stage(vertex),...fragment?{fragment:stage(fragment)}:{}}})
  }
  device.createRenderPipeline=function(of){
    keep(of)
    return createRenderPipeline.call(this,of)
  }
  device.createRenderPipelineAsync=function(of){
    keep(of)
    return createRenderPipelineAsync.call(this,of)
  }
}
