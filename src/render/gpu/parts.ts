import type {RenderTarget} from 'three'

// A graphics chip that draws in tiles keeps every corner of a pass until its last pixel is done. On an iPhone that store
// was 100 MB of the 300 MB that iOS leaves the graphics process, and it follows the largest pass and not their sum. So the
// picture of the street stops in between, keeps all its samples and goes on in another pass, with the same pixels.

/** A pass in this many parts takes about 40 % of the store. Each further one saves less, and reads and writes all samples again. */
const MOST=3
/** Triangles that are not worth a part of their own. */
const FEW=200_000

export interface Context {renderTarget:RenderTarget|null;occlusionQueryCount:number;depth:boolean;stencil:boolean;viewport:boolean;scissor:boolean}
interface Pass {end?():void}
interface Attachment {loadOp:string}
interface Drawing {currentPass:Pass|null;encoder:{beginRenderPass(descriptor:object):Pass}
  descriptor:{colorAttachments:Attachment[];depthStencilAttachment?:{depthLoadOp?:string;stencilLoadOp?:string}}}
export interface Backend {
  get(of:object):object
  beginRender(context:Context):void
  finishRender(context:Context):void
  draw(drawn:{context:Context},info:object):void
  updateViewport(context:Context):void
  updateScissor(context:Context):void
  _resetRenderContextData(drawing:object):void
}
export interface Info {render:{triangles:number}}

/** Whether all samples of this picture outlive a pass. */
const lasts=({renderTarget:to,occlusionQueryCount}:Context)=>
  !!to&&to.samples>1&&to.storeMultisampledColorBuffer&&to.storeMultisampledDepthBuffer&&!occlusionQueryCount

export class Parts {
  private readonly pictures=new WeakMap<Context,{from:number;part:number;parts:number;last:number}>()
  constructor(private readonly backend:Backend,private readonly info:Info){
    const {beginRender,finishRender,draw}=backend
    backend.beginRender=context=>{
      beginRender.call(backend,context)
      if(!lasts(context))return
      const {triangles}=info.render,last=this.pictures.get(context)?.last??0
      this.pictures.set(context,{from:triangles,part:triangles,parts:1,last})
    }
    backend.finishRender=context=>{
      finishRender.call(backend,context)
      const picture=this.pictures.get(context)
      if(picture)picture.last=info.render.triangles-picture.from
    }
    backend.draw=(drawn,to)=>{
      if(this.full(drawn.context))this.next(drawn.context)
      draw.call(backend,drawn,to)
    }
  }
  /** Whether what comes now belongs into another part. The last picture tells how large an even part is. */
  full(context:Context){
    const picture=this.pictures.get(context)
    return !!picture&&picture.parts<MOST&&lasts(context)&&this.info.render.triangles-picture.part>=Math.max(FEW,picture.last/MOST)
      // A recording has no end of its own.
      &&!!(this.backend.get(context) as Drawing).currentPass?.end
  }
  /** Go on in another pass, as Three does after it has copied a picture that it is still drawing. */
  next(context:Context){
    const {backend}=this,drawing=backend.get(context) as Drawing,{descriptor}=drawing,picture=this.pictures.get(context)!
    drawing.currentPass!.end!()
    for(const colour of descriptor.colorAttachments)colour.loadOp='load'
    if(context.depth)descriptor.depthStencilAttachment!.depthLoadOp='load'
    if(context.stencil)descriptor.depthStencilAttachment!.stencilLoadOp='load'
    drawing.currentPass=drawing.encoder.beginRenderPass(descriptor)
    backend._resetRenderContextData(drawing)
    if(context.viewport)backend.updateViewport(context)
    if(context.scissor)backend.updateScissor(context)
    picture.part=this.info.render.triangles
    picture.parts++
  }
}
