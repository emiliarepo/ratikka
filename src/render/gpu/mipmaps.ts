interface Draw {pipeline?:GPURenderPipeline;group?:GPUBindGroup;how:[number,number?,number?,number?]}
interface Pass {passDescriptor:GPURenderPassDescriptor;renderBundles:Draw[]}
/** Three's own helper that shrinks pictures. */
export interface Shrinker {
  _mipmapCreateBundles(picture:GPUTexture):Pass[]
  _mipmapRunBundles(encoder:GPUCommandEncoder,passes:readonly Pass[]):void
}

/** Three records a render bundle for every smaller copy of every picture, about 700 by the end of a start, and each
 * holds one draw of three corners. WebKit makes a Metal command buffer of its own for every bundle. On GitHub's virtual
 * Macs the graphics chip then hung when the page was loaded again after a ride. The plain draws are the same calls. */
export function shrinkWithoutBundles(three:Shrinker,device:Pick<GPUDevice,'createRenderBundleEncoder'>){
  const {_mipmapCreateBundles:plan}=three
  three._mipmapCreateBundles=picture=>{
    const {createRenderBundleEncoder}=device
    device.createRenderBundleEncoder=()=>{
      const draw:Draw={how:[3]}
      const note:Pick<GPURenderBundleEncoder,'draw'>&{setPipeline(p:GPURenderPipeline):void;setBindGroup(at:number,group:GPUBindGroup):void;finish():Draw}={
        setPipeline(pipeline){draw.pipeline=pipeline},
        setBindGroup(_,group){draw.group=group},
        draw(...how){draw.how=how},
        finish:()=>draw,
      }
      return note as unknown as GPURenderBundleEncoder
    }
    try{return plan.call(three,picture)}
    finally{device.createRenderBundleEncoder=createRenderBundleEncoder}
  }
  three._mipmapRunBundles=(encoder,passes)=>{
    for(const {passDescriptor,renderBundles} of passes){
      const pass=encoder.beginRenderPass(passDescriptor)
      for(const {pipeline,group,how} of renderBundles){
        pass.setPipeline(pipeline!)
        pass.setBindGroup(0,group!)
        pass.draw(...how)
      }
      pass.end()
    }
  }
}
